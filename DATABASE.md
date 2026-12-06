# Desain Database Google Spreadsheet (28 Sheet)

Setiap sheet menggunakan kolom `id` (UUID unik, bukan nomor baris), `createdAt`, `updatedAt`, serta relasi berbasis ID. Operasi penulisan pada Apps Script dilindungi oleh `LockService`.

## Daftar 28 Sheet
1. `USERS` — Akun pengguna (menyimpan `passwordHash` + `salt` SHA-256, `role`, `status`, `failedAttempts`, `lockedUntil`).
2. `ROLES` — Definisi 10 peran RBAC.
3. `USER_ROLES` — Pemetaan multi-role pengguna.
4. `SCHOOL_SETTINGS` — Identitas dinamis sekolah (nama, NPSN, logo, alamat, pimpinan, visi, misi, warna identitas, kebijakan BKK & Tracer).
5. `ARTICLES` — Berita, artikel, prestasi siswa/guru, dan kegiatan sekolah.
6. `CATEGORIES` — Kategori berita.
7. `TAGS` — Tag artikel.
8. `ARTICLE_TAGS` — Relasi artikel dan tag.
9. `ANNOUNCEMENTS` — Pengumuman resmi beserta prioritas & periode tayang.
10. `GALLERIES` — Galeri foto, video, dan majalah digital PDF.
11. `GALLERY_PHOTOS` — Butir foto per galeri.
12. `PAGES` — Halaman informasi statis.
13. `COMMENTS` — Komentar pembaca artikel.
14. `COMPANIES` — Perusahaan mitra BKK dan kontak HRD.
15. `JOB_VACANCIES` — Lowongan kerja (mewajibkan verifikasi Admin BKK sebelum `Active`).
16. `JOB_APPLICATIONS` — Lamaran kerja alumni (terhubung ke `alumniId` dan `jobId`).
17. `ALUMNI` — **Tabel tunggal utama alumni** yang menyinkronkan profil, verifikasi, penyaluran BKK, dan status Tracer Study.
18. `ALUMNI_EDUCATION` — Riwayat pendidikan lanjutan alumni.
19. `ALUMNI_EMPLOYMENT` — Riwayat pekerjaan alumni.
20. `TRACER_STUDY` — Jawaban kuesioner tracer study, periode, dan riwayat edit.
21. `CAREER_EVENTS` — Agenda Job Fair, Campus Hiring, dan pelatihan kerja.
22. `EVENT_REGISTRATIONS` — Pendaftaran peserta kegiatan BKK.
23. `RECRUITMENT_SCHEDULES` — Jadwal seleksi & wawancara perusahaan.
24. `JOB_CATEGORIES` — Kategori bidang pekerjaan.
25. `ACTIVITY_LOGS` — Audit trail seluruh perubahan sistem.
26. `NOTIFICATIONS` — Notifikasi internal berbasis user/role.
27. `MEDIA_FILES` — Metadata file di Google Drive beserta status privat/publik.
28. `SETTINGS` — Konfigurasi parameter sistem.

## Struktur Folder Google Drive (`SCHOOL_PORTAL/`)
- Publik (tautan baca): `LOGO/`, `ARTICLES/`, `ANNOUNCEMENTS/`, `GALLERIES/`, `COMPANIES/`, `ALUMNI/`, `MAGAZINES/`
- Privat (akses terbatas server): `CV/`, `CERTIFICATES/`, `REPORTS/`, `BACKUPS/`
