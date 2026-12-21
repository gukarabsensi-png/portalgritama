export type UserRoleCode =
  | 'SUPER_ADMIN'
  | 'ADMIN_UTAMA'
  | 'ADMIN_BULETIN'
  | 'EDITOR'
  | 'PENULIS'
  | 'ADMIN_BKK'
  | 'GURU'
  | 'SISWA'
  | 'ALUMNI'
  | 'PERUSAHAAN';

export type ArticleStatus =
  | 'Draft'
  | 'Menunggu persetujuan'
  | 'Revisi'
  | 'Terjadwal'
  | 'Published'
  | 'Archived';

export type ArticleType = 'Berita' | 'Artikel' | 'Prestasi Siswa' | 'Prestasi Guru' | 'Kegiatan';

export type JobType = 'Full Time' | 'Part Time' | 'Freelance' | 'Magang' | 'Kontrak';
export type JobStatus = 'Draft' | 'Pending' | 'Active' | 'Rejected' | 'Closed' | 'Expired';

export type ApplicationStatus =
  | 'Diajukan'
  | 'Seleksi administrasi'
  | 'Tes'
  | 'Wawancara'
  | 'Diterima'
  | 'Ditolak'
  | 'Mengundurkan diri';

export type AlumniWorkStatus =
  | 'Bekerja'
  | 'Melanjutkan pendidikan'
  | 'Berwirausaha'
  | 'Mencari pekerjaan'
  | 'Belum bekerja'
  | 'Status lainnya';

export type AlumniVerificationStatus = 'Menunggu' | 'Terverifikasi' | 'Ditolak';

export interface BaseRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
}

// 1. USERS
export interface User extends BaseRecord {
  nama: string;
  email: string;
  passwordHash: string;
  salt: string;
  role: UserRoleCode;
  status: 'Active' | 'Suspended' | 'Pending';
  avatarUrl?: string;
  alumniId?: string;
  companyId?: string;
  failedAttempts: number;
  lockedUntil?: string;
}

// 2. ROLES
export interface RoleDefinition extends BaseRecord {
  code: UserRoleCode;
  nama: string;
  deskripsi: string;
  permissions: string[];
}

// 3. USER_ROLES
export interface UserRoleAssignment extends BaseRecord {
  userId: string;
  roleCode: UserRoleCode;
}

export type SocialPlatformKey =
  | 'instagram'
  | 'facebook'
  | 'youtube'
  | 'tiktok';

export interface SocialMediaLinkConfig {
  url: string;
  enabled: boolean;
}

export interface WhatsAppContactConfig {
  number: string;
  enabled: boolean;
  label?: string;
  defaultMessage?: string;
}

export interface SocialMediaSettings {
  instagram: SocialMediaLinkConfig;
  facebook: SocialMediaLinkConfig;
  youtube: SocialMediaLinkConfig;
  tiktok: SocialMediaLinkConfig;
  whatsapp: WhatsAppContactConfig;
}

// 4. SCHOOL_SETTINGS
export interface SchoolSettings extends BaseRecord {
  namaSekolah: string;
  headline?: string;
  heroHeadline?: string;
  heroTagline?: string;
  npsn: string;
  logoUrl: string;
  bannerUrl?: string;
  alamat: string;
  email: string;
  telepon: string;
  website: string;
  kepalaSekolah: string;
  wakaHubinmas?: string;
  kepalaBkk: string;
  pengelolaBuletin: string;
  visi: string;
  misi: string[];
  kompetensiJurusan?: string[];
  warnaIdentitas: string;
  warnaAksenBkk: string;
  warnaAksenInfo: string;
  tagline: string;
  bkkAutoApproveCompanyJobs: boolean;
  bkkContactEmail: string;
  bkkContactWhatsapp: string;
  tracerActivePeriod: string;
  tracerAllowEdit: boolean;
  socialMedia?: SocialMediaSettings;
}

// 5. ARTICLES
export interface Article extends BaseRecord {
  judul: string;
  slug: string;
  subjudul: string;
  tipe: ArticleType;
  categoryId: string;
  tagIds: string[];
  gambarUtama: string;
  gambarTambahan?: string[];
  isiBerita: string;
  penulisId: string;
  penulisNama: string;
  editorId?: string;
  tanggalPublikasi: string;
  metaTitle: string;
  metaDescription: string;
  status: ArticleStatus;
  catatanEditor?: string;
  views: number;
  featured?: boolean;
}

// 6. CATEGORIES
export interface Category extends BaseRecord {
  nama: string;
  slug: string;
  deskripsi: string;
  status: 'Active' | 'Archived';
}

// 7. TAGS
export interface Tag extends BaseRecord {
  nama: string;
  slug: string;
}

// 8. ARTICLE_TAGS
export interface ArticleTag extends BaseRecord {
  articleId: string;
  tagId: string;
}

// 9. ANNOUNCEMENTS
export interface Announcement extends BaseRecord {
  judul: string;
  isi: string;
  prioritas: 'Normal' | 'Penting' | 'Mendesak';
  tanggalMulai: string;
  tanggalSelesai: string;
  lampiranUrl?: string;
  lampiranNama?: string;
  authorName: string;
  status: 'Published' | 'Draft' | 'Archived';
}

// 10. GALLERIES
export interface Gallery extends BaseRecord {
  judul: string;
  tipe: 'Foto' | 'Video' | 'Majalah PDF';
  deskripsi: string;
  tanggal: string;
  coverUrl: string;
  videoUrl?: string;
  pdfUrl?: string;
  pdfFileName?: string;
  edisi?: string;
  status: 'Published' | 'Draft';
}

// 11. GALLERY_PHOTOS
export interface GalleryPhoto extends BaseRecord {
  galleryId: string;
  imageUrl: string;
  caption: string;
}

// 12. PAGES
export interface StaticPage extends BaseRecord {
  slug: string;
  judul: string;
  konten: string;
  status: 'Published' | 'Draft';
}

// 13. COMMENTS
export interface Comment extends BaseRecord {
  articleId: string;
  authorName: string;
  authorRole: string;
  isi: string;
  status: 'Approved' | 'Pending' | 'Hidden';
}

// 14. COMPANIES
export interface Company extends BaseRecord {
  namaPerusahaan: string;
  bidangUsaha: string;
  alamat: string;
  website: string;
  logoUrl: string;
  namaHrd: string;
  emailHrd: string;
  nomorWhatsapp: string;
  statusKemitraan: 'Mitra Strategis' | 'Mitra Aktif' | 'Calon Mitra' | 'Nonaktif';
  deskripsi: string;
}

// 15. JOB_VACANCIES
export interface JobVacancy extends BaseRecord {
  companyId: string;
  namaPerusahaan: string;
  logoUrl: string;
  posisi: string;
  categoryId: string;
  kategoriNama: string;
  deskripsi: string;
  kualifikasi: string;
  persyaratan: string;
  jurusanDibutuhkan: string[];
  lokasiKerja: string;
  jenisPekerjaan: JobType;
  gajiOpsional?: string;
  tanggalPublikasi: string;
  batasAkhir: string;
  linkPendaftaran?: string;
  kontakHrd: string;
  status: JobStatus;
  catatanVerifikasi?: string;
  kuota?: number;
}

// 16. JOB_APPLICATIONS
export interface JobApplication extends BaseRecord {
  jobId: string;
  alumniId: string;
  alumniNama: string;
  alumniNisn: string;
  alumniJurusan: string;
  alumniTahunLulus: number;
  posisiDilamar: string;
  namaPerusahaan: string;
  cvUrl: string;
  cvFileName: string;
  suratLamaran: string;
  tanggalPendaftaran: string;
  statusSeleksi: ApplicationStatus;
  catatanAdmin?: string;
  buktiPenyaluran?: string;
  penyaluranTerverifikasi: boolean;
  alumniEmail?: string;
  alumniWhatsapp?: string;
  alumniAlamat?: string;
  alumniKeahlian?: string[];
  attachedCertificates?: Array<{
    id: string;
    nama: string;
    penerbit: string;
    tahun: number;
    fileUrl: string;
    fileName?: string;
  }>;
}

// 17. ALUMNI (Single Canonical Source of Truth)
export interface Alumni extends BaseRecord {
  userId?: string;
  namaLengkap: string;
  nisn: string;
  nis: string;
  tahunLulus: number;
  jurusan: string;
  jenisKelamin: 'Laki-laki' | 'Perempuan';
  tempatLahir?: string;
  tanggalLahir?: string;
  email: string;
  nomorWhatsapp: string;
  alamat: string;
  fotoProfil?: string;
  keahlian: string[];
  cvUrl?: string;
  cvFileName?: string;
  sertifikatList: Array<{
    id: string;
    nama: string;
    penerbit: string;
    tahun: number;
    fileUrl: string;
    fileName?: string;
    uploadedAt?: string;
  }>;
  verifikasiStatus: AlumniVerificationStatus;
  catatanVerifikasi?: string;
  // Integrated BKK & Tracer Summary
  statusPekerjaanSaatIni?: AlumniWorkStatus;
  perusahaanSaatIni?: string;
  companyIdSaatIni?: string;
  jabatanSaatIni?: string;
  sedangMencariKerja: boolean;
  sumberVerifikasi?: string;
  tanggalVerifikasiStatus?: string;
  statusRiwayat: Array<{
    tanggal: string;
    statusLama: string;
    statusBaru: string;
    sumber: string;
    oleh: string;
    catatan?: string;
  }>;
}

// 18. ALUMNI_EDUCATION
export interface AlumniEducation extends BaseRecord {
  alumniId: string;
  jenjang: string;
  institusi: string;
  programStudi: string;
  tahunMasuk: number;
  tahunLulus?: number;
  masihAktif: boolean;
}

// 19. ALUMNI_EMPLOYMENT
export interface AlumniEmployment extends BaseRecord {
  alumniId: string;
  companyId?: string;
  namaPerusahaan: string;
  jabatan: string;
  bidangPekerjaan: string;
  lokasiKerja: string;
  tahunMulai: number;
  tahunSelesai?: number;
  masihBekerja: boolean;
  sumberData: 'Tracer Study' | 'Penyaluran BKK' | 'Update Profil';
}

// 20. TRACER_STUDY
export interface TracerStudy extends BaseRecord {
  alumniId: string;
  alumniNama: string;
  tahunLulus: number;
  kompetensiKeahlian: string;
  periode: string;
  statusPengisian: 'Terkirim' | 'Diperbarui' | 'Terverifikasi';
  statusSetelahLulus: AlumniWorkStatus;
  tahunMulaiBekerja?: number;
  namaPerusahaan?: string;
  companyId?: string;
  jabatan?: string;
  bidangPekerjaan?: string;
  lokasiKerja?: string;
  kesesuaianJurusan?: 'Sesuai' | 'Tidak Sesuai';
  namaPerguruanTinggi?: string;
  programStudi?: string;
  jenisUsaha?: string;
  pengalamanPelatihan?: string;
  sertifikasiKompetensi?: string;
  saranUntukSekolah?: string;
  submittedAt: string;
  editHistory: Array<{ editedAt: string; editedBy: string; ringkasan: string }>;
}

// 21. CAREER_EVENTS
export interface CareerEvent extends BaseRecord {
  judul: string;
  jenis: 'Job Fair' | 'Campus Hiring' | 'Pelatihan Kerja' | 'Seminar Karir';
  tanggal: string;
  waktu: string;
  lokasi: string;
  perusahaanPesertaIds: string[];
  deskripsi: string;
  kuota?: number;
  dokumentasiUrl?: string;
  laporanRingkas?: string;
  status: 'Akan Datang' | 'Berlangsung' | 'Selesai';
}

// 22. EVENT_REGISTRATIONS
export interface EventRegistration extends BaseRecord {
  eventId: string;
  alumniId: string;
  namaPeserta: string;
  email: string;
  nomorWhatsapp: string;
  statusHadir: 'Terdaftar' | 'Hadir' | 'Batal';
}

// 23. RECRUITMENT_SCHEDULES
export interface RecruitmentSchedule extends BaseRecord {
  jobId: string;
  companyId: string;
  namaPerusahaan: string;
  posisi: string;
  tahap: string;
  tanggal: string;
  waktu: string;
  lokasi: string;
  pic: string;
  status: 'Terjadwal' | 'Selesai' | 'Ditunda';
}

// 24. JOB_CATEGORIES
export interface JobCategory extends BaseRecord {
  nama: string;
  deskripsi: string;
}

// 25. ACTIVITY_LOGS
export interface ActivityLog extends BaseRecord {
  userId: string;
  userName: string;
  userRole: string;
  aksi: string;
  modul: 'Auth' | 'Buletin' | 'BKK' | 'Alumni' | 'Tracer' | 'Pengaturan' | 'Backup';
  detail: string;
}

// 26. NOTIFICATIONS
export interface AppNotification extends BaseRecord {
  targetUserId?: string;
  targetRole?: UserRoleCode;
  judul: string;
  pesan: string;
  dibaca: boolean;
  link?: string;
}

// 27. MEDIA_FILES
export interface MediaFile extends BaseRecord {
  namaFile: string;
  folder:
    | 'LOGO'
    | 'ARTICLES'
    | 'ANNOUNCEMENTS'
    | 'GALLERIES'
    | 'COMPANIES'
    | 'ALUMNI'
    | 'CV'
    | 'CERTIFICATES'
    | 'MAGAZINES'
    | 'REPORTS'
    | 'BACKUPS';
  mimeType: string;
  ukuranBytes: number;
  url: string;
  pemilikUserId: string;
  isPrivate: boolean;
}

// 28. SETTINGS
export interface SystemSetting extends BaseRecord {
  key: string;
  value: string;
  kategori: string;
  deskripsi: string;
}

export interface TracerStatistics {
  totalAlumni: number;
  verifiedAlumni: number;
  filledTracerCount: number;
  trackedAlumniCount: number;
  workingCount: number;
  studyingCount: number;
  entrepreneurCount: number;
  jobSeekingCount: number;
  unemployedCount: number;
  untrackedCount: number;
  responseRate: number;
  employmentRate: number;
  byStatus: Array<{ name: string; value: number; color: string }>;
  byYear: Array<{ tahun: number; bekerja: number; kuliah: number; wirausaha: number; mencari: number; total: number }>;
  byMajor: Array<{ jurusan: string; bekerja: number; kuliah: number; wirausaha: number; mencari: number; belumTerlacak: number }>;
  linearityByMajor: Array<{
    jurusan: string;
    sesuai: number;
    tidakSesuai: number;
  }>;
  byCompany: Array<{ perusahaan: string; jumlah: number }>;
}

export interface PortalDatabase {
  users: User[];
  roles: RoleDefinition[];
  userRoles: UserRoleAssignment[];
  schoolSettings: SchoolSettings;
  articles: Article[];
  categories: Category[];
  tags: Tag[];
  articleTags: ArticleTag[];
  announcements: Announcement[];
  galleries: Gallery[];
  galleryPhotos: GalleryPhoto[];
  pages: StaticPage[];
  comments: Comment[];
  companies: Company[];
  jobVacancies: JobVacancy[];
  jobApplications: JobApplication[];
  alumni: Alumni[];
  alumniEducation: AlumniEducation[];
  alumniEmployment: AlumniEmployment[];
  tracerStudies: TracerStudy[];
  careerEvents: CareerEvent[];
  eventRegistrations: EventRegistration[];
  recruitmentSchedules: RecruitmentSchedule[];
  jobCategories: JobCategory[];
  activityLogs: ActivityLog[];
  notifications: AppNotification[];
  mediaFiles: MediaFile[];
  settings: SystemSetting[];
  tracerStatistics?: TracerStatistics;
}

export interface AuthSession {
  token: string;
  user: Omit<User, 'passwordHash' | 'salt'>;
  expiresAt: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}
