import { APP_CONFIG } from '../config/appConfig';
import {
  ActivityLog,
  Alumni,
  AlumniEducation,
  AlumniEmployment,
  AlumniVerificationStatus,
  AlumniWorkStatus,
  Announcement,
  ApiResponse,
  AppNotification,
  Article,
  ArticleStatus,
  AuthSession,
  CareerEvent,
  Category,
  Company,
  Gallery,
  JobApplication,
  JobCategory,
  JobVacancy,
  PortalDatabase,
  RecruitmentSchedule,
  SchoolSettings,
  Tag,
  TracerStatistics,
  TracerStudy,
  User,
  UserRoleCode,
} from '../types/portal';

export interface TracerFilterParams {
  tahunLulus?: number | 'ALL';
  jurusan?: string | 'ALL';
  status?: string | 'ALL';
  perusahaan?: string | 'ALL';
  periode?: string | 'ALL';
}

export interface AlumniRegistrationPayload {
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
  password: string;
}

export interface BulkAlumniImportRow {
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
  statusPekerjaanSaatIni?: AlumniWorkStatus;
  perusahaanSaatIni?: string;
  jabatanSaatIni?: string;
  verifikasiStatus?: AlumniVerificationStatus;
}

export interface BulkAlumniImportOptions {
  autoVerify?: boolean;
  defaultPassword?: string;
}

export interface BulkAlumniImportResult {
  insertedCount: number;
  skippedCount: number;
  errors: Array<{ rowNumber: number; label: string; reason: string }>;
}

export interface BulkTracerImportRow {
  namaLengkap: string;
  nisn?: string;
  tahunLulus?: number;
  jurusan?: string;
  periode?: string;
  statusSetelahLulus: AlumniWorkStatus;
  namaPerusahaan?: string;
  jabatan?: string;
  kesesuaianJurusan?: TracerStudy['kesesuaianJurusan'];
  namaPerguruanTinggi?: string;
  programStudi?: string;
  jenisUsaha?: string;
  saranUntukSekolah?: string;
  email?: string;
  nomorWhatsapp?: string;
  alamat?: string;
  jenisKelamin?: 'Laki-laki' | 'Perempuan';
}

export interface BulkTracerImportOptions {
  defaultPeriode?: string;
  autoCreateMissingAlumni?: boolean;
  defaultPassword?: string;
}

export interface BulkTracerImportResult {
  insertedTracerCount: number;
  updatedTracerCount: number;
  createdAlumniCount: number;
  updatedAlumniCount: number;
  skippedCount: number;
  errors: Array<{ rowNumber: number; label: string; reason: string }>;
}

export interface AdminAlumniUpsertPayload {
  namaLengkap: string;
  nisn: string;
  nis: string;
  tahunLulus: number;
  jurusan: string;
  jenisKelamin: 'Laki-laki' | 'Perempuan';
  tempatLahir?: string;
  tanggalLahir?: string;
  email?: string;
  nomorWhatsapp?: string;
  alamat?: string;
  verifikasiStatus: AlumniVerificationStatus;
  statusPekerjaanSaatIni?: AlumniWorkStatus;
  companyIdSaatIni?: string;
  perusahaanSaatIni?: string;
  jabatanSaatIni?: string;
  kesesuaianJurusan?: TracerStudy['kesesuaianJurusan'];
  password?: string;
}

export interface AdminUserCreatePayload {
  nama: string;
  email: string;
  role: UserRoleCode;
  status?: User['status'];
  password: string;
}

export interface AdminUserUpdatePayload {
  nama?: string;
  email?: string;
  role?: UserRoleCode;
  status?: User['status'];
  newPassword?: string;
  unlockAccount?: boolean;
}

export interface PortalDataAdapter {
  readonly mode: 'MOCK' | 'PRODUCTION';
  // Auth & Session
  loginUser(email: string, password: string): Promise<ApiResponse<AuthSession>>;
  logoutUser(): Promise<ApiResponse<null>>;
  getCurrentUser(): Promise<ApiResponse<AuthSession | null>>;
  changeOwnPassword(currentPassword: string, newPassword: string): Promise<ApiResponse<null>>;

  // Public & Global Snapshot
  getSchoolSettings(): Promise<ApiResponse<SchoolSettings>>;
  updateSchoolSettings(payload: Partial<SchoolSettings>): Promise<ApiResponse<SchoolSettings>>;
  getDashboardSnapshot(): Promise<ApiResponse<PortalDatabase>>;

  // Buletin
  getArticles(publicOnly?: boolean): Promise<ApiResponse<Article[]>>;
  incrementArticleViews(id: string): Promise<void>;
  createArticle(payload: Omit<Article, 'id' | 'createdAt' | 'updatedAt' | 'views'>): Promise<ApiResponse<Article>>;
  updateArticle(id: string, payload: Partial<Article>): Promise<ApiResponse<Article>>;
  publishArticle(id: string, nextStatus: ArticleStatus, catatanEditor?: string): Promise<ApiResponse<Article>>;
  deleteArticle(id: string): Promise<ApiResponse<null>>;
  addComment(articleId: string, isi: string, authorName?: string): Promise<ApiResponse<null>>;

  getCategories(): Promise<ApiResponse<Category[]>>;
  createCategory(payload: { nama: string; deskripsi: string }): Promise<ApiResponse<Category>>;
  deleteCategory(id: string): Promise<ApiResponse<null>>;
  getTags(): Promise<ApiResponse<Tag[]>>;

  getAnnouncements(publicOnly?: boolean): Promise<ApiResponse<Announcement[]>>;
  createAnnouncement(payload: Omit<Announcement, 'id' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<Announcement>>;
  updateAnnouncement(id: string, payload: Partial<Announcement>): Promise<ApiResponse<Announcement>>;
  deleteAnnouncement(id: string): Promise<ApiResponse<null>>;

  getGalleries(publicOnly?: boolean): Promise<ApiResponse<Gallery[]>>;
  createGallery(payload: Omit<Gallery, 'id' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<Gallery>>;
  updateGallery(id: string, payload: Partial<Gallery>): Promise<ApiResponse<Gallery>>;
  deleteGallery(id: string): Promise<ApiResponse<null>>;

  // BKK
  getCompanies(): Promise<ApiResponse<Company[]>>;
  createCompany(payload: Omit<Company, 'id' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<Company>>;
  updateCompany(id: string, payload: Partial<Company>): Promise<ApiResponse<Company>>;
  deleteCompany(id: string): Promise<ApiResponse<null>>;

  getJobCategories(): Promise<ApiResponse<JobCategory[]>>;
  getJobVacancies(publicOnly?: boolean): Promise<ApiResponse<JobVacancy[]>>;
  createJobVacancy(payload: Omit<JobVacancy, 'id' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<JobVacancy>>;
  updateJobVacancy(id: string, payload: Partial<JobVacancy>): Promise<ApiResponse<JobVacancy>>;
  verifyJobVacancy(id: string, approve: boolean, catatan?: string): Promise<ApiResponse<JobVacancy>>;
  deleteJobVacancy(id: string): Promise<ApiResponse<null>>;

  getJobApplications(): Promise<ApiResponse<JobApplication[]>>;
  createJobApplication(payload: {
    jobId: string;
    suratLamaran: string;
    cvFileName: string;
    cvUrl: string;
    email?: string;
    nomorWhatsapp?: string;
    alamat?: string;
    keahlian?: string[];
    attachedCertificates?: Array<{
      id: string;
      nama: string;
      penerbit: string;
      tahun: number;
      fileUrl: string;
      fileName?: string;
    }>;
  }): Promise<ApiResponse<JobApplication>>;
  updateApplicationStatus(
    id: string,
    statusSeleksi: JobApplication['statusSeleksi'],
    catatanAdmin?: string,
    verifikasiPenyaluran?: boolean,
    buktiPenyaluran?: string
  ): Promise<ApiResponse<JobApplication>>;
  deleteJobApplication(id: string): Promise<ApiResponse<null>>;

  getCareerEvents(): Promise<ApiResponse<CareerEvent[]>>;
  createCareerEvent(payload: Omit<CareerEvent, 'id' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<CareerEvent>>;
  updateCareerEvent(id: string, payload: Partial<CareerEvent>): Promise<ApiResponse<CareerEvent>>;
  deleteCareerEvent(id: string): Promise<ApiResponse<null>>;
  registerForEvent(eventId: string): Promise<ApiResponse<null>>;

  getRecruitmentSchedules(): Promise<ApiResponse<RecruitmentSchedule[]>>;
  createRecruitmentSchedule(
    payload: Omit<RecruitmentSchedule, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<ApiResponse<RecruitmentSchedule>>;
  updateRecruitmentSchedule(
    id: string,
    payload: Partial<RecruitmentSchedule>
  ): Promise<ApiResponse<RecruitmentSchedule>>;
  deleteRecruitmentSchedule(id: string): Promise<ApiResponse<null>>;

  // Alumni & Tracer Study
  getAlumni(): Promise<ApiResponse<Alumni[]>>;
  registerAlumni(payload: AlumniRegistrationPayload): Promise<ApiResponse<Alumni>>;
  createAlumni(payload: AdminAlumniUpsertPayload): Promise<ApiResponse<Alumni>>;
  updateAlumni(id: string, payload: AdminAlumniUpsertPayload): Promise<ApiResponse<Alumni>>;
  deleteAlumni(id: string): Promise<ApiResponse<null>>;
  deleteAllAlumni(): Promise<ApiResponse<null>>;
  bulkImportAlumni(
    rows: BulkAlumniImportRow[],
    options?: BulkAlumniImportOptions
  ): Promise<ApiResponse<BulkAlumniImportResult>>;
  verifyAlumni(id: string, status: Alumni['verifikasiStatus'], catatan?: string): Promise<ApiResponse<Alumni>>;
  updateAlumniProfile(id: string, payload: Partial<Alumni>): Promise<ApiResponse<Alumni>>;
  addAlumniEducation(payload: Omit<AlumniEducation, 'id' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<AlumniEducation>>;
  addAlumniEmployment(payload: Omit<AlumniEmployment, 'id' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<AlumniEmployment>>;
  updateAlumniEmploymentStatusByBkk(
    alumniId: string,
    payload: {
      statusBaru: NonNullable<Alumni['statusPekerjaanSaatIni']>;
      perusahaan?: string;
      companyId?: string;
      jabatan?: string;
      catatan: string;
    }
  ): Promise<ApiResponse<Alumni>>;

  getTracerStudies(): Promise<ApiResponse<TracerStudy[]>>;
  submitTracerStudy(
    payload: Omit<TracerStudy, 'id' | 'createdAt' | 'updatedAt' | 'submittedAt' | 'editHistory' | 'statusPengisian'>
  ): Promise<ApiResponse<TracerStudy>>;
  updateTracerStudy(
    id: string,
    payload: Partial<Omit<TracerStudy, 'id' | 'createdAt' | 'updatedAt' | 'submittedAt' | 'editHistory'>>
  ): Promise<ApiResponse<TracerStudy>>;
  deleteTracerStudy(id: string): Promise<ApiResponse<null>>;
  bulkImportTracerStudy(
    rows: BulkTracerImportRow[],
    options?: BulkTracerImportOptions
  ): Promise<ApiResponse<BulkTracerImportResult>>;
  getTracerStatistics(filters?: TracerFilterParams): Promise<ApiResponse<TracerStatistics>>;

  // Users, Notifications, Logs & Backup
  getUsers(): Promise<ApiResponse<Array<Omit<User, 'passwordHash' | 'salt'>>>>;
  createUser(payload: AdminUserCreatePayload): Promise<ApiResponse<Omit<User, 'passwordHash' | 'salt'>>>;
  updateUser(id: string, payload: AdminUserUpdatePayload): Promise<ApiResponse<Omit<User, 'passwordHash' | 'salt'>>>;
  updateUserRoleAndStatus(id: string, role: UserRoleCode, status: User['status']): Promise<ApiResponse<null>>;
  deleteUser(id: string): Promise<ApiResponse<null>>;
  getNotifications(): Promise<ApiResponse<AppNotification[]>>;
  markNotificationRead(id: string): Promise<void>;
  getActivityLogs(): Promise<ApiResponse<ActivityLog[]>>;
  createBackup(): Promise<ApiResponse<PortalDatabase>>;
  restoreBackup(snapshot: PortalDatabase): Promise<ApiResponse<null>>;
  resetDemoData(): Promise<ApiResponse<null>>;
  resetAllData(): Promise<ApiResponse<null>>;
}
