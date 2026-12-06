# Integrated School Information Portal

Aplikasi web terpadu yang mengintegrasikan **Buletin Sekolah**, **Bursa Kerja Khusus (BKK)**, dan **Portal Alumni & Tracer Study** dalam satu database utama dan satu sistem autentikasi berbasis peran (RBAC).

## Arsitektur Dual-Mode
Konfigurasi berada di `src/config/appConfig.ts` (`APP_CONFIG.APP_MODE`):
1. **`MOCK` (Default Preview di Google AI Studio)**: Berjalan langsung dengan `MockDataAdapter` (`src/services/mockAdapter.ts`) dan penyimpanan lokal browser tanpa memerlukan Spreadsheet/Apps Script terlebih dahulu.
2. **`PRODUCTION` (Google Apps Script)**: Menggunakan `AppsScriptAdapter` (`src/services/appsScriptAdapter.ts`) via `google.script.run` yang terhubung ke 16 file layanan di `/google-apps-script/`, Google Spreadsheet (28 sheet), dan Google Drive.

## Struktur Proyek
- `src/config/` — Konfigurasi mode aplikasi (`MOCK` / `PRODUCTION`) dan konstanta media.
- `src/types/` — Definisi TypeScript lengkap untuk 28 tabel, RBAC, dan statistik Tracer Study.
- `src/services/` — Pola adapter (`dataAdapter.ts`, `mockAdapter.ts`, `appsScriptAdapter.ts`).
- `src/pages/public/` — 12 halaman website publik (Beranda, Buletin, Berita, Kegiatan, Prestasi, Pengumuman, Galeri, BKK, Lowongan, Alumni, Profil Sekolah, Kontak).
- `src/pages/dashboard/` — 18 menu dashboard berbasis RBAC (Buletin, BKK, Alumni, Tracer Study, Laporan Recharts + Ekspor Excel/PDF, Pengaturan Identitas, Backup/Restore, Log Aktivitas).
- `google-apps-script/` — 16 file backend Google Apps Script siap deploy (`Code.gs`, `Config.gs`, `Database.gs`, `AuthService.gs`, `UserService.gs`, `BulletinService.gs`, `BKKService.gs`, `AlumniService.gs`, `TracerService.gs`, `ReportService.gs`, `DriveService.gs`, `NotificationService.gs`, `Validation.gs`, `Security.gs`, `Setup.gs`, `BackupService.gs`).

## Akun Demo Pengujian Lokal (`APP_MODE = "MOCK"`)
Hanya untuk pengujian lokal pada mode preview (bukan akun produksi). Kata sandi seluruh akun demo: `DemoPassword123!`.
- Super Admin: `superadmin@sekolah.sch.id`
- Admin Buletin: `buletin@sekolah.sch.id`
- Editor: `editor@sekolah.sch.id`
- Penulis: `penulis@sekolah.sch.id`
- Admin BKK: `bkk@sekolah.sch.id`
- Admin Alumni: `alumni.admin@sekolah.sch.id`
- Guru: `guru@sekolah.sch.id`
- Siswa: `siswa@sekolah.sch.id`
- Alumni: `rizky.pratama@alumni.sch.id`
- Perusahaan: `hrd@nusantaratech.co.id`
