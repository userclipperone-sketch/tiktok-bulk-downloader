const express = require("express");
const archiver = require("archiver");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const MAX_VIDEOS = Math.min(Number(process.env.MAX_VIDEOS || 200), 500);
const PUBLIC_DIR = path.join(__dirname, "public");
const DOWNLOAD_DIR = path.join(__dirname, "downloads");

fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
app.use(express.json({ limit: "1mb" }));
app.use(express.static(PUBLIC_DIR));

const jobs = new Map();

function runYtDlp(args, timeoutMs = 180000) {
  return new Promise((resolve, reject) => {
    const child = spawn("yt-dlp", args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("Proses melewati batas waktu."));
    }, timeoutMs);
    child.stdout.on("data", d => stdout += d.toString());
    child.stderr.on("data", d => stderr += d.toString());
    child.on("error", err => {
      clearTimeout(timer);
      reject(new Error("yt-dlp tidak ditemukan. Pasang yt-dlp terlebih dahulu."));
    });
    child.on("close", code => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr.slice(-1200) || `yt-dlp keluar dengan kode ${code}`));
    });
  });
}

function validTikTokProfile(input) {
  try {
    const u = new URL(input);
    return ["www.tiktok.com", "tiktok.com", "m.tiktok.com"].includes(u.hostname.toLowerCase())
      && /^\/@[\w.-]+\/?$/.test(u.pathname);
  } catch { return false; }
}

function validTikTokVideo(input) {
  try {
    const u = new URL(input);
    return ["www.tiktok.com", "tiktok.com", "m.tiktok.com"].includes(u.hostname.toLowerCase())
      && /^\/@[\w.-]+\/video\/\d+\/?$/.test(u.pathname);
  } catch { return false; }
}

app.post("/api/scan", async (req, res) => {
  const profileUrl = String(req.body?.profileUrl || "").trim();
  if (!validTikTokProfile(profileUrl)) {
    return res.status(400).json({ error: "Masukkan link profil TikTok publik, misalnya https://www.tiktok.com/@username" });
  }

  try {
    const raw = await runYtDlp([
      "--flat-playlist", "--dump-single-json", "--no-warnings",
      "--playlist-end", String(MAX_VIDEOS), profileUrl
    ], 240000);
    const data = JSON.parse(raw);
    const entries = (data.entries || []).filter(Boolean).map(entry => {
      const id = String(entry.id || "");
      const creator = String(data.uploader_id || data.channel_id || "");
      const webpageUrl = entry.webpage_url ||
        (id && /^@[\w.-]+$/.test(creator) ? `https://www.tiktok.com/${creator}/video/${id}` : null);
      return {
        id,
        url: webpageUrl,
        title: entry.title || entry.description || `Video ${id}`,
        thumbnail: entry.thumbnail || (entry.thumbnails?.at(-1)?.url) || "",
        duration: entry.duration || null
      };
    }).filter(v => v.id && v.url && validTikTokVideo(v.url));

    res.json({
      account: data.uploader || data.uploader_id || "Akun TikTok",
      total: entries.length,
      limit: MAX_VIDEOS,
      videos: entries
    });
  } catch (err) {
    res.status(502).json({
      error: `Gagal mengambil daftar video. Pastikan akun publik dan coba perbarui yt-dlp. Detail: ${err.message}`
    });
  }
});

app.post("/api/download", async (req, res) => {
  const videos = req.body?.videos;
  if (!Array.isArray(videos) || videos.length === 0 || videos.length > MAX_VIDEOS) {
    return res.status(400).json({ error: `Pilih 1 sampai ${MAX_VIDEOS} video.` });
  }
  const urls = [...new Set(videos.map(v => String(v.url || "")).filter(validTikTokVideo))];
  if (urls.length !== videos.length) {
    return res.status(400).json({ error: "Ada link video yang tidak valid." });
  }

  const id = crypto.randomBytes(12).toString("hex");
  const jobDir = path.join(DOWNLOAD_DIR, id);
  fs.mkdirSync(jobDir, { recursive: true });
  const job = { id, status: "running", total: urls.length, done: 0, errors: [], file: null };
  jobs.set(id, job);
  res.json({ jobId: id });

  (async () => {
    for (const url of urls) {
      try {
        await runYtDlp([
          "--no-warnings", "--no-playlist", "--restrict-filenames",
          "-f", "bv*+ba/b", "--merge-output-format", "mp4",
          "-o", path.join(jobDir, "%(id)s.%(ext)s"), url
        ], 300000);
      } catch (e) {
        job.errors.push({ url, message: e.message.slice(0, 350) });
      }
      job.done += 1;
    }

    const downloaded = fs.readdirSync(jobDir).filter(name => fs.statSync(path.join(jobDir, name)).isFile());
    if (!downloaded.length) {
      job.status = "error";
      job.message = "Tidak ada video yang berhasil diunduh. Periksa akses akun atau versi yt-dlp.";
      return;
    }

    const zipPath = path.join(DOWNLOAD_DIR, `${id}.zip`);
    await new Promise((resolve, reject) => {
      const output = fs.createWriteStream(zipPath);
      const archive = archiver("zip", { zlib: { level: 5 } });
      output.on("close", resolve);
      archive.on("error", reject);
      archive.pipe(output);
      archive.directory(jobDir, false);
      archive.finalize();
    });
    job.file = `/api/file/${id}`;
    job.status = "done";
    job.downloaded = downloaded.length;
  })().catch(err => {
    job.status = "error";
    job.message = err.message;
  });
});

app.get("/api/status/:id", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: "Proses tidak ditemukan." });
  res.json({
    status: job.status, total: job.total, done: job.done,
    downloaded: job.downloaded || 0, errors: job.errors || [],
    file: job.file, message: job.message
  });
});

app.get("/api/file/:id", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job || job.status !== "done") return res.status(404).send("File belum tersedia.");
  res.download(path.join(DOWNLOAD_DIR, `${job.id}.zip`), "tiktok-videos.zip");
});

app.listen(PORT, () => console.log(`TikTok Bulk Downloader berjalan di http://localhost:${PORT}`));
