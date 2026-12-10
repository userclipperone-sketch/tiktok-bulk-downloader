
const $ = id => document.getElementById(id);

let videos = [];
let selected = new Set();

function updateSelection() {
  $("selectedCount").textContent = `${selected.size} dipilih`;
  $("downloadSummary").textContent = `${selected.size} video dipilih`;
  $("downloadBtn").disabled = selected.size === 0;

  $("selectAll").checked =
    videos.length > 0 && selected.size === videos.length;

  $("selectAll").indeterminate =
    selected.size > 0 && selected.size < videos.length;

  document.querySelectorAll(".video-card").forEach(card => {
    const checked = selected.has(card.dataset.id);
    card.classList.toggle("chosen", checked);
    card.querySelector("input").checked = checked;
  });
}

function renderVideos() {
  const grid = $("videoGrid");
  grid.innerHTML = "";

  videos.forEach(video => {
    const card = document.createElement("article");
    card.className = "video-card";
    card.dataset.id = video.id;

    const thumb = document.createElement("div");
    thumb.className = "thumb";

    if (video.thumbnail) {
      const img = document.createElement("img");
      img.src = video.thumbnail;
      img.alt = "Thumbnail video";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      img.onerror = () => img.remove();
      thumb.append(img);
    } else {
      thumb.textContent = "▶";
    }

    const check = document.createElement("label");
    check.className = "card-check";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = selected.has(video.id);

    input.addEventListener("click", e => e.stopPropagation());

    input.addEventListener("change", () => {
      input.checked
        ? selected.add(video.id)
        : selected.delete(video.id);

      updateSelection();
    });

    check.append(input);
    thumb.append(check);

    const info = document.createElement("div");
    info.className = "card-info";

    const title = document.createElement("div");
    title.className = "card-title";
    title.textContent = video.title;

    const id = document.createElement("div");
    id.className = "card-id";
    id.textContent = `ID: ${video.id}`;

    info.append(title, id);
    card.append(thumb, info);

    card.addEventListener("click", () => {
      selected.has(video.id)
        ? selected.delete(video.id)
        : selected.add(video.id);

      updateSelection();
    });

    grid.append(card);
  });

  updateSelection();
}

// PENCARIAN PROFIL
$("scanBtn").addEventListener("click", async () => {
  const profileUrl = $("profileUrl").value.trim();

  $("scanMessage").textContent =
    "Sedang mengambil daftar video…";

  $("scanBtn").disabled = true;
  $("results").classList.add("hidden");

  try {
    const response = await fetch("/api/scan", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({profileUrl})
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Gagal memindai profil.");
    }

    videos = data.videos;
    selected = new Set();

    $("accountName").textContent =
      data.account || "Daftar video";

    $("videoCount").textContent =
      `${data.total} video`;

    $("scanMessage").textContent = data.total
      ? "Daftar video berhasil dimuat."
      : "Tidak ada video yang dapat diakses.";

    $("results").classList.toggle(
      "hidden",
      data.total === 0
    );

    renderVideos();

  } catch (err) {
    $("scanMessage").textContent = err.message;
  } finally {
    $("scanBtn").disabled = false;
  }
});

// PILIH SEMUA
$("selectAll").addEventListener("change", () => {
  selected = $("selectAll").checked
    ? new Set(videos.map(v => v.id))
    : new Set();

  updateSelection();
});

// CEK STATUS DOWNLOAD
async function pollJob(jobId) {
  const response = await fetch(`/api/status/${jobId}`);
  const data = await response.json();

  const percent = data.total
    ? Math.round(data.done / data.total * 100)
    : 0;

  $("progressFill").style.width = `${percent}%`;
  $("progressText").textContent =
    `${data.done}/${data.total}`;

  $("progressTitle").textContent =
    data.status === "done"
      ? "Download selesai"
      : data.status === "error"
      ? "Download gagal"
      : "Sedang mengunduh video…";

  if (data.status === "done") {
    $("progressMessage").textContent =
      `${data.downloaded} video berhasil diunduh.`;

    $("downloadZip").href = data.file;
    $("downloadZip").classList.remove("hidden");
    $("downloadZip").textContent = "↓ Unduh ZIP";
    $("downloadBtn").disabled = false;
    return;
  }

  if (data.status === "error") {
    $("progressMessage").textContent =
      data.message || "Download gagal.";

    $("downloadBtn").disabled = false;
    return;
  }

  $("progressMessage").textContent =
    "Sedang memproses video...";

  setTimeout(() => {
    pollJob(jobId).catch(err => {
      $("progressMessage").textContent = err.message;
    });
  }, 2500);
}

// DOWNLOAD VIDEO PILIHAN
$("downloadBtn").addEventListener("click", async () => {
  const chosen = videos.filter(v => selected.has(v.id));

  $("downloadBtn").disabled = true;
  $("progressPanel").classList.remove("hidden");
  $("downloadZip").classList.add("hidden");

  $("progressTitle").textContent =
    "Memulai download…";

  $("progressMessage").textContent =
    "Mengirim permintaan ke server.";

  $("progressFill").style.width = "0%";

  try {
    const response = await fetch("/api/download", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        videos: chosen.map(v => ({url: v.url}))
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "Tidak dapat memulai download."
      );
    }

    await pollJob(data.jobId);

  } catch (err) {
    $("progressTitle").textContent =
      "Terjadi kesalahan";

    $("progressMessage").textContent = err.message;
    $("downloadBtn").disabled = false;
  }
});
