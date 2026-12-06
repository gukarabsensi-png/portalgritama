# Panduan Deployment Produksi (Vercel + Cloud Database Google Spreadsheet & Drive)

Portal ini sudah siap 100% dijalankan dalam mode **PRODUCTION** di **Vercel** dengan database cloud terpusat (28 sheet Google Spreadsheet + Google Drive) maupun langsung melalui **Google Apps Script HTML Service**.

> Saat `VITE_GAS_API_URL` kosong (seperti di preview lokal), aplikasi berjalan otomatis pada mode `MOCK`. Begitu `VITE_GAS_API_URL` diisi di Vercel, mode `PRODUCTION` aktif otomatis.

---

## Tahap 1 — Deploy Backend Cloud Database (Google Apps Script)

1. Buka `https://script.google.com` dan buat proyek baru (misalnya: **Portal Sekolah & BKK Backend**).
2. Salin seluruh **16 file `.gs`** dari folder `/google-apps-script/` proyek ini ke editor Apps Script dengan nama file yang sama (`Code`, `Config`, `Database`, `Security`, `Validation`, `DriveService`, `AuthService`, `UserService`, `BulletinService`, `AlumniService`, `TracerService`, `BKKService`, `ReportService`, `NotificationService`, `BackupService`, `Setup`).
3. Simpan proyek (`Ctrl+S`).
4. Atur **Script Properties** (menu **Project Settings → Script Properties**):
   - `ADMIN_INITIAL_PASSWORD` = kata sandi awal yang kuat untuk akun Super Admin (minimal 8 karakter).
   - *(Opsional)* `SPREADSHEET_ID` = ID Google Spreadsheet yang ingin digunakan (jika dikosongkan, `initializeSystem()` akan membuat Spreadsheet baru otomatis).
5. Jalankan fungsi **`initializeSystem`** di file `Setup.gs` satu kali (pilih fungsi `initializeSystem` → klik **Run** → berikan izin akses Spreadsheet & Google Drive).
   - Fungsi ini otomatis membuat **28 sheet**, pohon folder **`SCHOOL_PORTAL/`** di Google Drive, identitas awal sekolah, kategori berita/lowongan default, dan akun **Super Admin** (email = email Google pemilik Apps Script).
6. Publikasikan sebagai Web App API:
   - Klik **Deploy → New deployment**.
   - Jenis: **Web app**.
   - **Execute as**: `Me` (pemilik skrip).
   - **Who has access**: `Anyone` *(wajib agar frontend Vercel dapat mengakses endpoint `doPost`; seluruh endpoint admin & pribadi tetap diamankan dengan autentikasi sesi + RBAC server)*.
   - Klik **Deploy**, lalu salin **Web app URL** yang berakhiran `/exec`.

---

## Tahap 2 — Deploy Frontend ke Vercel

1. Push repositori proyek ini ke GitHub/GitLab/Bitbucket, lalu klik **Add New → Project** di `https://vercel.com`.
2. Konfigurasi Build (sudah terdeteksi otomatis oleh `vercel.json`):
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Tambahkan **Environment Variables** di dashboard proyek Vercel (**Settings → Environment Variables**):
   - `VITE_GAS_API_URL` = tempelkan Web app URL `/exec` dari Tahap 1.
   - *(Opsional)* `VITE_APP_MODE` = `PRODUCTION`
4. Klik **Deploy** (atau **Redeploy** jika mengubah Environment Variables setelah deploy pertama).

---

## Tahap 3 — Verifikasi Awal di Website Produksi

1. Buka URL Vercel Anda (`https://nama-proyek.vercel.app`).
2. Masuk ke halaman `/#/login` menggunakan:
   - **Email**: email Google yang menjalankan `initializeSystem()` (atau cek baris pertama di sheet `USERS`).
   - **Kata Sandi**: nilai `ADMIN_INITIAL_PASSWORD` yang Anda isi di Script Properties.
3. Masuk ke menu **Pengaturan Sekolah** untuk mengubah nama sekolah, logo, banner, visi/misi, dan daftar kompetensi jurusan.
4. Uji fitur **Upload Foto/PDF** dan **Backup JSON** untuk memastikan koneksi ke Google Drive dan 28 sheet berjalan lancar.
