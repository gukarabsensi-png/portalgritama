import { APP_CONFIG } from '../config/appConfig';
import {
  ActivityLog,
  Alumni,
  AlumniEducation,
  AlumniEmployment,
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
  MediaFile,
  PortalDatabase,
  RecruitmentSchedule,
  SchoolSettings,
  Tag,
  TracerStatistics,
  TracerStudy,
  User,
  UserRoleCode,
} from '../types/portal';
import {
  AdminAlumniUpsertPayload,
  AdminUserCreatePayload,
  AdminUserUpdatePayload,
  AlumniRegistrationPayload,
  BulkAlumniImportOptions,
  BulkAlumniImportResult,
  BulkAlumniImportRow,
  BulkTracerImportOptions,
  BulkTracerImportResult,
  BulkTracerImportRow,
  PortalDataAdapter,
  TracerFilterParams,
} from './dataAdapter';

declare global {
  interface Window {
    google?: {
      script?: {
        run?: {
          withSuccessHandler: (cb: (res: unknown) => void) => {
            withFailureHandler: (errCb: (err: Error) => void) => Record<string, (...args: unknown[]) => void>;
          };
        };
      };
    };
  }
}

async function callGas<T>(fnName: string, ...args: unknown[]): Promise<ApiResponse<T>> {
  const runner = typeof window !== 'undefined' ? window.google?.script?.run : undefined;
  if (runner) {
    return new Promise((resolve) => {
      runner
        .withSuccessHandler((res) => resolve(res as ApiResponse<T>))
        .withFailureHandler((err) => resolve({ success: false, error: err?.message || 'Apps Script error' }))
        [fnName](...args);
    });
  }

  const gasUrl = APP_CONFIG.GAS_API_URL;
  if (gasUrl && /^https?:\/\//i.test(gasUrl)) {
    try {
      const response = await fetch(gasUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({ fn: fnName, args }),
        redirect: 'follow',
      });
      if (!response.ok) {
        return {
          success: false,
          error: `Koneksi ke server database gagal (HTTP ${response.status}).`,
        };
      }
      const parsed = (await response.json()) as ApiResponse<T>;
      return parsed;
    } catch (err) {
      return {
        success: false,
        error:
          (err as Error)?.message ||
          'Gagal menghubungi Google Apps Script Web App. Pastikan VITE_GAS_API_URL valid & akses diset ke Anyone.',
      };
    }
  }

  return {
    success: false,
    error:
      'Endpoint produksi belum dikonfigurasi. Isi VITE_GAS_API_URL di Vercel atau deploy melalui Google Apps Script.',
  };
}

function guessExtensionFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('pdf')) return 'pdf';
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('gif')) return 'gif';
  if (lower.includes('mp4')) return 'mp4';
  if (lower.includes('webm')) return 'webm';
  return 'jpg';
}

export class AppsScriptAdapter implements PortalDataAdapter {
  readonly mode = 'PRODUCTION' as const;
  private token = '';

  private async offloadDataUrl(
    rawUrl: string | undefined,
    baseName: string,
    folderKey: MediaFile['folder']
  ): Promise<string | undefined> {
    if (!rawUrl || !rawUrl.startsWith('data:')) return rawUrl;
    const match = rawUrl.match(/^data:([^;]+);base64,(.+)$/i);
    if (!match) return rawUrl;
    const mimeType = match[1];
    const base64Body = match[2];
    const ext = guessExtensionFromMime(mimeType);
    const cleanName = baseName.toLowerCase().endsWith(`.${ext}`) ? baseName : `${baseName}.${ext}`;
    const res = await callGas<MediaFile>(
      'uploadMediaFile',
      this.token,
      base64Body,
      cleanName,
      mimeType,
      folderKey
    );
    if (res.success && res.data?.url) {
      return res.data.url;
    }
    if (rawUrl.length > 45000) {
      throw new Error(
        res.error || 'Berkas terlalu besar untuk disimpan di Spreadsheet dan gagal diunggah ke Google Drive.'
      );
    }
    return rawUrl;
  }

  loginUser = async (email: string, password: string): Promise<ApiResponse<AuthSession>> => {
    const res = await callGas<AuthSession>('loginUser', email, password);
    if (res.success && res.data?.token) {
      this.token = res.data.token;
    }
    return res;
  };

  logoutUser = async () => {
    const activeToken = this.token;
    this.token = '';
    if (!activeToken) {
      return { success: true, data: null };
    }
    return callGas<null>('logoutUser', activeToken);
  };

  getCurrentUser = async (): Promise<ApiResponse<AuthSession | null>> => {
    if (!this.token) {
      return { success: true, data: null };
    }
    const res = await callGas<AuthSession | null>('getCurrentUser', this.token);
    if (!res.success || !res.data) {
      this.token = '';
    }
    return res;
  };

  changeOwnPassword = (currentPassword: string, newPassword: string) =>
    callGas<null>('changeOwnPassword', this.token, currentPassword, newPassword);

  getSchoolSettings = () => callGas<SchoolSettings>('getSchoolSettings');

  updateSchoolSettings = async (payload: Partial<SchoolSettings>): Promise<ApiResponse<SchoolSettings>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.logoUrl?.startsWith('data:')) {
        nextPayload.logoUrl = await this.offloadDataUrl(nextPayload.logoUrl, 'logo-sekolah', 'LOGO');
      }
      if (nextPayload.bannerUrl?.startsWith('data:')) {
        nextPayload.bannerUrl = await this.offloadDataUrl(nextPayload.bannerUrl, 'banner-sekolah', 'LOGO');
      }
      return callGas<SchoolSettings>('updateSchoolSettings', this.token, nextPayload);
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  getDashboardSnapshot = () => callGas<PortalDatabase>('getDashboardSnapshot', this.token);

  getArticles = (publicOnly = false) => callGas<Article[]>('getArticles', this.token, publicOnly);

  incrementArticleViews = async (id: string) => {
    await callGas<null>('incrementArticleViews', id);
  };

  createArticle = async (
    payload: Omit<Article, 'id' | 'createdAt' | 'updatedAt' | 'views'>
  ): Promise<ApiResponse<Article>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.gambarUtama?.startsWith('data:')) {
        nextPayload.gambarUtama =
          (await this.offloadDataUrl(nextPayload.gambarUtama, nextPayload.slug || 'media-berita', 'ARTICLES')) || '';
      }
      return callGas<Article>('createArticle', this.token, nextPayload);
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  updateArticle = async (id: string, payload: Partial<Article>): Promise<ApiResponse<Article>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.gambarUtama?.startsWith('data:')) {
        nextPayload.gambarUtama =
          (await this.offloadDataUrl(nextPayload.gambarUtama, `artikel-${id}`, 'ARTICLES')) || '';
      }
      return callGas<Article>('updateArticle', this.token, id, nextPayload);
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  publishArticle = (id: string, nextStatus: ArticleStatus, catatanEditor?: string) =>
    callGas<Article>('publishArticle', this.token, id, nextStatus, catatanEditor);

  deleteArticle = (id: string) => callGas<null>('deleteArticle', this.token, id);

  addComment = (articleId: string, isi: string, authorName?: string) =>
    callGas<null>('addComment', this.token, articleId, isi, authorName);

  getCategories = () => callGas<Category[]>('getCategories');

  createCategory = (payload: { nama: string; deskripsi: string }) =>
    callGas<Category>('createCategory', this.token, payload);

  deleteCategory = (id: string) => callGas<null>('deleteCategory', this.token, id);

  getTags = () => callGas<Tag[]>('getTags');

  getAnnouncements = (publicOnly = false) => callGas<Announcement[]>('getAnnouncements', this.token, publicOnly);

  createAnnouncement = async (
    payload: Omit<Announcement, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<ApiResponse<Announcement>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.lampiranUrl?.startsWith('data:')) {
        nextPayload.lampiranUrl = await this.offloadDataUrl(
          nextPayload.lampiranUrl,
          nextPayload.lampiranNama || 'lampiran-pengumuman.pdf',
          'ANNOUNCEMENTS'
        );
      }
      return callGas<Announcement>('createAnnouncement', this.token, nextPayload);
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  updateAnnouncement = async (
    id: string,
    payload: Partial<Announcement>
  ): Promise<ApiResponse<Announcement>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.lampiranUrl?.startsWith('data:')) {
        nextPayload.lampiranUrl = await this.offloadDataUrl(
          nextPayload.lampiranUrl,
          nextPayload.lampiranNama || `lampiran-${id}.pdf`,
          'ANNOUNCEMENTS'
        );
      }
      return callGas<Announcement>('updateAnnouncement', this.token, id, nextPayload);
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  deleteAnnouncement = (id: string) => callGas<null>('deleteAnnouncement', this.token, id);

  getGalleries = (publicOnly = false) => callGas<Gallery[]>('getGalleries', this.token, publicOnly);

  createGallery = async (payload: Omit<Gallery, 'id' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<Gallery>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.coverUrl?.startsWith('data:')) {
        nextPayload.coverUrl =
          (await this.offloadDataUrl(nextPayload.coverUrl, `cover-${Date.now()}`, 'GALLERIES')) || '';
      }
      if (nextPayload.videoUrl?.startsWith('data:')) {
        nextPayload.videoUrl = await this.offloadDataUrl(
          nextPayload.videoUrl,
          `video-galeri-${Date.now()}.mp4`,
          'GALLERIES'
        );
      }
      if (nextPayload.pdfUrl?.startsWith('data:')) {
        nextPayload.pdfUrl = await this.offloadDataUrl(
          nextPayload.pdfUrl,
          nextPayload.pdfFileName || `majalah-${Date.now()}.pdf`,
          'MAGAZINES'
        );
      }
      return callGas<Gallery>('createGallery', this.token, nextPayload);
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  updateGallery = async (id: string, payload: Partial<Gallery>): Promise<ApiResponse<Gallery>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.coverUrl?.startsWith('data:')) {
        nextPayload.coverUrl =
          (await this.offloadDataUrl(nextPayload.coverUrl, `cover-${id}`, 'GALLERIES')) || '';
      }
      if (nextPayload.videoUrl?.startsWith('data:')) {
        nextPayload.videoUrl = await this.offloadDataUrl(
          nextPayload.videoUrl,
          `video-${id}.mp4`,
          'GALLERIES'
        );
      }
      if (nextPayload.pdfUrl?.startsWith('data:')) {
        nextPayload.pdfUrl = await this.offloadDataUrl(
          nextPayload.pdfUrl,
          nextPayload.pdfFileName || `majalah-${id}.pdf`,
          'MAGAZINES'
        );
      }
      return callGas<Gallery>('updateGallery', this.token, id, nextPayload);
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  deleteGallery = (id: string) => callGas<null>('deleteGallery', this.token, id);

  getCompanies = () => callGas<Company[]>('getCompanies', this.token);

  createCompany = async (payload: Omit<Company, 'id' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<Company>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.logoUrl?.startsWith('data:')) {
        nextPayload.logoUrl =
          (await this.offloadDataUrl(nextPayload.logoUrl, `logo-mitra-${Date.now()}`, 'COMPANIES')) || '';
      }
      return callGas<Company>('createCompany', this.token, nextPayload);
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  updateCompany = async (id: string, payload: Partial<Company>): Promise<ApiResponse<Company>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.logoUrl?.startsWith('data:')) {
        nextPayload.logoUrl =
          (await this.offloadDataUrl(nextPayload.logoUrl, `logo-mitra-${id}`, 'COMPANIES')) || '';
      }
      return callGas<Company>('updateCompany', this.token, id, nextPayload);
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  deleteCompany = (id: string) => callGas<null>('deleteCompany', this.token, id);

  getJobCategories = () => callGas<JobCategory[]>('getJobCategories');
  getJobVacancies = (publicOnly = false) => callGas<JobVacancy[]>('getJobVacancies', this.token, publicOnly);
  createJobVacancy = (payload: Omit<JobVacancy, 'id' | 'createdAt' | 'updatedAt'>) =>
    callGas<JobVacancy>('createJobVacancy', this.token, payload);
  updateJobVacancy = (id: string, payload: Partial<JobVacancy>) =>
    callGas<JobVacancy>('updateJobVacancy', this.token, id, payload);
  verifyJobVacancy = (id: string, approve: boolean, catatan?: string) =>
    callGas<JobVacancy>('verifyJobVacancy', this.token, id, approve, catatan);
  deleteJobVacancy = (id: string) => callGas<null>('deleteJobVacancy', this.token, id);

  getJobApplications = () => callGas<JobApplication[]>('getJobApplications', this.token);

  createJobApplication = async (payload: {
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
  }): Promise<ApiResponse<JobApplication>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.cvUrl?.startsWith('data:')) {
        nextPayload.cvUrl =
          (await this.offloadDataUrl(nextPayload.cvUrl, nextPayload.cvFileName || 'CV_Pelamar.pdf', 'CV')) ||
          nextPayload.cvUrl;
      }
      if (Array.isArray(nextPayload.attachedCertificates)) {
        nextPayload.attachedCertificates = await Promise.all(
          nextPayload.attachedCertificates.map(async (cert) => {
            if (cert.fileUrl?.startsWith('data:')) {
              const uploadedUrl = await this.offloadDataUrl(
                cert.fileUrl,
                cert.fileName || `${cert.nama || 'sertifikat'}.pdf`,
                'CERTIFICATES'
              );
              return { ...cert, fileUrl: uploadedUrl || cert.fileUrl };
            }
            return cert;
          })
        );
      }
      return callGas<JobApplication>('createJobApplication', this.token, nextPayload);
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  updateApplicationStatus = (
    id: string,
    statusSeleksi: JobApplication['statusSeleksi'],
    catatanAdmin?: string,
    verifikasiPenyaluran?: boolean,
    buktiPenyaluran?: string
  ) =>
    callGas<JobApplication>(
      'updateApplicationStatus',
      this.token,
      id,
      statusSeleksi,
      catatanAdmin,
      verifikasiPenyaluran,
      buktiPenyaluran
    );

  deleteJobApplication = (id: string) => callGas<null>('deleteJobApplication', this.token, id);

  getCareerEvents = () => callGas<CareerEvent[]>('getCareerEvents');
  createCareerEvent = (payload: Omit<CareerEvent, 'id' | 'createdAt' | 'updatedAt'>) =>
    callGas<CareerEvent>('createCareerEvent', this.token, payload);
  updateCareerEvent = (id: string, payload: Partial<CareerEvent>) =>
    callGas<CareerEvent>('updateCareerEvent', this.token, id, payload);
  deleteCareerEvent = (id: string) => callGas<null>('deleteCareerEvent', this.token, id);
  registerForEvent = (eventId: string) => callGas<null>('registerForEvent', this.token, eventId);

  getRecruitmentSchedules = () => callGas<RecruitmentSchedule[]>('getRecruitmentSchedules');
  createRecruitmentSchedule = (payload: Omit<RecruitmentSchedule, 'id' | 'createdAt' | 'updatedAt'>) =>
    callGas<RecruitmentSchedule>('createRecruitmentSchedule', this.token, payload);
  updateRecruitmentSchedule = (id: string, payload: Partial<RecruitmentSchedule>) =>
    callGas<RecruitmentSchedule>('updateRecruitmentSchedule', this.token, id, payload);
  deleteRecruitmentSchedule = (id: string) => callGas<null>('deleteRecruitmentSchedule', this.token, id);

  getAlumni = () => callGas<Alumni[]>('getAlumni', this.token);
  registerAlumni = (payload: AlumniRegistrationPayload) => callGas<Alumni>('registerAlumni', payload);
  createAlumni = (payload: AdminAlumniUpsertPayload) => callGas<Alumni>('createAlumni', this.token, payload);
  updateAlumni = (id: string, payload: AdminAlumniUpsertPayload) =>
    callGas<Alumni>('updateAlumni', this.token, id, payload);
  deleteAlumni = (id: string) => callGas<null>('deleteAlumni', this.token, id);
  deleteAllAlumni = () => callGas<null>('deleteAllAlumni', this.token);
  bulkImportAlumni = (rows: BulkAlumniImportRow[], options?: BulkAlumniImportOptions) =>
    callGas<BulkAlumniImportResult>('bulkImportAlumni', this.token, rows, options);
  verifyAlumni = (id: string, status: Alumni['verifikasiStatus'], catatan?: string) =>
    callGas<Alumni>('verifyAlumni', this.token, id, status, catatan);

  updateAlumniProfile = async (id: string, payload: Partial<Alumni>): Promise<ApiResponse<Alumni>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.fotoProfil?.startsWith('data:')) {
        nextPayload.fotoProfil = await this.offloadDataUrl(nextPayload.fotoProfil, `foto-alumni-${id}`, 'ALUMNI');
      }
      if (nextPayload.cvUrl?.startsWith('data:')) {
        nextPayload.cvUrl = await this.offloadDataUrl(
          nextPayload.cvUrl,
          nextPayload.cvFileName || `CV_${id}.pdf`,
          'CV'
        );
      }
      if (Array.isArray(nextPayload.sertifikatList)) {
        nextPayload.sertifikatList = await Promise.all(
          nextPayload.sertifikatList.map(async (cert) => {
            if (cert.fileUrl?.startsWith('data:')) {
              const uploadedUrl = await this.offloadDataUrl(
                cert.fileUrl,
                cert.fileName || `${cert.nama || 'sertifikat'}.pdf`,
                'CERTIFICATES'
              );
              return { ...cert, fileUrl: uploadedUrl || cert.fileUrl };
            }
            return cert;
          })
        );
      }
      return callGas<Alumni>('updateAlumniProfile', this.token, id, nextPayload);
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  addAlumniEducation = (payload: Omit<AlumniEducation, 'id' | 'createdAt' | 'updatedAt'>) =>
    callGas<AlumniEducation>('addAlumniEducation', this.token, payload);
  addAlumniEmployment = (payload: Omit<AlumniEmployment, 'id' | 'createdAt' | 'updatedAt'>) =>
    callGas<AlumniEmployment>('addAlumniEmployment', this.token, payload);
  updateAlumniEmploymentStatusByBkk = (
    alumniId: string,
    payload: {
      statusBaru: NonNullable<Alumni['statusPekerjaanSaatIni']>;
      perusahaan?: string;
      companyId?: string;
      jabatan?: string;
      catatan: string;
    }
  ) => callGas<Alumni>('updateAlumniEmploymentStatusByBkk', this.token, alumniId, payload);

  getTracerStudies = () => callGas<TracerStudy[]>('getTracerStudies', this.token);
  submitTracerStudy = (
    payload: Omit<TracerStudy, 'id' | 'createdAt' | 'updatedAt' | 'submittedAt' | 'editHistory' | 'statusPengisian'>
  ) => callGas<TracerStudy>('submitTracerStudy', this.token, payload);
  updateTracerStudy = (
    id: string,
    payload: Partial<Omit<TracerStudy, 'id' | 'createdAt' | 'updatedAt' | 'submittedAt' | 'editHistory'>>
  ) => callGas<TracerStudy>('updateTracerStudy', this.token, id, payload);
  deleteTracerStudy = (id: string) => callGas<null>('deleteTracerStudy', this.token, id);
  bulkImportTracerStudy = (rows: BulkTracerImportRow[], options?: BulkTracerImportOptions) =>
    callGas<BulkTracerImportResult>('bulkImportTracerStudy', this.token, rows, options);
  getTracerStatistics = (filters?: TracerFilterParams) =>
    callGas<TracerStatistics>('getTracerStatistics', this.token, filters);

  getUsers = () => callGas<Array<Omit<User, 'passwordHash' | 'salt'>>>('getUsers', this.token);
  createUser = (payload: AdminUserCreatePayload) =>
    callGas<Omit<User, 'passwordHash' | 'salt'>>('createUser', this.token, payload);
  updateUser = (id: string, payload: AdminUserUpdatePayload) =>
    callGas<Omit<User, 'passwordHash' | 'salt'>>('updateUser', this.token, id, payload);
  updateUserRoleAndStatus = (id: string, role: UserRoleCode, status: User['status']) =>
    callGas<null>('updateUserRoleAndStatus', this.token, id, role, status);
  deleteUser = (id: string) => callGas<null>('deleteUser', this.token, id);
  getNotifications = () => callGas<AppNotification[]>('getNotifications', this.token);
  markNotificationRead = async (id: string) => {
    await callGas<null>('markNotificationRead', this.token, id);
  };
  getActivityLogs = () => callGas<ActivityLog[]>('getActivityLogs', this.token);
  createBackup = () => callGas<PortalDatabase>('createBackup', this.token);
  restoreBackup = (snapshot: PortalDatabase) => callGas<null>('restoreBackup', this.token, snapshot);
  resetDemoData = async () => ({
    success: false,
    error: 'Reset demo data tidak tersedia di mode PRODUCTION.',
  });
  resetAllData = () => callGas<null>('resetAllData', this.token);
}
