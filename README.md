# TikTok Bulk Downloader

Website Node.js untuk memindai daftar video dari **profil TikTok publik**, memilih video dengan checkbox, mengunduh video yang dipilih, lalu mengemas hasilnya menjadi ZIP.

> Proyek ini bukan layanan resmi TikTok. Ketersediaan metadata dan unduhan bergantung pada akses publik, perubahan TikTok, serta versi `yt-dlp`. Jangan gunakan untuk melewati privasi, pembatasan akses, atau hak cipta.

## Persyaratan

- Node.js 18 atau lebih baru
- Python 3 dan `yt-dlp` terpasang serta tersedia di PATH
- Koneksi internet

Pasang yt-dlp:

```bash
python -m pip install -U yt-dlp
```

Di beberapa sistem, perintahnya bisa `python3 -m pip install -U yt-dlp`.

## Menjalankan secara lokal

```bash
npm install
npm start
```

Buka `http://localhost:3000`.

## Pengaturan

Salin `.env.example` menjadi `.env` (atau atur environment variable langsung):

- `PORT=3000`
- `MAX_VIDEOS=200` (batas maksimum konfigurasi server, dibatasi sampai 500)

## Cara menggunakan

1. Tempel URL profil, misalnya `https://www.tiktok.com/@username`.
2. Klik **Cari video**.
3. Centang video yang ingin diunduh atau gunakan **Pilih semua**.
4. Klik **Download pilihan**.
5. Tunggu proses selesai, lalu klik **Unduh ZIP**.

## Catatan teknis dan batasan

- Hanya URL profil dan URL video TikTok dengan pola yang diizinkan oleh server yang diterima.
- Pemindaian menggunakan mode daftar datar `yt-dlp`; beberapa profil mungkin tidak mengembalikan semua video, thumbnail, atau URL yang diperlukan.
- TikTok dapat mengubah sistemnya atau membatasi akses. Tidak ada jaminan semua video lama dapat ditemukan/diunduh.
- Download berjalan berurutan untuk mengurangi beban server.
- Untuk deployment publik, tambahkan autentikasi, rate limiting, batas ukuran/ruang disk, pembersihan file otomatis, logging, dan kebijakan privasi. Jangan membuka endpoint ini untuk umum tanpa pengamanan.
- Hanya unduh konten yang kamu miliki atau yang pemiliknya mengizinkan untuk diunduh.
