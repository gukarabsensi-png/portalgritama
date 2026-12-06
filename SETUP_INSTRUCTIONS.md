# Instruksi Instalasi & Pengaturan Awal

## Menjalankan Preview Lokal (Google AI Studio / Node.js)
1. Pastikan dependensi terpasang:
   ```bash
   npm install
   ```
2. Jalankan server pengembangan:
   ```bash
   npm run dev
   ```
3. Aplikasi berjalan dalam `APP_MODE = "MOCK"` menggunakan data simulasi lokal sehingga seluruh halaman, form CRUD, login 10 peran, Tracer Study, dan laporan dapat langsung diuji tanpa koneksi Google Spreadsheet.

## Mengubah Identitas Sekolah
1. Login sebagai **Super Admin** (`superadmin@sekolah.sch.id` pada mode preview).
2. Buka menu **Pengaturan** di sidebar.
3. Ubah Nama Sekolah, NPSN, Alamat, Kepala Sekolah, Kepala BKK, Pengelola Buletin, Visi, Misi, dan Warna Identitas, lalu simpan. Seluruh header, profil, footer, dan laporan otomatis mengikuti identitas baru.

## Backup & Restore
- Gunakan menu **Backup Database** untuk mengunduh snapshot JSON seluruh 28 tabel, memulihkan data dari file JSON, atau mereset data simulasi preview.
