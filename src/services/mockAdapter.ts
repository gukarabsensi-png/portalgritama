import { APP_CONFIG } from '../config/appConfig';
import { INITIAL_DEMO_DATABASE } from '../data/demoSeed';
import {
  ActivityLog,
  Alumni,
  AlumniEducation,
  AlumniEmployment,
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
import {
  ANNOUNCEMENT_MANAGE_ROLES,
  canViewSpecificCompanyContact,
  createSalt,
  generateSlug,
  hashPassword,
  isJobDeadlinePassed,
  normalizeSocialMediaSettings,
  ROLE_LABELS,
  sanitizeRichHtml,
  sanitizeUrl,
  sortJobsByClosingDate,
  validateSocialUrl,
  validateWhatsappNumber,
} from '../utils/security';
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

const VALID_USER_ROLES: UserRoleCode[] = [
  'SUPER_ADMIN',
  'ADMIN_UTAMA',
  'ADMIN_BULETIN',
  'EDITOR',
  'PENULIS',
  'ADMIN_BKK',
  'GURU',
  'SISWA',
  'ALUMNI',
  'PERUSAHAAN',
];

const VALID_USER_STATUSES: Array<User['status']> = ['Active', 'Pending', 'Suspended'];

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeCompanyKey(name?: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/\b(pt|cv|ud|tbk|persero)\.?\s*/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeKesesuaianJurusan(val?: string): TracerStudy['kesesuaianJurusan'] | undefined {
  if (!val) return undefined;
  const lower = val.trim().toLowerCase();
  if (lower === 'sangat sesuai' || lower === 'sesuai') return 'Sesuai';
  if (lower === 'kurang sesuai' || lower === 'tidak sesuai') return 'Tidak Sesuai';
  return undefined;
}

const VALID_ALUMNI_WORK_STATUSES: AlumniWorkStatus[] = [
  'Bekerja',
  'Melanjutkan pendidikan',
  'Berwirausaha',
  'Mencari pekerjaan',
];

function normalizeAlumniWorkStatus(val?: string): AlumniWorkStatus | undefined {
  if (!val) return undefined;
  const cleaned = val.trim().toLowerCase();
  if (!cleaned) return undefined;
  const exact = VALID_ALUMNI_WORK_STATUSES.find((s) => s.toLowerCase() === cleaned);
  if (exact) return exact;
  if (
    cleaned === 'kuliah' ||
    cleaned.includes('kuliah') ||
    cleaned.includes('studi') ||
    cleaned.includes('pendidikan')
  ) {
    return 'Melanjutkan pendidikan';
  }
  if (cleaned === 'wirausaha' || cleaned.includes('usaha')) return 'Berwirausaha';
  if (cleaned.includes('cari') || cleaned.includes('belum') || cleaned.includes('lain')) {
    return 'Mencari pekerjaan';
  }
  if (cleaned.includes('kerja')) return 'Bekerja';
  return undefined;
}

function stripSensitiveUser(user: User): Omit<User, 'passwordHash' | 'salt'> {
  const { passwordHash: _ph, salt: _s, ...safe } = user;
  return safe;
}

export class MockDataAdapter implements PortalDataAdapter {
  readonly mode = 'MOCK' as const;
  private db: PortalDatabase;
  private initialized = false;
  private activeSession: AuthSession | null = null;

  constructor() {
    this.db = structuredClone(INITIAL_DEMO_DATABASE);
  }

  private async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    try {
      const saved = localStorage.getItem(APP_CONFIG.STORAGE_KEY);
      if (saved) {
        this.db = JSON.parse(saved) as PortalDatabase;
        let migrated = false;
        if (
          !this.db.schoolSettings.bkkContactEmail ||
          this.db.schoolSettings.bkkContactEmail === 'bkk@smknbaktinusantara.sch.id'
        ) {
          this.db.schoolSettings.bkkContactEmail = 'bkk@smkpgri1taman.sch.id';
          migrated = true;
        }
        if (Array.isArray(this.db.tracerStudies)) {
          this.db.tracerStudies = this.db.tracerStudies.map((t) => {
            const rawK = (t as unknown as { kesesuaianJurusan?: string }).kesesuaianJurusan;
            const normK = normalizeKesesuaianJurusan(rawK);
            if (rawK !== normK) {
              migrated = true;
              return { ...t, kesesuaianJurusan: normK };
            }
            return t;
          });
        }
        if (Array.isArray(this.db.users)) {
          this.db.users = this.db.users.map((u) => {
            if ((u.role as string) === 'ADMIN_ALUMNI') {
              migrated = true;
              return { ...u, role: 'ADMIN_BKK' };
            }
            return u;
          });
        }
        if (Array.isArray(this.db.userRoles)) {
          this.db.userRoles = this.db.userRoles.map((ur) => {
            if ((ur.roleCode as string) === 'ADMIN_ALUMNI') {
              migrated = true;
              return { ...ur, roleCode: 'ADMIN_BKK' };
            }
            return ur;
          });
        }
        if (Array.isArray(this.db.roles)) {
          const hadAlumniRole = this.db.roles.some((r) => (r.code as string) === 'ADMIN_ALUMNI');
          if (hadAlumniRole) {
            this.db.roles = this.db.roles
              .filter((r) => (r.code as string) !== 'ADMIN_ALUMNI')
              .map((r) =>
                r.code === 'ADMIN_BKK'
                  ? {
                      ...r,
                      nama: 'Admin BKK & Alumni',
                      deskripsi:
                        'Mengelola perusahaan mitra, lowongan, lamaran, job fair, penyaluran, verifikasi alumni, dan tracer study.',
                      permissions: ['bkk:*', 'alumni:*', 'tracer:*', 'reports:read'],
                    }
                  : r
              );
            migrated = true;
          }
        }
        if (Array.isArray(this.db.notifications)) {
          this.db.notifications = this.db.notifications.map((n) => {
            if ((n.targetRole as string) === 'ADMIN_ALUMNI') {
              migrated = true;
              return { ...n, targetRole: 'ADMIN_BKK' };
            }
            return n;
          });
        }
        if (this.reconcileAlumniAndTracer()) {
          migrated = true;
        }
        if (migrated) {
          this.persist();
        }
      } else {
        // Compute hashed demo passwords using Web Crypto on first boot
        for (const u of this.db.users) {
          if (u.passwordHash === 'PENDING_INIT_DEMO_PASSWORD') {
            u.passwordHash = await hashPassword('DemoPassword123!', u.salt);
          }
        }
        this.reconcileAlumniAndTracer();
        this.persist();
      }
      const savedSession = sessionStorage.getItem(APP_CONFIG.SESSION_STORAGE_KEY);
      if (savedSession) {
        const parsed = JSON.parse(savedSession) as AuthSession;
        if (new Date(parsed.expiresAt).getTime() > Date.now()) {
          if ((parsed.user.role as string) === 'ADMIN_ALUMNI') {
            parsed.user.role = 'ADMIN_BKK';
            sessionStorage.setItem(APP_CONFIG.SESSION_STORAGE_KEY, JSON.stringify(parsed));
          }
          this.activeSession = parsed;
        } else {
          sessionStorage.removeItem(APP_CONFIG.SESSION_STORAGE_KEY);
        }
      }
    } catch {
      this.db = structuredClone(INITIAL_DEMO_DATABASE);
    }
    this.initialized = true;
  }

  private persist(): void {
    try {
      localStorage.setItem(APP_CONFIG.STORAGE_KEY, JSON.stringify(this.db));
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }

  private logActivity(aksi: string, modul: ActivityLog['modul'], detail: string): void {
    const actor = this.activeSession?.user;
    this.db.activityLogs.unshift({
      id: makeId('LOG'),
      userId: actor?.id ?? 'PUBLIC',
      userName: actor?.nama ?? 'Pengunjung Publik',
      userRole: actor?.role ?? 'PUBLIC',
      aksi,
      modul,
      detail,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
    if (this.db.activityLogs.length > 200) {
      this.db.activityLogs = this.db.activityLogs.slice(0, 200);
    }
  }

  private getValidSessionUser(): Omit<User, 'passwordHash' | 'salt'> | null {
    if (!this.activeSession || new Date(this.activeSession.expiresAt).getTime() <= Date.now()) {
      return null;
    }
    return this.activeSession.user;
  }

  private sanitizeCompanyForViewer(company: Company): Company {
    const viewer = this.getValidSessionUser();
    if (canViewSpecificCompanyContact(viewer, company.id)) {
      return company;
    }
    return {
      ...company,
      namaHrd: '',
      emailHrd: '',
      nomorWhatsapp: '',
    };
  }

  private sanitizeJobForViewer(job: JobVacancy): JobVacancy {
    const viewer = this.getValidSessionUser();
    if (canViewSpecificCompanyContact(viewer, job.companyId)) {
      return job;
    }
    return {
      ...job,
      kontakHrd: '',
    };
  }

  private requireAuth(allowedRoles?: UserRoleCode[]): Omit<User, 'passwordHash' | 'salt'> {
    if (!this.activeSession || new Date(this.activeSession.expiresAt).getTime() <= Date.now()) {
      this.activeSession = null;
      throw new Error('Sesi Anda telah berakhir. Silakan masuk kembali.');
    }
    if (allowedRoles && !allowedRoles.includes(this.activeSession.user.role)) {
      throw new Error(`Akses ditolak untuk peran ${ROLE_LABELS[this.activeSession.user.role]}.`);
    }
    return this.activeSession.user;
  }

  async loginUser(email: string, password: string): Promise<ApiResponse<AuthSession>> {
    await this.ensureInitialized();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { success: false, error: 'Email dan kata sandi wajib diisi.' };
    }

    const user = this.db.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!user) {
      return { success: false, error: 'Email atau kata sandi tidak valid.' };
    }

    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
      return {
        success: false,
        error: 'Akun sementara dikunci karena terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.',
      };
    }

    if (user.status === 'Pending') {
      return {
        success: false,
        error: 'Akun Anda masih menunggu verifikasi Admin BKK/Super Admin.',
      };
    }

    if (user.status === 'Suspended') {
      return {
        success: false,
        error: 'Akun Anda dinonaktifkan. Hubungi Super Admin sekolah.',
      };
    }

    // Initialize hash if somehow pending
    if (user.passwordHash === 'PENDING_INIT_DEMO_PASSWORD') {
      user.passwordHash = await hashPassword('DemoPassword123!', user.salt);
    }

    const attemptHash = await hashPassword(password, user.salt);
    if (attemptHash !== user.passwordHash) {
      user.failedAttempts += 1;
      if (user.failedAttempts >= APP_CONFIG.MAX_LOGIN_ATTEMPTS) {
        user.lockedUntil = new Date(Date.now() + APP_CONFIG.LOCKOUT_MS).toISOString();
      }
      this.persist();
      return { success: false, error: 'Email atau kata sandi tidak valid.' };
    }

    user.failedAttempts = 0;
    user.lockedUntil = undefined;
    user.updatedAt = nowIso();

    const session: AuthSession = {
      token: `mock-sess-${makeId('TOK')}`,
      user: stripSensitiveUser(user),
      expiresAt: new Date(Date.now() + APP_CONFIG.SESSION_TTL_MS).toISOString(),
    };
    this.activeSession = session;
    try {
      sessionStorage.setItem(APP_CONFIG.SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // ignore
    }
    this.logActivity('LOGIN_BERHASIL', 'Auth', `${user.nama} (${ROLE_LABELS[user.role]}) masuk ke portal.`);
    this.persist();
    return { success: true, data: session, message: `Selamat datang, ${user.nama}` };
  }

  async logoutUser(): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    if (this.activeSession) {
      this.logActivity('LOGOUT', 'Auth', `${this.activeSession.user.nama} keluar dari portal.`);
      this.persist();
    }
    this.activeSession = null;
    try {
      sessionStorage.removeItem(APP_CONFIG.SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    return { success: true, data: null };
  }

  async getCurrentUser(): Promise<ApiResponse<AuthSession | null>> {
    await this.ensureInitialized();
    if (this.activeSession && new Date(this.activeSession.expiresAt).getTime() <= Date.now()) {
      this.activeSession = null;
    }
    return { success: true, data: this.activeSession };
  }

  async changeOwnPassword(currentPassword: string, newPassword: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth();
      if (!currentPassword) {
        return { success: false, error: 'Kata sandi saat ini wajib diisi.' };
      }
      if (!newPassword || newPassword.trim().length < 8) {
        return { success: false, error: 'Kata sandi baru minimal 8 karakter.' };
      }

      const user = this.db.users.find((u) => u.id === actor.id);
      if (!user) {
        return { success: false, error: 'Akun pengguna tidak ditemukan.' };
      }
      if (user.status !== 'Active') {
        return { success: false, error: 'Akun Anda tidak aktif.' };
      }

      if (user.passwordHash === 'PENDING_INIT_DEMO_PASSWORD') {
        user.passwordHash = await hashPassword('DemoPassword123!', user.salt);
      }

      const currentHash = await hashPassword(currentPassword, user.salt);
      if (currentHash !== user.passwordHash) {
        return { success: false, error: 'Kata sandi saat ini tidak sesuai.' };
      }

      if (newPassword === currentPassword) {
        return { success: false, error: 'Kata sandi baru harus berbeda dari kata sandi saat ini.' };
      }

      const nextSalt = createSalt();
      user.salt = nextSalt;
      user.passwordHash = await hashPassword(newPassword, nextSalt);
      user.updatedAt = nowIso();

      this.logActivity('GANTI_KATA_SANDI', 'Auth', `${user.nama} memperbarui kata sandi akunnya.`);
      this.persist();
      return { success: true, data: null, message: 'Kata sandi Anda berhasil diperbarui.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async getSchoolSettings(): Promise<ApiResponse<SchoolSettings>> {
    await this.ensureInitialized();
    const current = structuredClone(this.db.schoolSettings);
    current.socialMedia = normalizeSocialMediaSettings(current.socialMedia);
    return { success: true, data: current };
  }

  async updateSchoolSettings(payload: Partial<SchoolSettings>): Promise<ApiResponse<SchoolSettings>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      let safePayload: Partial<SchoolSettings> = { ...payload };
      if (actor.role !== 'SUPER_ADMIN') {
        const restrictedPatch: Partial<SchoolSettings> = {};
        if (payload.tracerActivePeriod !== undefined) {
          const cleanPeriod = String(payload.tracerActivePeriod).trim();
          if (!cleanPeriod) {
            throw new Error('Periode Tracer Study aktif wajib diisi.');
          }
          restrictedPatch.tracerActivePeriod = cleanPeriod;
        }
        if (payload.tracerAllowEdit !== undefined) {
          restrictedPatch.tracerAllowEdit = Boolean(payload.tracerAllowEdit);
        }
        if (Object.keys(restrictedPatch).length === 0) {
          throw new Error('Hanya Super Admin yang berhak mengubah pengaturan identitas dan sistem sekolah.');
        }
        safePayload = restrictedPatch;
      }

      let nextSocial = this.db.schoolSettings.socialMedia;
      if (safePayload.socialMedia !== undefined) {
        const platforms: Array<{ key: 'instagram' | 'facebook' | 'youtube' | 'tiktok'; label: string }> = [
          { key: 'instagram', label: 'Instagram' },
          { key: 'facebook', label: 'Facebook' },
          { key: 'youtube', label: 'YouTube' },
          { key: 'tiktok', label: 'TikTok' },
        ];
        for (const p of platforms) {
          const check = validateSocialUrl(safePayload.socialMedia[p.key]?.url || '', p.label);
          if (!check.valid) throw new Error(check.error);
        }
        const waCheck = validateWhatsappNumber(safePayload.socialMedia.whatsapp?.number || '');
        if (!waCheck.valid) throw new Error(waCheck.error);
        nextSocial = normalizeSocialMediaSettings(safePayload.socialMedia);
      }

      this.db.schoolSettings = {
        ...this.db.schoolSettings,
        ...safePayload,
        logoUrl: safePayload.logoUrl !== undefined ? sanitizeUrl(safePayload.logoUrl) : this.db.schoolSettings.logoUrl,
        bannerUrl: safePayload.bannerUrl !== undefined ? sanitizeUrl(safePayload.bannerUrl) : this.db.schoolSettings.bannerUrl,
        kompetensiJurusan:
          safePayload.kompetensiJurusan !== undefined
            ? Array.from(new Set(safePayload.kompetensiJurusan.map((j) => j.trim()).filter(Boolean)))
            : this.db.schoolSettings.kompetensiJurusan,
        socialMedia: normalizeSocialMediaSettings(nextSocial),
        updatedAt: nowIso(),
      };
      this.logActivity('UBAH_PENGATURAN_SEKOLAH', 'Pengaturan', 'Identitas, media sosial, atau konfigurasi sekolah diperbarui.');
      this.persist();
      return { success: true, data: structuredClone(this.db.schoolSettings), message: 'Pengaturan sekolah berhasil disimpan.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async getDashboardSnapshot(): Promise<ApiResponse<PortalDatabase>> {
    await this.ensureInitialized();
    if (this.syncExpiredJobs()) {
      this.persist();
    }
    const cloned = structuredClone(this.db);
    cloned.users = cloned.users.map((u) => ({ ...u, passwordHash: '***', salt: '***' }));
    cloned.companies = cloned.companies.map((c) => this.sanitizeCompanyForViewer(c));
    cloned.jobVacancies = sortJobsByClosingDate(
      cloned.jobVacancies.map((j) => this.sanitizeJobForViewer(j)),
      'soonest'
    );
    const viewer = this.getValidSessionUser();
    const isSuperAdmin = viewer?.role === 'SUPER_ADMIN';
    if (!isSuperAdmin) {
      cloned.activityLogs = [];
    }
    if (!viewer) {
      cloned.jobApplications = [];
    } else if (viewer.role === 'ALUMNI') {
      cloned.jobApplications = cloned.jobApplications.filter(
        (a) => Boolean(viewer.alumniId) && a.alumniId === viewer.alumniId
      );
    } else if (viewer.role === 'PERUSAHAAN') {
      const companyJobs = new Set(
        cloned.jobVacancies.filter((j) => j.companyId === viewer.companyId).map((j) => j.id)
      );
      cloned.jobApplications = cloned.jobApplications.filter((a) => companyJobs.has(a.jobId));
    } else if (viewer.role !== 'ADMIN_BKK' && viewer.role !== 'ADMIN_UTAMA' && viewer.role !== 'SUPER_ADMIN') {
      cloned.jobApplications = [];
    }
    return { success: true, data: cloned };
  }

  async getArticles(publicOnly = false): Promise<ApiResponse<Article[]>> {
    await this.ensureInitialized();
    const list = publicOnly
      ? this.db.articles.filter((a) => a.status === 'Published')
      : this.db.articles;
    return {
      success: true,
      data: structuredClone(list).sort((a, b) => b.tanggalPublikasi.localeCompare(a.tanggalPublikasi)),
    };
  }

  async incrementArticleViews(id: string): Promise<void> {
    await this.ensureInitialized();
    const article = this.db.articles.find((a) => a.id === id);
    if (article) {
      article.views += 1;
      this.persist();
    }
  }

  async createArticle(payload: Omit<Article, 'id' | 'createdAt' | 'updatedAt' | 'views'>): Promise<ApiResponse<Article>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR', 'PENULIS', 'GURU']);
      if (!payload.judul.trim()) return { success: false, error: 'Judul berita wajib diisi.' };
      const canPin =
        actor.role === 'SUPER_ADMIN' ||
        actor.role === 'ADMIN_UTAMA' ||
        actor.role === 'ADMIN_BULETIN' ||
        actor.role === 'EDITOR';
      const initialStatus: ArticleStatus =
        actor.role === 'PENULIS' || actor.role === 'GURU'
          ? payload.status === 'Published'
            ? 'Menunggu persetujuan'
            : payload.status
          : payload.status;
      const isFeatured = canPin ? Boolean(payload.featured) : false;
      const newId = makeId('ART');

      if (isFeatured && initialStatus === 'Published') {
        this.db.articles.forEach((a) => {
          if (a.id !== newId && a.featured) a.featured = false;
        });
      }

      const created: Article = {
        ...payload,
        id: newId,
        slug: payload.slug || generateSlug(payload.judul),
        gambarUtama: sanitizeUrl(payload.gambarUtama),
        gambarTambahan: Array.isArray(payload.gambarTambahan)
          ? Array.from(new Set(payload.gambarTambahan.map((u) => sanitizeUrl(u)).filter(Boolean))).slice(0, 10)
          : [],
        isiBerita: sanitizeRichHtml(payload.isiBerita),
        penulisId: actor.id,
        penulisNama: payload.penulisNama || actor.nama,
        status: initialStatus,
        featured: isFeatured,
        views: 0,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.db.articles.unshift(created);
      this.logActivity('TAMBAH_ARTIKEL', 'Buletin', `Membuat berita "${created.judul}" (${created.status}).`);
      this.persist();
      return { success: true, data: created, message: 'Artikel berhasil disimpan.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateArticle(id: string, payload: Partial<Article>): Promise<ApiResponse<Article>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR', 'PENULIS', 'GURU']);
      const idx = this.db.articles.findIndex((a) => a.id === id);
      if (idx === -1) return { success: false, error: 'Artikel tidak ditemukan.' };
      const current = this.db.articles[idx];
      if ((actor.role === 'PENULIS' || actor.role === 'GURU') && current.penulisId !== actor.id) {
        return { success: false, error: 'Anda hanya dapat mengubah artikel milik Anda sendiri.' };
      }
      const canPin =
        actor.role === 'SUPER_ADMIN' ||
        actor.role === 'ADMIN_UTAMA' ||
        actor.role === 'ADMIN_BULETIN' ||
        actor.role === 'EDITOR';
      const nextStatus =
        (actor.role === 'PENULIS' || actor.role === 'GURU') && payload.status === 'Published'
          ? 'Menunggu persetujuan'
          : payload.status ?? current.status;
      const nextFeatured =
        canPin && payload.featured !== undefined ? Boolean(payload.featured) : Boolean(current.featured);

      if (nextFeatured && nextStatus === 'Published') {
        this.db.articles.forEach((a) => {
          if (a.id !== id && a.featured) a.featured = false;
        });
      }

      this.db.articles[idx] = {
        ...current,
        ...payload,
        slug: payload.slug ?? (payload.judul ? generateSlug(payload.judul) : current.slug),
        gambarUtama: payload.gambarUtama !== undefined ? sanitizeUrl(payload.gambarUtama) : current.gambarUtama,
        gambarTambahan:
          payload.gambarTambahan !== undefined
            ? Array.from(
                new Set(
                  (Array.isArray(payload.gambarTambahan) ? payload.gambarTambahan : [])
                    .map((u) => sanitizeUrl(u))
                    .filter(Boolean)
                )
              ).slice(0, 10)
            : current.gambarTambahan || [],
        isiBerita: payload.isiBerita !== undefined ? sanitizeRichHtml(payload.isiBerita) : current.isiBerita,
        status: nextStatus,
        featured: nextFeatured,
        updatedAt: nowIso(),
      };
      this.logActivity('UBAH_ARTIKEL', 'Buletin', `Memperbarui artikel "${this.db.articles[idx].judul}".`);
      this.persist();
      return { success: true, data: this.db.articles[idx], message: 'Artikel berhasil diperbarui.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async publishArticle(id: string, nextStatus: ArticleStatus, catatanEditor?: string): Promise<ApiResponse<Article>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR']);
      const article = this.db.articles.find((a) => a.id === id);
      if (!article) return { success: false, error: 'Artikel tidak ditemukan.' };
      if (nextStatus === 'Published' && article.featured) {
        this.db.articles.forEach((a) => {
          if (a.id !== id && a.featured) a.featured = false;
        });
      }
      article.status = nextStatus;
      article.editorId = actor.id;
      if (catatanEditor !== undefined) article.catatanEditor = catatanEditor;
      article.updatedAt = nowIso();
      this.logActivity('PERSETUJUAN_ARTIKEL', 'Buletin', `Status artikel "${article.judul}" diubah menjadi ${nextStatus}.`);
      this.persist();
      return { success: true, data: article, message: `Status artikel diperbarui ke ${nextStatus}.` };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async deleteArticle(id: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR']);
      this.db.articles = this.db.articles.filter((a) => a.id !== id);
      this.logActivity('HAPUS_ARTIKEL', 'Buletin', `Menghapus artikel ID ${id}.`);
      this.persist();
      return { success: true, data: null, message: 'Artikel dihapus.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async addComment(articleId: string, isi: string, authorName?: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    const clean = isi.trim();
    if (!clean) return { success: false, error: 'Komentar tidak boleh kosong.' };
    const actor = this.activeSession?.user;
    this.db.comments.unshift({
      id: makeId('CMT'),
      articleId,
      authorName: actor?.nama || authorName?.trim() || 'Pengunjung Portal',
      authorRole: actor ? ROLE_LABELS[actor.role] : 'Publik',
      isi: clean,
      status: 'Approved',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
    this.persist();
    return { success: true, data: null, message: 'Komentar berhasil ditambahkan.' };
  }

  async getCategories(): Promise<ApiResponse<Category[]>> {
    await this.ensureInitialized();
    return { success: true, data: structuredClone(this.db.categories) };
  }

  async createCategory(payload: { nama: string; deskripsi: string }): Promise<ApiResponse<Category>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR']);
      const cat: Category = {
        id: makeId('CAT'),
        nama: payload.nama.trim(),
        slug: generateSlug(payload.nama),
        deskripsi: payload.deskripsi.trim(),
        status: 'Active',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.db.categories.push(cat);
      this.persist();
      return { success: true, data: cat, message: 'Kategori berhasil ditambahkan.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async deleteCategory(id: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN']);
      this.db.categories = this.db.categories.filter((c) => c.id !== id);
      this.persist();
      return { success: true, data: null };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async getTags(): Promise<ApiResponse<Tag[]>> {
    await this.ensureInitialized();
    return { success: true, data: structuredClone(this.db.tags) };
  }

  async getAnnouncements(publicOnly = false): Promise<ApiResponse<Announcement[]>> {
    await this.ensureInitialized();
    try {
      let list: Announcement[];
      if (publicOnly) {
        list = this.db.announcements.filter((a) => a.status === 'Published');
      } else {
        const actor = this.requireAuth();
        list = ANNOUNCEMENT_MANAGE_ROLES.includes(actor.role)
          ? this.db.announcements
          : this.db.announcements.filter((a) => a.status === 'Published');
      }
      const sorted = structuredClone(list).sort((a, b) =>
        (b.createdAt || b.tanggalMulai || '').localeCompare(a.createdAt || a.tanggalMulai || '')
      );
      return { success: true, data: sorted };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async createAnnouncement(
    payload: Omit<Announcement, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<ApiResponse<Announcement>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(ANNOUNCEMENT_MANAGE_ROLES);
      const judul = (payload.judul || '').trim();
      const isi = (payload.isi || '').trim();
      if (!judul) return { success: false, error: 'Judul pengumuman wajib diisi.' };
      if (!isi) return { success: false, error: 'Isi pengumuman wajib diisi.' };

      const validPrioritas: Announcement['prioritas'][] = ['Normal', 'Penting', 'Mendesak'];
      const validStatuses: Announcement['status'][] = ['Published', 'Draft', 'Archived'];
      const prioritas = validPrioritas.includes(payload.prioritas) ? payload.prioritas : 'Penting';
      const status = validStatuses.includes(payload.status) ? payload.status : 'Published';

      if (payload.tanggalMulai && payload.tanggalSelesai && payload.tanggalSelesai < payload.tanggalMulai) {
        return { success: false, error: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' };
      }

      const created: Announcement = {
        id: makeId('ANN'),
        judul,
        isi,
        prioritas,
        tanggalMulai: payload.tanggalMulai || nowIso().slice(0, 10),
        tanggalSelesai: payload.tanggalSelesai || payload.tanggalMulai || nowIso().slice(0, 10),
        lampiranUrl: sanitizeUrl(payload.lampiranUrl),
        lampiranNama: payload.lampiranUrl?.trim() ? payload.lampiranNama?.trim() || undefined : undefined,
        authorName: actor.nama || payload.authorName || 'Admin',
        status,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.db.announcements.unshift(created);
      this.logActivity('TAMBAH_PENGUMUMAN', 'Buletin', `Menerbitkan pengumuman "${created.judul}" (${created.status}).`);
      this.persist();
      return { success: true, data: structuredClone(created), message: 'Pengumuman berhasil disimpan.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateAnnouncement(id: string, payload: Partial<Announcement>): Promise<ApiResponse<Announcement>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(ANNOUNCEMENT_MANAGE_ROLES);
      const idx = this.db.announcements.findIndex((a) => a.id === id);
      if (idx === -1) return { success: false, error: 'Pengumuman tidak ditemukan.' };

      const current = this.db.announcements[idx];
      const nextJudul = payload.judul !== undefined ? payload.judul.trim() : current.judul;
      const nextIsi = payload.isi !== undefined ? payload.isi.trim() : current.isi;
      if (!nextJudul) return { success: false, error: 'Judul pengumuman wajib diisi.' };
      if (!nextIsi) return { success: false, error: 'Isi pengumuman wajib diisi.' };

      const validPrioritas: Announcement['prioritas'][] = ['Normal', 'Penting', 'Mendesak'];
      const validStatuses: Announcement['status'][] = ['Published', 'Draft', 'Archived'];
      const nextPrioritas =
        payload.prioritas && validPrioritas.includes(payload.prioritas) ? payload.prioritas : current.prioritas;
      const nextStatus =
        payload.status && validStatuses.includes(payload.status) ? payload.status : current.status;
      const nextMulai = payload.tanggalMulai !== undefined ? payload.tanggalMulai : current.tanggalMulai;
      const nextSelesai = payload.tanggalSelesai !== undefined ? payload.tanggalSelesai : current.tanggalSelesai;
      if (nextMulai && nextSelesai && nextSelesai < nextMulai) {
        return { success: false, error: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' };
      }

      const updated: Announcement = {
        ...current,
        judul: nextJudul,
        isi: nextIsi,
        prioritas: nextPrioritas,
        status: nextStatus,
        tanggalMulai: nextMulai,
        tanggalSelesai: nextSelesai,
        lampiranUrl:
          payload.lampiranUrl !== undefined ? sanitizeUrl(payload.lampiranUrl) : current.lampiranUrl,
        lampiranNama:
          payload.lampiranUrl !== undefined
            ? payload.lampiranUrl.trim()
              ? payload.lampiranNama?.trim() || current.lampiranNama
              : undefined
            : payload.lampiranNama !== undefined
            ? payload.lampiranNama
            : current.lampiranNama,
        updatedAt: nowIso(),
      };
      this.db.announcements[idx] = updated;
      this.logActivity('UBAH_PENGUMUMAN', 'Buletin', `Memperbarui pengumuman "${updated.judul}" (${updated.status}).`);
      this.persist();
      return { success: true, data: structuredClone(updated), message: 'Pengumuman berhasil diperbarui.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async deleteAnnouncement(id: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(ANNOUNCEMENT_MANAGE_ROLES);
      const target = this.db.announcements.find((a) => a.id === id);
      if (!target) return { success: false, error: 'Pengumuman tidak ditemukan.' };
      this.db.announcements = this.db.announcements.filter((a) => a.id !== id);
      this.logActivity('HAPUS_PENGUMUMAN', 'Buletin', `Menghapus pengumuman "${target.judul}".`);
      this.persist();
      return { success: true, data: null, message: 'Pengumuman berhasil dihapus.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async getGalleries(publicOnly = false): Promise<ApiResponse<Gallery[]>> {
    await this.ensureInitialized();
    const list = publicOnly
      ? this.db.galleries.filter((g) => g.status === 'Published')
      : this.db.galleries;
    return { success: true, data: structuredClone(list) };
  }

  async createGallery(payload: Omit<Gallery, 'id' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<Gallery>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN']);
      const judul = (payload.judul || '').trim();
      if (!judul) return { success: false, error: 'Judul media galeri wajib diisi.' };
      const created: Gallery = {
        ...payload,
        judul,
        deskripsi: (payload.deskripsi || '').trim(),
        id: makeId('GAL'),
        coverUrl: sanitizeUrl(payload.coverUrl),
        videoUrl: payload.videoUrl ? sanitizeUrl(payload.videoUrl) : undefined,
        pdfUrl: payload.pdfUrl ? sanitizeUrl(payload.pdfUrl) : undefined,
        pdfFileName: payload.pdfUrl ? payload.pdfFileName?.trim() || undefined : undefined,
        edisi: payload.edisi?.trim() || undefined,
        status: payload.status === 'Draft' ? 'Draft' : 'Published',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.db.galleries.unshift(created);
      this.logActivity('TAMBAH_GALERI', 'Buletin', `Menambahkan item galeri "${created.judul}" (${created.tipe}).`);
      this.persist();
      return { success: true, data: structuredClone(created), message: 'Item galeri berhasil disimpan.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateGallery(id: string, payload: Partial<Gallery>): Promise<ApiResponse<Gallery>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN']);
      const idx = this.db.galleries.findIndex((g) => g.id === id);
      if (idx === -1) return { success: false, error: 'Item galeri tidak ditemukan.' };
      const current = this.db.galleries[idx];
      const nextJudul = payload.judul !== undefined ? payload.judul.trim() : current.judul;
      if (!nextJudul) return { success: false, error: 'Judul media galeri wajib diisi.' };

      const nextVideoUrl =
        payload.videoUrl !== undefined ? (payload.videoUrl ? sanitizeUrl(payload.videoUrl) : undefined) : current.videoUrl;
      const nextPdfUrl =
        payload.pdfUrl !== undefined ? (payload.pdfUrl ? sanitizeUrl(payload.pdfUrl) : undefined) : current.pdfUrl;

      const updated: Gallery = {
        ...current,
        ...payload,
        judul: nextJudul,
        deskripsi: payload.deskripsi !== undefined ? payload.deskripsi.trim() : current.deskripsi,
        coverUrl: payload.coverUrl !== undefined ? sanitizeUrl(payload.coverUrl) : current.coverUrl,
        videoUrl: nextVideoUrl,
        pdfUrl: nextPdfUrl,
        pdfFileName:
          payload.pdfUrl !== undefined
            ? nextPdfUrl
              ? payload.pdfFileName?.trim() || current.pdfFileName
              : undefined
            : payload.pdfFileName !== undefined
            ? payload.pdfFileName
            : current.pdfFileName,
        edisi: payload.edisi !== undefined ? payload.edisi.trim() || undefined : current.edisi,
        status: payload.status === 'Draft' || payload.status === 'Published' ? payload.status : current.status,
        updatedAt: nowIso(),
      };
      this.db.galleries[idx] = updated;
      this.logActivity('UBAH_GALERI', 'Buletin', `Memperbarui item galeri "${updated.judul}" (${updated.tipe}).`);
      this.persist();
      return { success: true, data: structuredClone(updated), message: 'Item galeri berhasil diperbarui.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async deleteGallery(id: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN']);
      const target = this.db.galleries.find((g) => g.id === id);
      if (!target) return { success: false, error: 'Item galeri tidak ditemukan.' };
      this.db.galleries = this.db.galleries.filter((g) => g.id !== id);
      this.logActivity('HAPUS_GALERI', 'Buletin', `Menghapus item galeri "${target.judul}".`);
      this.persist();
      return { success: true, data: null, message: 'Item galeri berhasil dihapus.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async getCompanies(): Promise<ApiResponse<Company[]>> {
    await this.ensureInitialized();
    const list = structuredClone(this.db.companies).map((c) => this.sanitizeCompanyForViewer(c));
    return { success: true, data: list };
  }

  async createCompany(payload: Omit<Company, 'id' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<Company>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      const created: Company = {
        ...payload,
        id: makeId('CMP'),
        logoUrl: sanitizeUrl(payload.logoUrl),
        website: sanitizeUrl(payload.website),
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.db.companies.unshift(created);
      this.logActivity('TAMBAH_PERUSAHAAN', 'BKK', `Menambahkan perusahaan mitra "${created.namaPerusahaan}".`);
      this.persist();
      return { success: true, data: created, message: 'Perusahaan mitra berhasil ditambahkan.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateCompany(id: string, payload: Partial<Company>): Promise<ApiResponse<Company>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
      if (actor.role === 'PERUSAHAAN' && actor.companyId !== id) {
        return { success: false, error: 'Anda hanya dapat mengubah profil perusahaan Anda sendiri.' };
      }
      const idx = this.db.companies.findIndex((c) => c.id === id);
      if (idx === -1) return { success: false, error: 'Perusahaan tidak ditemukan.' };
      const updatedCompany: Company = {
        ...this.db.companies[idx],
        ...payload,
        updatedAt: nowIso(),
      };
      this.db.companies[idx] = updatedCompany;
      if (payload.namaPerusahaan) {
        this.db.alumni.forEach((a) => {
          if (a.companyIdSaatIni === id) {
            a.perusahaanSaatIni = updatedCompany.namaPerusahaan;
          }
        });
        this.db.tracerStudies.forEach((t) => {
          if (t.companyId === id) {
            t.namaPerusahaan = updatedCompany.namaPerusahaan;
          }
        });
      }
      this.persist();
      return { success: true, data: this.db.companies[idx], message: 'Data perusahaan diperbarui.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async deleteCompany(id: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      this.db.companies = this.db.companies.filter((c) => c.id !== id);
      this.logActivity('HAPUS_PERUSAHAAN', 'BKK', `Menghapus perusahaan ID ${id}.`);
      this.persist();
      return { success: true, data: null };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async getJobCategories(): Promise<ApiResponse<JobCategory[]>> {
    await this.ensureInitialized();
    return { success: true, data: structuredClone(this.db.jobCategories) };
  }

  private syncExpiredJobs(): boolean {
    let changed = false;
    const timestamp = nowIso();
    for (const job of this.db.jobVacancies) {
      if ((job.status === 'Active' || job.status === 'Expired') && isJobDeadlinePassed(job.batasAkhir)) {
        job.status = 'Closed';
        if (!job.catatanVerifikasi) {
          job.catatanVerifikasi = 'Ditutup otomatis setelah melewati batas waktu pendaftaran.';
        }
        job.updatedAt = timestamp;
        changed = true;
      }
    }
    return changed;
  }

  async getJobVacancies(publicOnly = false): Promise<ApiResponse<JobVacancy[]>> {
    await this.ensureInitialized();
    if (this.syncExpiredJobs()) {
      this.persist();
    }
    const list = publicOnly
      ? this.db.jobVacancies.filter(
          (j) => j.status === 'Active' || j.status === 'Closed' || j.status === 'Expired'
        )
      : this.db.jobVacancies;
    return {
      success: true,
      data: sortJobsByClosingDate(
        structuredClone(list).map((j) => this.sanitizeJobForViewer(j)),
        'soonest'
      ),
    };
  }

  async createJobVacancy(payload: Omit<JobVacancy, 'id' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<JobVacancy>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
      // Lowongan yang dikirim perusahaan harus diverifikasi Admin BKK sebelum diterbitkan
      let enforcedStatus =
        actor.role === 'PERUSAHAAN' && !this.db.schoolSettings.bkkAutoApproveCompanyJobs
          ? 'Pending'
          : payload.status;
      if (enforcedStatus === 'Active' && isJobDeadlinePassed(payload.batasAkhir)) {
        enforcedStatus = 'Closed';
      }

      const created: JobVacancy = {
        ...payload,
        id: makeId('JOB'),
        status: enforcedStatus,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.db.jobVacancies.unshift(created);
      this.logActivity(
        'TAMBAH_LOWONGAN',
        'BKK',
        `Lowongan "${created.posisi}" (${created.namaPerusahaan}) dibuat dengan status ${created.status}.`
      );
      if (created.status === 'Pending') {
        this.db.notifications.unshift({
          id: makeId('NTF'),
          targetRole: 'ADMIN_BKK',
          judul: 'Verifikasi Lowongan Baru',
          pesan: `${created.namaPerusahaan} mengajukan lowongan "${created.posisi}".`,
          dibaca: false,
          link: '/dashboard/jobs',
          createdAt: nowIso(),
          updatedAt: nowIso(),
        });
      }
      this.persist();
      return {
        success: true,
        data: created,
        message:
          created.status === 'Pending'
            ? 'Lowongan dikirim dan menunggu verifikasi Admin BKK sebelum tayang.'
            : created.status === 'Closed'
            ? 'Lowongan disimpan dengan status Closed karena batas akhir sudah terlewati.'
            : 'Lowongan kerja berhasil diterbitkan.',
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateJobVacancy(id: string, payload: Partial<JobVacancy>): Promise<ApiResponse<JobVacancy>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
      const idx = this.db.jobVacancies.findIndex((j) => j.id === id);
      if (idx === -1) return { success: false, error: 'Lowongan tidak ditemukan.' };
      const existing = this.db.jobVacancies[idx];
      if (actor.role === 'PERUSAHAAN' && existing.companyId !== actor.companyId) {
        return { success: false, error: 'Anda hanya dapat mengubah lowongan milik perusahaan Anda sendiri.' };
      }

      const nextBatasAkhir = payload.batasAkhir ?? existing.batasAkhir;
      let nextStatus =
        actor.role === 'PERUSAHAAN'
          ? payload.status === 'Closed'
            ? 'Closed'
            : existing.status
          : payload.status ?? existing.status;

      if ((nextStatus === 'Active' || nextStatus === 'Expired') && isJobDeadlinePassed(nextBatasAkhir)) {
        nextStatus = 'Closed';
      }

      const updated: JobVacancy = {
        ...existing,
        ...payload,
        companyId: actor.role === 'PERUSAHAAN' ? existing.companyId : payload.companyId ?? existing.companyId,
        linkPendaftaran:
          payload.linkPendaftaran !== undefined
            ? sanitizeUrl(payload.linkPendaftaran) || undefined
            : existing.linkPendaftaran,
        batasAkhir: nextBatasAkhir,
        status: nextStatus,
        updatedAt: nowIso(),
      };
      this.db.jobVacancies[idx] = updated;
      this.logActivity('EDIT_LOWONGAN', 'BKK', `Memperbarui lowongan "${updated.posisi}" (${updated.namaPerusahaan}).`);
      this.persist();
      return {
        success: true,
        data: updated,
        message:
          nextStatus === 'Closed' && payload.status === 'Active'
            ? 'Lowongan diperbarui, namun tetap berstatus Closed karena batas akhir sudah lewat.'
            : 'Lowongan kerja berhasil diperbarui.',
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async verifyJobVacancy(id: string, approve: boolean, catatan?: string): Promise<ApiResponse<JobVacancy>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      const job = this.db.jobVacancies.find((j) => j.id === id);
      if (!job) return { success: false, error: 'Lowongan tidak ditemukan.' };
      const deadlinePassed = isJobDeadlinePassed(job.batasAkhir);
      job.status = approve ? (deadlinePassed ? 'Closed' : 'Active') : 'Rejected';
      job.catatanVerifikasi =
        catatan ||
        (approve
          ? deadlinePassed
            ? 'Disetujui Admin BKK (otomatis ditutup karena melewati batas waktu)'
            : 'Disetujui Admin BKK'
          : 'Ditolak Admin BKK');
      job.updatedAt = nowIso();
      this.logActivity('VERIFIKASI_LOWONGAN', 'BKK', `Lowongan "${job.posisi}" -> ${job.status}.`);
      this.persist();
      return {
        success: true,
        data: job,
        message: approve
          ? deadlinePassed
            ? 'Lowongan disetujui dan langsung berstatus Closed karena melewati batas waktu.'
            : 'Lowongan berhasil diaktifkan.'
          : 'Lowongan berhasil ditolak.',
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async deleteJobVacancy(id: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
      const existing = this.db.jobVacancies.find((j) => j.id === id);
      if (!existing) return { success: false, error: 'Lowongan tidak ditemukan.' };
      if (actor.role === 'PERUSAHAAN' && existing.companyId !== actor.companyId) {
        return { success: false, error: 'Anda hanya dapat menghapus lowongan milik perusahaan Anda sendiri.' };
      }
      this.db.jobVacancies = this.db.jobVacancies.filter((j) => j.id !== id);
      this.logActivity('HAPUS_LOWONGAN', 'BKK', `Menghapus lowongan "${existing.posisi}" (${existing.namaPerusahaan}).`);
      this.persist();
      return { success: true, data: null, message: 'Lowongan kerja berhasil dihapus.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async getJobApplications(): Promise<ApiResponse<JobApplication[]>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth();
      let list = this.db.jobApplications;
      if (actor.role === 'ALUMNI') {
        list = actor.alumniId ? list.filter((a) => a.alumniId === actor.alumniId) : [];
      } else if (actor.role === 'PERUSAHAAN') {
        const companyJobs = new Set(
          this.db.jobVacancies.filter((j) => j.companyId === actor.companyId).map((j) => j.id)
        );
        list = list.filter((a) => companyJobs.has(a.jobId));
      } else if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'ADMIN_UTAMA' && actor.role !== 'ADMIN_BKK') {
        list = [];
      }
      return { success: true, data: structuredClone(list) };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async createJobApplication(payload: {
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
  }): Promise<ApiResponse<JobApplication>> {
    await this.ensureInitialized();
    if (this.syncExpiredJobs()) {
      this.persist();
    }
    try {
      const actor = this.requireAuth(['ALUMNI']);
      const alumni = this.db.alumni.find((a) => a.id === actor.alumniId);
      if (!alumni) return { success: false, error: 'Data profil alumni tidak ditemukan.' };
      if (alumni.verifikasiStatus !== 'Terverifikasi') {
        return { success: false, error: 'Akun alumni Anda harus terverifikasi Admin sebelum melamar.' };
      }
      const job = this.db.jobVacancies.find(
        (j) => j.id === payload.jobId && j.status === 'Active' && !isJobDeadlinePassed(j.batasAkhir)
      );
      if (!job) return { success: false, error: 'Lowongan tidak tersedia atau sudah ditutup.' };

      const duplicate = this.db.jobApplications.find(
        (app) => app.jobId === payload.jobId && app.alumniId === alumni.id
      );
      if (duplicate) {
        return { success: false, error: 'Anda sudah melamar pada lowongan ini sebelumnya.' };
      }

      const rawCvUrl = (payload.cvUrl || alumni.cvUrl || '').trim();
      const safeCvUrl = rawCvUrl
        ? rawCvUrl.startsWith('#') && !rawCvUrl.toLowerCase().includes('javascript:')
          ? rawCvUrl
          : sanitizeUrl(rawCvUrl)
        : '#cv-uploaded.pdf';

      const sourceCerts = Array.isArray(payload.attachedCertificates)
        ? payload.attachedCertificates
        : alumni.sertifikatList || [];
      const sanitizedCerts = sourceCerts.map((cert) => {
        const rawUrl = String(cert.fileUrl || '').trim();
        const safeUrl =
          rawUrl.startsWith('#') && !rawUrl.toLowerCase().includes('javascript:')
            ? rawUrl
            : sanitizeUrl(rawUrl);
        return {
          id: String(cert.id),
          nama: String(cert.nama).trim(),
          penerbit: String(cert.penerbit || '').trim(),
          tahun: Number(cert.tahun) || new Date().getFullYear(),
          fileUrl: safeUrl,
          fileName: cert.fileName ? String(cert.fileName).trim() : undefined,
        };
      });

      const app: JobApplication = {
        id: makeId('APP'),
        jobId: job.id,
        alumniId: alumni.id,
        alumniNama: alumni.namaLengkap,
        alumniNisn: alumni.nisn,
        alumniJurusan: alumni.jurusan,
        alumniTahunLulus: alumni.tahunLulus,
        posisiDilamar: job.posisi,
        namaPerusahaan: job.namaPerusahaan,
        cvUrl: safeCvUrl || '#cv-uploaded.pdf',
        cvFileName: (payload.cvFileName || alumni.cvFileName || 'CV_Alumni.pdf').trim(),
        suratLamaran: payload.suratLamaran.trim(),
        tanggalPendaftaran: nowIso().slice(0, 10),
        statusSeleksi: 'Diajukan',
        penyaluranTerverifikasi: false,
        alumniEmail: (payload.email || alumni.email || '').trim(),
        alumniWhatsapp: (payload.nomorWhatsapp || alumni.nomorWhatsapp || '').trim(),
        alumniAlamat: (payload.alamat || alumni.alamat || '').trim(),
        alumniKeahlian: Array.isArray(payload.keahlian) ? payload.keahlian : [...(alumni.keahlian || [])],
        attachedCertificates: sanitizedCerts,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.db.jobApplications.unshift(app);
      // PENTING: Mengirim lamaran TIDAK otomatis menyatakan alumni sudah bekerja!
      this.logActivity(
        'KIRIM_LAMARAN',
        'BKK',
        `Alumni ${alumni.namaLengkap} melamar posisi "${job.posisi}" di ${job.namaPerusahaan} (status seleksi: Diajukan).`
      );
      this.persist();
      return { success: true, data: app, message: 'Lamaran berhasil dikirim ke BKK & Perusahaan.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateApplicationStatus(
    id: string,
    statusSeleksi: JobApplication['statusSeleksi'],
    catatanAdmin?: string,
    verifikasiPenyaluran?: boolean,
    buktiPenyaluran?: string
  ): Promise<ApiResponse<JobApplication>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
      const app = this.db.jobApplications.find((a) => a.id === id);
      if (!app) return { success: false, error: 'Data lamaran tidak ditemukan.' };

      app.statusSeleksi = statusSeleksi;
      if (catatanAdmin !== undefined) app.catatanAdmin = catatanAdmin;
      if (buktiPenyaluran !== undefined) app.buktiPenyaluran = buktiPenyaluran;

      // Hanya jika Admin BKK/Admin Utama/Super Admin memverifikasi penyaluran dengan status Diterima -> sinkronkan ke tabel ALUMNI tunggal
      if (
        (actor.role === 'ADMIN_BKK' || actor.role === 'ADMIN_UTAMA' || actor.role === 'SUPER_ADMIN') &&
        statusSeleksi === 'Diterima' &&
        verifikasiPenyaluran
      ) {
        app.penyaluranTerverifikasi = true;
        const job = this.db.jobVacancies.find((j) => j.id === app.jobId);
        const alumni = this.db.alumni.find((al) => al.id === app.alumniId);
        if (alumni) {
          const oldStatus = alumni.statusPekerjaanSaatIni || 'Belum terlacak';
          alumni.statusPekerjaanSaatIni = 'Bekerja';
          alumni.perusahaanSaatIni = app.namaPerusahaan;
          alumni.companyIdSaatIni = job?.companyId;
          alumni.jabatanSaatIni = app.posisiDilamar;
          alumni.sedangMencariKerja = false;
          alumni.sumberVerifikasi = `Penyaluran BKK (${buktiPenyaluran || 'Terverifikasi Admin'})`;
          alumni.tanggalVerifikasiStatus = nowIso().slice(0, 10);
          alumni.statusRiwayat.unshift({
            tanggal: nowIso().slice(0, 10),
            statusLama: oldStatus,
            statusBaru: 'Bekerja',
            sumber: 'Verifikasi Penyaluran BKK',
            oleh: actor.nama,
            catatan: `Diterima di ${app.namaPerusahaan} sebagai ${app.posisiDilamar}.`,
          });
          alumni.updatedAt = nowIso();

          this.db.alumniEmployment.unshift({
            id: makeId('EMP'),
            alumniId: alumni.id,
            companyId: job?.companyId,
            namaPerusahaan: app.namaPerusahaan,
            jabatan: app.posisiDilamar,
            bidangPekerjaan: job?.kategoriNama || 'Industri Mitra',
            lokasiKerja: job?.lokasiKerja || '-',
            tahunMulai: new Date().getFullYear(),
            masihBekerja: true,
            sumberData: 'Penyaluran BKK',
            createdAt: nowIso(),
            updatedAt: nowIso(),
          });
          this.syncAlumniToTracer(alumni, actor.nama);
        }
      }

      app.updatedAt = nowIso();
      this.logActivity(
        'UPDATE_LAMARAN',
        'BKK',
        `Status lamaran ${app.alumniNama} (${app.posisiDilamar}) diperbarui ke ${statusSeleksi}.`
      );
      this.persist();
      return { success: true, data: app, message: 'Status lamaran berhasil diperbarui.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async deleteJobApplication(id: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      const target = this.db.jobApplications.find((a) => a.id === id);
      if (!target) return { success: false, error: 'Data lamaran tidak ditemukan.' };
      this.db.jobApplications = this.db.jobApplications.filter((a) => a.id !== id);
      this.logActivity(
        'HAPUS_LAMARAN',
        'BKK',
        `Menghapus lamaran ${target.alumniNama} (${target.posisiDilamar} - ${target.namaPerusahaan}).`
      );
      this.persist();
      return { success: true, data: null, message: 'Data lamaran berhasil dihapus.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async getCareerEvents(): Promise<ApiResponse<CareerEvent[]>> {
    await this.ensureInitialized();
    return { success: true, data: structuredClone(this.db.careerEvents) };
  }

  async createCareerEvent(
    payload: Omit<CareerEvent, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<ApiResponse<CareerEvent>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      const created: CareerEvent = {
        ...payload,
        id: makeId('EVT'),
        dokumentasiUrl: payload.dokumentasiUrl ? sanitizeUrl(payload.dokumentasiUrl) || undefined : undefined,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.db.careerEvents.unshift(created);
      this.logActivity('TAMBAH_JOB_FAIR', 'BKK', `Menambahkan agenda ${created.jenis}: "${created.judul}".`);
      this.persist();
      return { success: true, data: created, message: 'Agenda karir berhasil ditambahkan.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateCareerEvent(id: string, payload: Partial<CareerEvent>): Promise<ApiResponse<CareerEvent>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      const idx = this.db.careerEvents.findIndex((evt) => evt.id === id);
      if (idx === -1) return { success: false, error: 'Agenda karir tidak ditemukan.' };
      const existing = this.db.careerEvents[idx];
      const updated: CareerEvent = {
        ...existing,
        ...payload,
        dokumentasiUrl:
          payload.dokumentasiUrl !== undefined
            ? sanitizeUrl(payload.dokumentasiUrl) || undefined
            : existing.dokumentasiUrl,
        updatedAt: nowIso(),
      };
      this.db.careerEvents[idx] = updated;
      this.logActivity('EDIT_JOB_FAIR', 'BKK', `Memperbarui agenda ${updated.jenis}: "${updated.judul}".`);
      this.persist();
      return { success: true, data: updated, message: 'Agenda karir berhasil diperbarui.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async deleteCareerEvent(id: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      const target = this.db.careerEvents.find((evt) => evt.id === id);
      if (!target) return { success: false, error: 'Agenda karir tidak ditemukan.' };
      this.db.careerEvents = this.db.careerEvents.filter((evt) => evt.id !== id);
      this.db.eventRegistrations = this.db.eventRegistrations.filter((reg) => reg.eventId !== id);
      this.logActivity('HAPUS_JOB_FAIR', 'BKK', `Menghapus agenda ${target.jenis}: "${target.judul}".`);
      this.persist();
      return { success: true, data: null, message: 'Agenda karir berhasil dihapus.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async registerForEvent(eventId: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['ALUMNI', 'SISWA']);
      const alumni = this.db.alumni.find((a) => a.id === actor.alumniId);
      const exists = this.db.eventRegistrations.find(
        (r) => r.eventId === eventId && r.email === actor.email
      );
      if (exists) return { success: false, error: 'Anda sudah terdaftar pada kegiatan ini.' };

      this.db.eventRegistrations.push({
        id: makeId('EVR'),
        eventId,
        alumniId: alumni?.id || actor.id,
        namaPeserta: actor.nama,
        email: actor.email,
        nomorWhatsapp: alumni?.nomorWhatsapp || '-',
        statusHadir: 'Terdaftar',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      });
      this.persist();
      return { success: true, data: null, message: 'Pendaftaran kegiatan BKK berhasil.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async getRecruitmentSchedules(): Promise<ApiResponse<RecruitmentSchedule[]>> {
    await this.ensureInitialized();
    return { success: true, data: structuredClone(this.db.recruitmentSchedules) };
  }

  async createRecruitmentSchedule(
    payload: Omit<RecruitmentSchedule, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<ApiResponse<RecruitmentSchedule>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
      const targetCompanyId =
        actor.role === 'PERUSAHAAN' ? actor.companyId || payload.companyId : payload.companyId;
      const comp = this.db.companies.find((c) => c.id === targetCompanyId);
      const created: RecruitmentSchedule = {
        ...payload,
        companyId: targetCompanyId,
        namaPerusahaan: comp?.namaPerusahaan || payload.namaPerusahaan,
        id: makeId('REC'),
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.db.recruitmentSchedules.unshift(created);
      this.logActivity(
        'TAMBAH_JADWAL_REKRUTMEN',
        'BKK',
        `Menambahkan jadwal rekrutmen ${created.namaPerusahaan} (${created.posisi} - ${created.tahap}).`
      );
      this.persist();
      return { success: true, data: created, message: 'Jadwal rekrutmen berhasil ditambahkan.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateRecruitmentSchedule(
    id: string,
    payload: Partial<RecruitmentSchedule>
  ): Promise<ApiResponse<RecruitmentSchedule>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
      const idx = this.db.recruitmentSchedules.findIndex((s) => s.id === id);
      if (idx === -1) return { success: false, error: 'Jadwal rekrutmen tidak ditemukan.' };
      const existing = this.db.recruitmentSchedules[idx];
      if (actor.role === 'PERUSAHAAN' && existing.companyId !== actor.companyId) {
        return { success: false, error: 'Anda hanya dapat mengubah jadwal perusahaan Anda sendiri.' };
      }
      const nextCompanyId =
        actor.role === 'PERUSAHAAN' ? existing.companyId : payload.companyId ?? existing.companyId;
      const comp = this.db.companies.find((c) => c.id === nextCompanyId);
      const updated: RecruitmentSchedule = {
        ...existing,
        ...payload,
        companyId: nextCompanyId,
        namaPerusahaan: comp?.namaPerusahaan || payload.namaPerusahaan || existing.namaPerusahaan,
        updatedAt: nowIso(),
      };
      this.db.recruitmentSchedules[idx] = updated;
      this.logActivity(
        'EDIT_JADWAL_REKRUTMEN',
        'BKK',
        `Memperbarui jadwal rekrutmen ${updated.namaPerusahaan} (${updated.posisi}).`
      );
      this.persist();
      return { success: true, data: updated, message: 'Jadwal rekrutmen berhasil diperbarui.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async deleteRecruitmentSchedule(id: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
      const target = this.db.recruitmentSchedules.find((s) => s.id === id);
      if (!target) return { success: false, error: 'Jadwal rekrutmen tidak ditemukan.' };
      if (actor.role === 'PERUSAHAAN' && target.companyId !== actor.companyId) {
        return { success: false, error: 'Anda hanya dapat menghapus jadwal perusahaan Anda sendiri.' };
      }
      this.db.recruitmentSchedules = this.db.recruitmentSchedules.filter((s) => s.id !== id);
      this.logActivity(
        'HAPUS_JADWAL_REKRUTMEN',
        'BKK',
        `Menghapus jadwal rekrutmen ${target.namaPerusahaan} (${target.posisi}).`
      );
      this.persist();
      return { success: true, data: null, message: 'Jadwal rekrutmen berhasil dihapus.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async getAlumni(): Promise<ApiResponse<Alumni[]>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
      if (actor.role === 'ALUMNI') {
        const own = this.db.alumni.filter((a) => a.id === actor.alumniId);
        return { success: true, data: structuredClone(own) };
      }
      return { success: true, data: structuredClone(this.db.alumni) };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async registerAlumni(payload: AlumniRegistrationPayload): Promise<ApiResponse<Alumni>> {
    await this.ensureInitialized();
    const cleanEmail = payload.email.trim().toLowerCase();
    const cleanNisn = payload.nisn.trim();
    const cleanNis = payload.nis.trim();

    if (!payload.namaLengkap.trim() || !cleanNisn || !cleanNis || !cleanEmail || !payload.password) {
      return { success: false, error: 'Semua kolom wajib registrasi alumni harus diisi.' };
    }
    if (payload.password.length < 8) {
      return { success: false, error: 'Kata sandi minimal 8 karakter.' };
    }

    const dupAlumni = this.db.alumni.find(
      (a) => a.nisn === cleanNisn || a.nis === cleanNis || a.email.toLowerCase() === cleanEmail
    );
    const dupUser = this.db.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (dupAlumni || dupUser) {
      return {
        success: false,
        error: 'NISN, NIS, atau Email sudah terdaftar. Duplikasi akun alumni tidak diperbolehkan.',
      };
    }

    const alumniId = makeId('ALM');
    const userId = makeId('USR');
    const salt = createSalt();
    const passwordHash = await hashPassword(payload.password, salt);

    const newUser: User = {
      id: userId,
      nama: payload.namaLengkap.trim(),
      email: cleanEmail,
      passwordHash,
      salt,
      role: 'ALUMNI',
      status: 'Pending', // Wajib diverifikasi admin sebelum login
      alumniId,
      failedAttempts: 0,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };

    const newAlumni: Alumni = {
      id: alumniId,
      userId,
      namaLengkap: payload.namaLengkap.trim(),
      nisn: cleanNisn,
      nis: cleanNis,
      tahunLulus: Number(payload.tahunLulus),
      jurusan: payload.jurusan,
      jenisKelamin: payload.jenisKelamin,
      tempatLahir: payload.tempatLahir,
      tanggalLahir: payload.tanggalLahir,
      email: cleanEmail,
      nomorWhatsapp: payload.nomorWhatsapp.trim(),
      alamat: payload.alamat.trim(),
      keahlian: [],
      sertifikatList: [],
      verifikasiStatus: 'Menunggu',
      sedangMencariKerja: true,
      statusRiwayat: [
        {
          tanggal: nowIso().slice(0, 10),
          statusLama: 'Baru mendaftar',
          statusBaru: 'Menunggu verifikasi admin',
          sumber: 'Registrasi Portal Alumni',
          oleh: payload.namaLengkap.trim(),
        },
      ],
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };

    this.db.users.push(newUser);
    this.db.alumni.unshift(newAlumni);
    this.db.notifications.unshift({
      id: makeId('NTF'),
      targetRole: 'ADMIN_BKK',
      judul: 'Verifikasi Alumni Baru',
      pesan: `${newAlumni.namaLengkap} (NISN: ${newAlumni.nisn}) mendaftar dan menunggu verifikasi.`,
      dibaca: false,
      link: '/dashboard/alumni',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
    this.logActivity('REGISTRASI_ALUMNI', 'Alumni', `Alumni baru ${newAlumni.namaLengkap} (${newAlumni.nisn}) terdaftar.`);
    this.persist();
    return {
      success: true,
      data: newAlumni,
      message: 'Pendaftaran berhasil! Akun Anda sedang menunggu verifikasi Admin BKK sebelum dapat login.',
    };
  }

  private syncStudyToEducation(
    alumni: Alumni,
    institusi?: string,
    programStudi?: string,
    jenjang?: string
  ): boolean {
    const cleanInst = (institusi || '').trim();
    if (!cleanInst) return false;
    const cleanProdi = (programStudi || '').trim();
    const normInst = cleanInst.toLowerCase();

    const existing = this.db.alumniEducation.find(
      (ed) =>
        ed.alumniId === alumni.id &&
        ed.institusi.trim().toLowerCase() === normInst
    );

    if (existing) {
      let changed = false;
      if (cleanProdi && cleanProdi !== 'Mahasiswa' && existing.programStudi !== cleanProdi) {
        existing.programStudi = cleanProdi;
        changed = true;
      }
      if (!existing.masihAktif) {
        existing.masihAktif = true;
        changed = true;
      }
      if (changed) {
        existing.updatedAt = nowIso();
      }
      return changed;
    }

    this.db.alumniEducation.unshift({
      id: makeId('EDU'),
      alumniId: alumni.id,
      jenjang: (jenjang || 'S1 / D4').trim(),
      institusi: cleanInst,
      programStudi: cleanProdi && cleanProdi !== 'Mahasiswa' ? cleanProdi : '-',
      tahunMasuk: alumni.tahunLulus || new Date().getFullYear(),
      masihAktif: true,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
    return true;
  }

  private reconcileAlumniAndTracer(): boolean {
    let changed = false;

    if (!Array.isArray(this.db.alumni)) this.db.alumni = [];
    if (!Array.isArray(this.db.tracerStudies)) this.db.tracerStudies = [];
    if (!Array.isArray(this.db.alumniEducation)) this.db.alumniEducation = [];

    // 1. Normalisasi label status pada alumni dan tracerStudies
    this.db.alumni.forEach((a) => {
      if (a.statusPekerjaanSaatIni) {
        const norm = normalizeAlumniWorkStatus(a.statusPekerjaanSaatIni);
        if (norm && norm !== a.statusPekerjaanSaatIni) {
          a.statusPekerjaanSaatIni = norm;
          changed = true;
        }
      }
    });

    this.db.tracerStudies.forEach((t) => {
      const norm = normalizeAlumniWorkStatus(t.statusSetelahLulus);
      if (norm && norm !== t.statusSetelahLulus) {
        t.statusSetelahLulus = norm;
        changed = true;
      }
    });

    // 2. Bangun indeks tracer terbaru & pendidikan lanjutan aktif per alumni
    const latestTracerByAlumni = new Map<string, TracerStudy>();
    this.db.tracerStudies.forEach((t) => {
      const prev = latestTracerByAlumni.get(t.alumniId);
      const tTime = t.updatedAt || t.submittedAt || '';
      const pTime = prev ? prev.updatedAt || prev.submittedAt || '' : '';
      if (!prev || tTime > pTime) {
        latestTracerByAlumni.set(t.alumniId, t);
      }
    });

    const activeHigherEdByAlumni = new Map<string, AlumniEducation>();
    this.db.alumniEducation.forEach((ed) => {
      const jenjangLower = (ed.jenjang || '').trim().toLowerCase();
      const isHigherEd =
        Boolean(ed.masihAktif) &&
        !jenjangLower.startsWith('smk') &&
        !jenjangLower.startsWith('sma') &&
        !jenjangLower.startsWith('ma');
      if (isHigherEd && !activeHigherEdByAlumni.has(ed.alumniId)) {
        activeHigherEdByAlumni.set(ed.alumniId, ed);
      }
    });

    const activePeriod =
      this.db.schoolSettings.tracerActivePeriod || String(new Date().getFullYear());

    // 3. Sinkronkan dua arah antara tabel alumni, tracerStudies, dan alumniEducation
    this.db.alumni.forEach((alumni) => {
      const latestTracer = latestTracerByAlumni.get(alumni.id);
      const activeHigherEd = activeHigherEdByAlumni.get(alumni.id);

      if (latestTracer) {
        const alumniNormStatus = normalizeAlumniWorkStatus(alumni.statusPekerjaanSaatIni);
        const tracerTime = latestTracer.updatedAt || latestTracer.submittedAt || '';
        const alumniTime = alumni.updatedAt || alumni.createdAt || '';

        if (!alumniNormStatus) {
          this.applyTracerToAlumni(alumni, latestTracer, 'Sinkronisasi Sistem', 'SYNC', {
            silentHistory: true,
          });
          changed = true;
        } else if (
          tracerTime > alumniTime &&
          (alumniNormStatus !== latestTracer.statusSetelahLulus ||
            (latestTracer.statusSetelahLulus === 'Melanjutkan pendidikan' &&
              (!alumni.perusahaanSaatIni || alumni.jabatanSaatIni === 'Mahasiswa') &&
              Boolean(latestTracer.namaPerguruanTinggi)))
        ) {
          this.applyTracerToAlumni(alumni, latestTracer, 'Sinkronisasi Sistem', 'SYNC', {
            silentHistory: true,
          });
          changed = true;
        } else if (alumniNormStatus !== latestTracer.statusSetelahLulus) {
          this.syncAlumniToTracer(alumni, 'Sinkronisasi Sistem', { silentHistory: true });
          changed = true;
        } else if (
          alumniNormStatus === 'Melanjutkan pendidikan' &&
          !this.db.tracerStudies.some((t) => t.alumniId === alumni.id && t.periode === activePeriod)
        ) {
          // Pertahankan tracer yang sudah ada di periode sebelumnya tanpa duplikasi jika sama
        }
      } else {
        if (!alumni.statusPekerjaanSaatIni && activeHigherEd) {
          alumni.statusPekerjaanSaatIni = 'Melanjutkan pendidikan';
          alumni.perusahaanSaatIni = activeHigherEd.institusi;
          alumni.companyIdSaatIni = undefined;
          alumni.jabatanSaatIni = activeHigherEd.programStudi || activeHigherEd.jenjang;
          alumni.sedangMencariKerja = false;
          alumni.sumberVerifikasi = 'Riwayat Pendidikan Lanjutan';
          alumni.tanggalVerifikasiStatus = nowIso().slice(0, 10);
          changed = true;
        }
        if (alumni.statusPekerjaanSaatIni) {
          this.syncAlumniToTracer(alumni, 'Sinkronisasi Sistem', { silentHistory: true });
          changed = true;
        }
      }

      if (alumni.statusPekerjaanSaatIni === 'Melanjutkan pendidikan' && alumni.perusahaanSaatIni) {
        if (
          this.syncStudyToEducation(
            alumni,
            alumni.perusahaanSaatIni,
            alumni.jabatanSaatIni
          )
        ) {
          changed = true;
        }
      }
    });

    return changed;
  }

  private syncAlumniToTracer(
    alumni: Alumni,
    actorName: string,
    extra?: {
      kesesuaianJurusan?: TracerStudy['kesesuaianJurusan'];
      removeIfUntracked?: boolean;
      silentHistory?: boolean;
    }
  ): void {
    // Sinkronkan identitas alumni ke seluruh baris tracer milik alumni ini
    this.db.tracerStudies.forEach((t) => {
      if (t.alumniId === alumni.id) {
        t.alumniNama = alumni.namaLengkap;
        t.tahunLulus = alumni.tahunLulus;
        t.kompetensiKeahlian = alumni.jurusan;
      }
    });

    const activePeriod =
      this.db.schoolSettings.tracerActivePeriod || String(new Date().getFullYear());
    const existingIdx = this.db.tracerStudies.findIndex(
      (t) => t.alumniId === alumni.id && t.periode === activePeriod
    );

    const status = normalizeAlumniWorkStatus(alumni.statusPekerjaanSaatIni);
    if (!status) {
      if (extra?.removeIfUntracked && existingIdx !== -1) {
        this.db.tracerStudies.splice(existingIdx, 1);
      }
      return;
    }

    const existing = existingIdx !== -1 ? this.db.tracerStudies[existingIdx] : undefined;
    const namaPerusahaan = status === 'Bekerja' ? alumni.perusahaanSaatIni : undefined;
    const companyId = status === 'Bekerja' ? alumni.companyIdSaatIni : undefined;
    const jabatan = status === 'Bekerja' ? alumni.jabatanSaatIni : undefined;
    const namaPerguruanTinggi =
      status === 'Melanjutkan pendidikan'
        ? alumni.perusahaanSaatIni || existing?.namaPerguruanTinggi
        : undefined;
    const programStudi =
      status === 'Melanjutkan pendidikan'
        ? alumni.jabatanSaatIni && alumni.jabatanSaatIni !== 'Mahasiswa'
          ? alumni.jabatanSaatIni
          : existing?.programStudi || alumni.jabatanSaatIni
        : undefined;
    const jenisUsaha =
      status === 'Berwirausaha' ? alumni.perusahaanSaatIni || existing?.jenisUsaha : undefined;

    if (status === 'Melanjutkan pendidikan' && namaPerguruanTinggi) {
      this.syncStudyToEducation(alumni, namaPerguruanTinggi, programStudi);
    }

    if (existing) {
      this.db.tracerStudies[existingIdx] = {
        ...existing,
        alumniNama: alumni.namaLengkap,
        tahunLulus: alumni.tahunLulus,
        kompetensiKeahlian: alumni.jurusan,
        statusPengisian: alumni.verifikasiStatus === 'Terverifikasi' ? 'Terverifikasi' : 'Diperbarui',
        statusSetelahLulus: status,
        namaPerusahaan,
        companyId,
        jabatan,
        namaPerguruanTinggi,
        programStudi,
        jenisUsaha,
        kesesuaianJurusan:
          status === 'Bekerja' || status === 'Berwirausaha'
            ? normalizeKesesuaianJurusan(extra?.kesesuaianJurusan) ??
              normalizeKesesuaianJurusan(existing.kesesuaianJurusan) ??
              'Sesuai'
            : undefined,
        editHistory: extra?.silentHistory
          ? existing.editHistory
          : [
              {
                editedAt: nowIso(),
                editedBy: actorName,
                ringkasan: `Disinkronkan dari Data Alumni Terpadu: ${status}`,
              },
              ...existing.editHistory,
            ],
        updatedAt: nowIso(),
      };
    } else {
      this.db.tracerStudies.unshift({
        id: makeId('TRC'),
        alumniId: alumni.id,
        alumniNama: alumni.namaLengkap,
        tahunLulus: alumni.tahunLulus,
        kompetensiKeahlian: alumni.jurusan,
        periode: activePeriod,
        statusPengisian: alumni.verifikasiStatus === 'Terverifikasi' ? 'Terverifikasi' : 'Terkirim',
        statusSetelahLulus: status,
        namaPerusahaan,
        companyId,
        jabatan,
        namaPerguruanTinggi,
        programStudi,
        jenisUsaha,
        kesesuaianJurusan:
          status === 'Bekerja' || status === 'Berwirausaha'
            ? normalizeKesesuaianJurusan(extra?.kesesuaianJurusan) ?? 'Sesuai'
            : undefined,
        submittedAt: nowIso(),
        editHistory: [],
        createdAt: nowIso(),
        updatedAt: nowIso(),
      });
    }
  }

  async createAlumni(payload: AdminAlumniUpsertPayload): Promise<ApiResponse<Alumni>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      const nama = payload.namaLengkap.trim();
      const nisn = payload.nisn.trim();
      const nis = (payload.nis || '').trim() || nisn;
      if (!nama || !nisn || !payload.jurusan.trim() || !payload.tahunLulus) {
        return { success: false, error: 'Nama Lengkap, NISN, Tahun Lulus, dan Jurusan wajib diisi.' };
      }

      const rawEmail = (payload.email || '').trim().toLowerCase();
      const email =
        rawEmail || `${nisn.replace(/[^a-zA-Z0-9]/g, '') || 'alumni'}@alumni.sekolah.local`;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { success: false, error: 'Format email tidak valid.' };
      }

      const dupAlumni = this.db.alumni.find(
        (a) =>
          a.nisn.trim() === nisn ||
          (nis !== '-' && a.nis.trim() === nis) ||
          a.email.trim().toLowerCase() === email
      );
      const dupUser = this.db.users.find((u) => u.email.trim().toLowerCase() === email);
      if (dupAlumni || dupUser) {
        return { success: false, error: 'NISN, NIS, atau Email sudah terdaftar.' };
      }

      const alumniId = makeId('ALM');
      const userId = makeId('USR');
      const salt = createSalt();
      const rawPassword = (payload.password || 'Alumni123!').trim();
      const passwordHash = await hashPassword(rawPassword.length >= 8 ? rawPassword : 'Alumni123!', salt);

      const newUser: User = {
        id: userId,
        nama,
        email,
        passwordHash,
        salt,
        role: 'ALUMNI',
        status:
          payload.verifikasiStatus === 'Terverifikasi'
            ? 'Active'
            : payload.verifikasiStatus === 'Ditolak'
            ? 'Suspended'
            : 'Pending',
        alumniId,
        failedAttempts: 0,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };

      const statusKerja = normalizeAlumniWorkStatus(payload.statusPekerjaanSaatIni);
      const isWorking = statusKerja === 'Bekerja';
      const rawCompNorm = isWorking ? normalizeCompanyKey(payload.perusahaanSaatIni) : '';
      const matchedCompany = isWorking
        ? payload.companyIdSaatIni
          ? this.db.companies.find((c) => c.id === payload.companyIdSaatIni)
          : rawCompNorm
          ? this.db.companies.find((c) => normalizeCompanyKey(c.namaPerusahaan) === rawCompNorm)
          : undefined
        : undefined;

      const perusahaan = matchedCompany?.namaPerusahaan || payload.perusahaanSaatIni?.trim() || undefined;
      const seeking = statusKerja
        ? statusKerja === 'Mencari pekerjaan' || statusKerja === 'Belum bekerja'
        : true;

      const created: Alumni = {
        id: alumniId,
        userId,
        namaLengkap: nama,
        nisn,
        nis,
        tahunLulus: Number(payload.tahunLulus),
        jurusan: payload.jurusan.trim(),
        jenisKelamin: payload.jenisKelamin,
        tempatLahir: payload.tempatLahir?.trim() || undefined,
        tanggalLahir: payload.tanggalLahir?.trim() || undefined,
        email,
        nomorWhatsapp: payload.nomorWhatsapp?.trim() || '-',
        alamat: payload.alamat?.trim() || '-',
        keahlian: [],
        sertifikatList: [],
        verifikasiStatus: payload.verifikasiStatus,
        statusPekerjaanSaatIni: statusKerja,
        companyIdSaatIni: matchedCompany?.id,
        perusahaanSaatIni: perusahaan,
        jabatanSaatIni: payload.jabatanSaatIni?.trim() || undefined,
        sedangMencariKerja: seeking,
        sumberVerifikasi: statusKerja ? `Input ${ROLE_LABELS[actor.role]}` : undefined,
        tanggalVerifikasiStatus: statusKerja ? nowIso().slice(0, 10) : undefined,
        statusRiwayat: [
          {
            tanggal: nowIso().slice(0, 10),
            statusLama: 'Baru ditambahkan',
            statusBaru: statusKerja || `Verifikasi: ${payload.verifikasiStatus}`,
            sumber: 'Data Alumni Terpadu',
            oleh: actor.nama,
            catatan: perusahaan ? `Instansi: ${perusahaan}` : undefined,
          },
        ],
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };

      this.db.users.push(newUser);
      this.db.alumni.unshift(created);
      this.syncAlumniToTracer(created, actor.nama, {
        kesesuaianJurusan: normalizeKesesuaianJurusan(payload.kesesuaianJurusan),
      });

      this.logActivity('TAMBAH_ALUMNI', 'Alumni', `Menambahkan alumni ${created.namaLengkap} (${created.nisn}).`);
      this.persist();
      return {
        success: true,
        data: created,
        message: statusKerja
          ? 'Data alumni berhasil ditambahkan & tersinkronisasi dengan Tracer Study.'
          : 'Data alumni berhasil ditambahkan.',
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateAlumni(id: string, payload: AdminAlumniUpsertPayload): Promise<ApiResponse<Alumni>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      const idx = this.db.alumni.findIndex((a) => a.id === id);
      if (idx === -1) return { success: false, error: 'Data alumni tidak ditemukan.' };
      const current = this.db.alumni[idx];

      const nama = payload.namaLengkap.trim();
      const nisn = payload.nisn.trim();
      const nis = (payload.nis || '').trim() || nisn;
      const email = (payload.email || current.email).trim().toLowerCase();

      if (!nama || !nisn || !payload.jurusan.trim() || !payload.tahunLulus) {
        return { success: false, error: 'Nama Lengkap, NISN, Tahun Lulus, dan Jurusan wajib diisi.' };
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { success: false, error: 'Format email tidak valid.' };
      }

      const dupAlumni = this.db.alumni.find(
        (a) =>
          a.id !== id &&
          (a.nisn.trim() === nisn ||
            (nis !== '-' && a.nis.trim() === nis) ||
            a.email.trim().toLowerCase() === email)
      );
      const dupUser = this.db.users.find(
        (u) => u.id !== current.userId && u.email.trim().toLowerCase() === email
      );
      if (dupAlumni || dupUser) {
        return { success: false, error: 'NISN, NIS, atau Email sudah digunakan oleh akun lain.' };
      }

      const oldStatus = current.statusPekerjaanSaatIni || 'Belum terlacak';
      const newStatus = normalizeAlumniWorkStatus(payload.statusPekerjaanSaatIni);
      const isWorking = newStatus === 'Bekerja';
      const rawCompNorm = isWorking ? normalizeCompanyKey(payload.perusahaanSaatIni) : '';
      const matchedCompany = isWorking
        ? payload.companyIdSaatIni
          ? this.db.companies.find((c) => c.id === payload.companyIdSaatIni)
          : rawCompNorm
          ? this.db.companies.find((c) => normalizeCompanyKey(c.namaPerusahaan) === rawCompNorm)
          : undefined
        : undefined;

      const perusahaan = matchedCompany?.namaPerusahaan || payload.perusahaanSaatIni?.trim() || undefined;
      const seeking = newStatus
        ? newStatus === 'Mencari pekerjaan' || newStatus === 'Belum bekerja'
        : current.sedangMencariKerja;

      const updated: Alumni = {
        ...current,
        namaLengkap: nama,
        nisn,
        nis,
        tahunLulus: Number(payload.tahunLulus),
        jurusan: payload.jurusan.trim(),
        jenisKelamin: payload.jenisKelamin,
        tempatLahir: payload.tempatLahir?.trim() || undefined,
        tanggalLahir: payload.tanggalLahir?.trim() || undefined,
        email,
        nomorWhatsapp: payload.nomorWhatsapp?.trim() || '-',
        alamat: payload.alamat?.trim() || '-',
        verifikasiStatus: payload.verifikasiStatus,
        statusPekerjaanSaatIni: newStatus,
        companyIdSaatIni: isWorking ? matchedCompany?.id : undefined,
        perusahaanSaatIni: newStatus ? perusahaan : undefined,
        jabatanSaatIni: newStatus ? payload.jabatanSaatIni?.trim() || undefined : undefined,
        sedangMencariKerja: seeking,
        sumberVerifikasi: newStatus
          ? `Edit ${ROLE_LABELS[actor.role]}`
          : undefined,
        tanggalVerifikasiStatus: newStatus ? nowIso().slice(0, 10) : undefined,
        statusRiwayat:
          oldStatus !== (newStatus || 'Belum terlacak')
            ? [
                {
                  tanggal: nowIso().slice(0, 10),
                  statusLama: oldStatus,
                  statusBaru: newStatus || 'Belum terlacak',
                  sumber: 'Edit Data Alumni Terpadu',
                  oleh: actor.nama,
                  catatan: perusahaan,
                },
                ...current.statusRiwayat,
              ]
            : current.statusRiwayat,
        updatedAt: nowIso(),
      };

      this.db.alumni[idx] = updated;

      if (current.userId) {
        const user = this.db.users.find((u) => u.id === current.userId);
        if (user) {
          user.nama = nama;
          user.email = email;
          user.status =
            payload.verifikasiStatus === 'Terverifikasi'
              ? 'Active'
              : payload.verifikasiStatus === 'Ditolak'
              ? 'Suspended'
              : 'Pending';
          user.updatedAt = nowIso();
        }
      }

      this.syncAlumniToTracer(updated, actor.nama, {
        kesesuaianJurusan: normalizeKesesuaianJurusan(payload.kesesuaianJurusan),
        removeIfUntracked: true,
      });

      this.logActivity('EDIT_ALUMNI', 'Alumni', `Memperbarui data alumni ${updated.namaLengkap} (${updated.nisn}).`);
      this.persist();
      return {
        success: true,
        data: updated,
        message: 'Data alumni berhasil diperbarui & disinkronkan dengan Tracer Study.',
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async deleteAlumni(id: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      const target = this.db.alumni.find((a) => a.id === id);
      if (!target) return { success: false, error: 'Data alumni tidak ditemukan.' };

      this.db.alumni = this.db.alumni.filter((a) => a.id !== id);
      this.db.tracerStudies = this.db.tracerStudies.filter((t) => t.alumniId !== id);
      this.db.alumniEducation = this.db.alumniEducation.filter((e) => e.alumniId !== id);
      this.db.alumniEmployment = this.db.alumniEmployment.filter((e) => e.alumniId !== id);
      this.db.jobApplications = this.db.jobApplications.filter((a) => a.alumniId !== id);
      this.db.eventRegistrations = this.db.eventRegistrations.filter((r) => r.alumniId !== id);

      if (target.userId) {
        this.db.users = this.db.users.filter((u) => !(u.id === target.userId && u.role === 'ALUMNI'));
        this.db.userRoles = this.db.userRoles.filter((ur) => ur.userId !== target.userId);
      }

      this.logActivity('HAPUS_ALUMNI', 'Alumni', `Menghapus data alumni ${target.namaLengkap} (${target.nisn}) beserta tracer study terkait.`);
      this.persist();
      return { success: true, data: null, message: `Data alumni ${target.namaLengkap} berhasil dihapus.` };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async deleteAllAlumni(): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      const count = this.db.alumni.length;
      const alumniUserIds = new Set(
        this.db.users.filter((u) => u.role === 'ALUMNI').map((u) => u.id)
      );

      this.db.alumni = [];
      this.db.tracerStudies = [];
      this.db.alumniEducation = [];
      this.db.alumniEmployment = [];
      this.db.jobApplications = [];
      this.db.eventRegistrations = [];
      this.db.users = this.db.users.filter((u) => u.role !== 'ALUMNI');
      this.db.userRoles = this.db.userRoles.filter((ur) => !alumniUserIds.has(ur.userId));

      this.logActivity(
        'HAPUS_SEMUA_ALUMNI',
        'Alumni',
        `Menghapus seluruh data alumni (${count} data) beserta data Tracer Study terkait.`
      );
      this.persist();
      return {
        success: true,
        data: null,
        message: `Seluruh data alumni (${count} data) & Tracer Study terkait berhasil dihapus.`,
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async bulkImportAlumni(
    rows: BulkAlumniImportRow[],
    options?: BulkAlumniImportOptions
  ): Promise<ApiResponse<BulkAlumniImportResult>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      if (!Array.isArray(rows) || rows.length === 0) {
        return { success: false, error: 'Tidak ada baris data alumni yang valid untuk diimpor.' };
      }

      const autoVerify = options?.autoVerify !== false;
      const defaultPassword = (options?.defaultPassword || 'Alumni123!').trim();
      if (defaultPassword.length < 8) {
        return { success: false, error: 'Kata sandi default minimal 8 karakter.' };
      }

      const usedNisn = new Set(this.db.alumni.map((a) => a.nisn.trim()).filter(Boolean));
      const usedNis = new Set(
        this.db.alumni.map((a) => a.nis.trim()).filter((v) => v && v !== '-')
      );
      const usedEmails = new Set([
        ...this.db.alumni.map((a) => a.email.trim().toLowerCase()).filter(Boolean),
        ...this.db.users.map((u) => u.email.trim().toLowerCase()).filter(Boolean),
      ]);

      let insertedCount = 0;
      let skippedCount = 0;
      const errors: BulkAlumniImportResult['errors'] = [];
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      for (let i = 0; i < rows.length; i += 1) {
        const item = rows[i];
        const rowNumber = i + 1;
        const nama = (item.namaLengkap || '').trim();
        const nisn = (item.nisn || '').trim();
        const nis = (item.nis || '').trim() || nisn;
        const rawEmail = (item.email || '').trim().toLowerCase();
        const email =
          rawEmail ||
          `${nisn.replace(/[^a-zA-Z0-9]/g, '') || `alumni${rowNumber}`}@alumni.sekolah.local`;
        const jurusan = (item.jurusan || '').trim();
        const tahunLulus = Number(item.tahunLulus);

        if (!nama || !nisn || !jurusan || !tahunLulus || !emailRegex.test(email)) {
          skippedCount += 1;
          errors.push({
            rowNumber,
            label: nama || nisn || `Baris ${rowNumber}`,
            reason: 'Nama, NISN, Tahun Lulus, Jurusan, atau Email tidak valid.',
          });
          continue;
        }

        if (usedNisn.has(nisn) || (nis !== '-' && usedNis.has(nis)) || usedEmails.has(email)) {
          skippedCount += 1;
          errors.push({
            rowNumber,
            label: nama,
            reason: 'NISN, NIS, atau Email sudah terdaftar.',
          });
          continue;
        }

        const alumniId = makeId('ALM');
        const userId = makeId('USR');
        const salt = createSalt();
        const passwordHash = await hashPassword(defaultPassword, salt);
        const verStatus = item.verifikasiStatus || (autoVerify ? 'Terverifikasi' : 'Menunggu');

        const newUser: User = {
          id: userId,
          nama,
          email,
          passwordHash,
          salt,
          role: 'ALUMNI',
          status: verStatus === 'Terverifikasi' ? 'Active' : verStatus === 'Ditolak' ? 'Suspended' : 'Pending',
          alumniId,
          failedAttempts: 0,
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };

        const statusKerja = normalizeAlumniWorkStatus(item.statusPekerjaanSaatIni);
        const isWorking = statusKerja === 'Bekerja';
        const rawPerusahaan = item.perusahaanSaatIni?.trim() || undefined;
        const rawCompNorm = isWorking ? normalizeCompanyKey(rawPerusahaan) : '';
        const matchedCompany =
          isWorking && rawCompNorm
            ? this.db.companies.find((c) => normalizeCompanyKey(c.namaPerusahaan) === rawCompNorm)
            : undefined;
        const perusahaan = matchedCompany?.namaPerusahaan || rawPerusahaan;
        const seeking = statusKerja
          ? statusKerja === 'Mencari pekerjaan' || statusKerja === 'Belum bekerja'
          : true;

        const newAlumni: Alumni = {
          id: alumniId,
          userId,
          namaLengkap: nama,
          nisn,
          nis,
          tahunLulus,
          jurusan,
          jenisKelamin: item.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
          tempatLahir: item.tempatLahir?.trim() || undefined,
          tanggalLahir: item.tanggalLahir?.trim() || undefined,
          email,
          nomorWhatsapp: item.nomorWhatsapp?.trim() || '-',
          alamat: item.alamat?.trim() || '-',
          keahlian: [],
          sertifikatList: [],
          verifikasiStatus: verStatus,
          statusPekerjaanSaatIni: statusKerja,
          perusahaanSaatIni: perusahaan,
          companyIdSaatIni: matchedCompany?.id,
          jabatanSaatIni: item.jabatanSaatIni?.trim() || undefined,
          sedangMencariKerja: seeking,
          sumberVerifikasi: statusKerja ? `Impor Massal (${actor.nama})` : undefined,
          tanggalVerifikasiStatus: statusKerja ? nowIso().slice(0, 10) : undefined,
          statusRiwayat: [
            {
              tanggal: nowIso().slice(0, 10),
              statusLama: 'Baru diimpor',
              statusBaru: statusKerja || `Verifikasi: ${verStatus}`,
              sumber: 'Upload Data Massal CSV',
              oleh: actor.nama,
              catatan: perusahaan ? `Instansi: ${perusahaan}` : undefined,
            },
          ],
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };

        this.db.users.push(newUser);
        this.db.alumni.unshift(newAlumni);
        this.syncAlumniToTracer(newAlumni, actor.nama);
        usedNisn.add(nisn);
        usedNis.add(nis);
        usedEmails.add(email);
        insertedCount += 1;
      }

      this.logActivity(
        'IMPORT_MASSAL_ALUMNI',
        'Alumni',
        `Impor massal alumni: ${insertedCount} berhasil ditambahkan, ${skippedCount} dilewati.`
      );
      this.persist();

      return {
        success: true,
        data: { insertedCount, skippedCount, errors },
        message:
          skippedCount > 0
            ? `${insertedCount} alumni berhasil diimpor, ${skippedCount} baris dilewati.`
            : `Berhasil mengimpor ${insertedCount} data alumni.`,
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async verifyAlumni(id: string, status: Alumni['verifikasiStatus'], catatan?: string): Promise<ApiResponse<Alumni>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      const alumni = this.db.alumni.find((a) => a.id === id);
      if (!alumni) return { success: false, error: 'Data alumni tidak ditemukan.' };
      alumni.verifikasiStatus = status;
      alumni.catatanVerifikasi = catatan;
      alumni.updatedAt = nowIso();

      if (alumni.userId) {
        const user = this.db.users.find((u) => u.id === alumni.userId);
        if (user) {
          user.status = status === 'Terverifikasi' ? 'Active' : status === 'Ditolak' ? 'Suspended' : 'Pending';
          user.updatedAt = nowIso();
        }
      }
      alumni.statusRiwayat.unshift({
        tanggal: nowIso().slice(0, 10),
        statusLama: 'Menunggu verifikasi',
        statusBaru: `Verifikasi: ${status}`,
        sumber: 'Admin BKK & Alumni',
        oleh: actor.nama,
        catatan,
      });
      this.logActivity('VERIFIKASI_ALUMNI', 'Alumni', `Status verifikasi ${alumni.namaLengkap} diubah menjadi ${status}.`);
      this.persist();
      return { success: true, data: alumni, message: `Alumni ${alumni.namaLengkap} berstatus ${status}.` };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateAlumniProfile(id: string, payload: Partial<Alumni>): Promise<ApiResponse<Alumni>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
      if (actor.role === 'ALUMNI' && actor.alumniId !== id) {
        return { success: false, error: 'Anda hanya dapat mengubah profil Anda sendiri.' };
      }
      const idx = this.db.alumni.findIndex((a) => a.id === id);
      if (idx === -1) return { success: false, error: 'Alumni tidak ditemukan.' };
      const current = this.db.alumni[idx];

      // Lindungi data identitas kelulusan yang sudah diverifikasi jika diubah oleh alumni sendiri
      const isVerified = current.verifikasiStatus === 'Terverifikasi';
      const safePayload = { ...payload };
      if (actor.role === 'ALUMNI' && isVerified) {
        delete safePayload.namaLengkap;
        delete safePayload.nisn;
        delete safePayload.nis;
        delete safePayload.tahunLulus;
        delete safePayload.jurusan;
        delete safePayload.verifikasiStatus;
      }

      if (safePayload.fotoProfil !== undefined) {
        safePayload.fotoProfil = safePayload.fotoProfil ? sanitizeUrl(safePayload.fotoProfil) : '';
      }

      if (safePayload.cvUrl !== undefined) {
        const trimmedCv = String(safePayload.cvUrl || '').trim();
        safePayload.cvUrl = trimmedCv
          ? trimmedCv.startsWith('#') && !trimmedCv.toLowerCase().includes('javascript:')
            ? trimmedCv
            : sanitizeUrl(trimmedCv)
          : '';
      }

      if (Array.isArray(safePayload.sertifikatList)) {
        safePayload.sertifikatList = safePayload.sertifikatList
          .filter((item) => item && item.nama && String(item.nama).trim())
          .map((item) => {
            const rawUrl = String(item.fileUrl || '').trim();
            const safeFileUrl =
              rawUrl.startsWith('#') && !rawUrl.toLowerCase().includes('javascript:')
                ? rawUrl
                : sanitizeUrl(rawUrl);
            return {
              id: String(item.id || makeId('CRT')),
              nama: String(item.nama).trim(),
              penerbit: String(item.penerbit || '').trim(),
              tahun: Number(item.tahun) || new Date().getFullYear(),
              fileUrl: safeFileUrl,
              fileName: item.fileName ? String(item.fileName).trim() : undefined,
              uploadedAt: item.uploadedAt ? String(item.uploadedAt) : undefined,
            };
          });
      }

      this.db.alumni[idx] = {
        ...current,
        ...safePayload,
        updatedAt: nowIso(),
      };

      if (safePayload.fotoProfil !== undefined) {
        const linkedUser = this.db.users.find(
          (u) => u.id === current.userId || u.alumniId === current.id
        );
        if (linkedUser) {
          linkedUser.avatarUrl = safePayload.fotoProfil || undefined;
          linkedUser.updatedAt = nowIso();
          if (this.activeSession && this.activeSession.user.id === linkedUser.id) {
            this.activeSession = {
              ...this.activeSession,
              user: {
                ...this.activeSession.user,
                avatarUrl: linkedUser.avatarUrl,
              },
            };
            try {
              sessionStorage.setItem(APP_CONFIG.SESSION_STORAGE_KEY, JSON.stringify(this.activeSession));
            } catch {
              // Ignore restricted storage
            }
          }
        }
      }

      this.syncAlumniToTracer(this.db.alumni[idx], actor.nama);
      this.logActivity('UPDATE_PROFIL_ALUMNI', 'Alumni', `Profil alumni ${current.namaLengkap} diperbarui.`);
      this.persist();
      return { success: true, data: this.db.alumni[idx], message: 'Profil alumni berhasil diperbarui.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async addAlumniEducation(
    payload: Omit<AlumniEducation, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<ApiResponse<AlumniEducation>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
      if (actor.role === 'ALUMNI' && actor.alumniId !== payload.alumniId) {
        return { success: false, error: 'Akses ditolak.' };
      }
      const created: AlumniEducation = {
        ...payload,
        jenjang: (payload.jenjang || 'S1 / D4').trim(),
        institusi: payload.institusi.trim(),
        programStudi: payload.programStudi.trim(),
        id: makeId('EDU'),
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.db.alumniEducation.unshift(created);

      const jenjangLower = created.jenjang.toLowerCase();
      const isHigherEd =
        !jenjangLower.startsWith('smk') &&
        !jenjangLower.startsWith('sma') &&
        !jenjangLower.startsWith('ma');
      let syncedToTracer = false;

      if (created.masihAktif && isHigherEd) {
        const alumni = this.db.alumni.find((a) => a.id === payload.alumniId);
        if (alumni) {
          const oldStatus = alumni.statusPekerjaanSaatIni || 'Belum terlacak';
          const oldCampus = alumni.perusahaanSaatIni || '';
          alumni.statusPekerjaanSaatIni = 'Melanjutkan pendidikan';
          alumni.perusahaanSaatIni = created.institusi;
          alumni.companyIdSaatIni = undefined;
          alumni.jabatanSaatIni = created.programStudi || created.jenjang;
          alumni.sedangMencariKerja = false;
          alumni.sumberVerifikasi = 'Riwayat Pendidikan Lanjutan';
          alumni.tanggalVerifikasiStatus = nowIso().slice(0, 10);
          if (oldStatus !== 'Melanjutkan pendidikan' || oldCampus !== created.institusi) {
            alumni.statusRiwayat.unshift({
              tanggal: nowIso().slice(0, 10),
              statusLama: oldStatus,
              statusBaru: 'Melanjutkan pendidikan',
              sumber: 'Riwayat Pendidikan Lanjutan',
              oleh: actor.nama,
              catatan: `${created.jenjang} · ${created.institusi} (${created.programStudi})`,
            });
          }
          alumni.updatedAt = nowIso();
          this.syncAlumniToTracer(alumni, actor.nama);
          syncedToTracer = true;
        }
      }

      this.persist();
      return {
        success: true,
        data: created,
        message: syncedToTracer
          ? 'Riwayat pendidikan ditambahkan & disinkronkan ke Data Alumni serta Tracer Study (Melanjutkan pendidikan).'
          : 'Riwayat pendidikan ditambahkan.',
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async addAlumniEmployment(
    payload: Omit<AlumniEmployment, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<ApiResponse<AlumniEmployment>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
      if (actor.role === 'ALUMNI' && actor.alumniId !== payload.alumniId) {
        return { success: false, error: 'Akses ditolak.' };
      }
      const created: AlumniEmployment = { ...payload, id: makeId('EMP'), createdAt: nowIso(), updatedAt: nowIso() };
      this.db.alumniEmployment.unshift(created);
      this.persist();
      return { success: true, data: created, message: 'Riwayat pekerjaan ditambahkan.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateAlumniEmploymentStatusByBkk(
    alumniId: string,
    payload: {
      statusBaru: NonNullable<Alumni['statusPekerjaanSaatIni']>;
      perusahaan?: string;
      companyId?: string;
      jabatan?: string;
      catatan: string;
    }
  ): Promise<ApiResponse<Alumni>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      const alumni = this.db.alumni.find((a) => a.id === alumniId);
      if (!alumni) return { success: false, error: 'Data alumni tidak ditemukan.' };
      const normalizedStatus = normalizeAlumniWorkStatus(payload.statusBaru) || payload.statusBaru;
      const oldStatus = alumni.statusPekerjaanSaatIni || 'Belum terlacak';
      const isWorking = normalizedStatus === 'Bekerja';
      const rawCompNorm = isWorking ? normalizeCompanyKey(payload.perusahaan) : '';
      const matchedComp = isWorking
        ? payload.companyId
          ? this.db.companies.find((c) => c.id === payload.companyId)
          : rawCompNorm
          ? this.db.companies.find((c) => normalizeCompanyKey(c.namaPerusahaan) === rawCompNorm)
          : undefined
        : undefined;
      alumni.statusPekerjaanSaatIni = normalizedStatus;
      alumni.perusahaanSaatIni = matchedComp?.namaPerusahaan || payload.perusahaan?.trim() || undefined;
      alumni.companyIdSaatIni = isWorking ? matchedComp?.id || payload.companyId || undefined : undefined;
      alumni.jabatanSaatIni = payload.jabatan?.trim() || undefined;
      alumni.sedangMencariKerja =
        normalizedStatus === 'Mencari pekerjaan' || normalizedStatus === 'Belum bekerja';
      alumni.sumberVerifikasi = `Pembaruan ${ROLE_LABELS[actor.role]}`;
      alumni.tanggalVerifikasiStatus = nowIso().slice(0, 10);
      alumni.statusRiwayat.unshift({
        tanggal: nowIso().slice(0, 10),
        statusLama: oldStatus,
        statusBaru: normalizedStatus,
        sumber: `Verifikasi ${ROLE_LABELS[actor.role]}`,
        oleh: actor.nama,
        catatan: payload.catatan,
      });
      alumni.updatedAt = nowIso();
      this.syncAlumniToTracer(alumni, actor.nama);
      this.logActivity(
        'UPDATE_PENYALURAN_ALUMNI',
        'BKK',
        `Status alumni ${alumni.namaLengkap} diperbarui: ${oldStatus} -> ${normalizedStatus}.`
      );
      this.persist();
      return {
        success: true,
        data: alumni,
        message: 'Status alumni berhasil diperbarui & tersinkronisasi dengan Tracer Study.',
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async getTracerStudies(): Promise<ApiResponse<TracerStudy[]>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
      if (actor.role === 'ALUMNI') {
        return {
          success: true,
          data: structuredClone(this.db.tracerStudies.filter((t) => t.alumniId === actor.alumniId)),
        };
      }
      return { success: true, data: structuredClone(this.db.tracerStudies) };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  private applyTracerToAlumni(
    alumni: Alumni,
    record: TracerStudy,
    actorName: string,
    actionLabel: string,
    options?: { silentHistory?: boolean }
  ): void {
    const normalizedStatus = normalizeAlumniWorkStatus(record.statusSetelahLulus) || record.statusSetelahLulus;
    const oldStatus = alumni.statusPekerjaanSaatIni || 'Belum terlacak';
    alumni.statusPekerjaanSaatIni = normalizedStatus;
    alumni.sedangMencariKerja =
      normalizedStatus === 'Mencari pekerjaan' || normalizedStatus === 'Belum bekerja';
    alumni.sumberVerifikasi = `Tracer Study (${record.periode})`;
    alumni.tanggalVerifikasiStatus = nowIso().slice(0, 10);

    if (normalizedStatus === 'Bekerja') {
      alumni.perusahaanSaatIni = record.namaPerusahaan;
      alumni.companyIdSaatIni = record.companyId;
      alumni.jabatanSaatIni = record.jabatan;
    } else if (normalizedStatus === 'Melanjutkan pendidikan') {
      alumni.perusahaanSaatIni = record.namaPerguruanTinggi;
      alumni.companyIdSaatIni = undefined;
      alumni.jabatanSaatIni = record.programStudi || 'Mahasiswa';
      if (record.namaPerguruanTinggi) {
        this.syncStudyToEducation(alumni, record.namaPerguruanTinggi, record.programStudi);
      }
    } else if (normalizedStatus === 'Berwirausaha') {
      alumni.perusahaanSaatIni = record.jenisUsaha;
      alumni.companyIdSaatIni = undefined;
      alumni.jabatanSaatIni = 'Wirausaha / Pemilik Usaha';
    } else {
      alumni.perusahaanSaatIni = undefined;
      alumni.companyIdSaatIni = undefined;
      alumni.jabatanSaatIni = undefined;
    }

    if (!options?.silentHistory && (oldStatus !== normalizedStatus || actionLabel === 'SUBMIT')) {
      alumni.statusRiwayat.unshift({
        tanggal: nowIso().slice(0, 10),
        statusLama: oldStatus,
        statusBaru: normalizedStatus,
        sumber: `Tracer Study (${record.periode})`,
        oleh: actorName,
        catatan: record.namaPerusahaan || record.namaPerguruanTinggi || record.jenisUsaha,
      });
    }
    alumni.updatedAt = nowIso();
  }

  async submitTracerStudy(
    payload: Omit<TracerStudy, 'id' | 'createdAt' | 'updatedAt' | 'submittedAt' | 'editHistory' | 'statusPengisian'>
  ): Promise<ApiResponse<TracerStudy>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
      const alumni = this.db.alumni.find((a) => a.id === payload.alumniId);
      if (!alumni) return { success: false, error: 'Data alumni tidak ditemukan.' };
      if (actor.role === 'ALUMNI' && actor.alumniId !== alumni.id) {
        return { success: false, error: 'Anda hanya dapat mengisi tracer study milik sendiri.' };
      }

      const activePeriod =
        (this.db.schoolSettings.tracerActivePeriod || '').trim() || `Tracer Study ${new Date().getFullYear()}`;
      const resolvedPeriode =
        actor.role === 'ALUMNI'
          ? activePeriod
          : (payload.periode || '').trim() || activePeriod;

      const nextStatus = normalizeAlumniWorkStatus(payload.statusSetelahLulus) || payload.statusSetelahLulus;
      const isWorking = nextStatus === 'Bekerja';
      const isStudy = nextStatus === 'Melanjutkan pendidikan';
      const isEntrepreneur = nextStatus === 'Berwirausaha';

      const normComp = isWorking ? normalizeCompanyKey(payload.namaPerusahaan) : '';
      const matchedComp = isWorking
        ? payload.companyId
          ? this.db.companies.find((c) => c.id === payload.companyId)
          : normComp
          ? this.db.companies.find((c) => normalizeCompanyKey(c.namaPerusahaan) === normComp)
          : undefined
        : undefined;
      const matchedCompanyId = isWorking ? matchedComp?.id || payload.companyId : undefined;
      const canonicalPerusahaan = isWorking
        ? matchedComp?.namaPerusahaan || payload.namaPerusahaan?.trim() || undefined
        : undefined;

      const existingIdx = this.db.tracerStudies.findIndex(
        (t) => t.alumniId === payload.alumniId && t.periode === resolvedPeriode
      );

      let resultRecord: TracerStudy;
      if (existingIdx !== -1) {
        if (!this.db.schoolSettings.tracerAllowEdit && actor.role === 'ALUMNI') {
          return { success: false, error: 'Kebijakan sekolah tidak mengizinkan pengeditan ulang tracer periode ini.' };
        }
        const existing = this.db.tracerStudies[existingIdx];
        resultRecord = {
          ...existing,
          ...payload,
          periode: resolvedPeriode,
          statusSetelahLulus: nextStatus,
          kesesuaianJurusan:
            isWorking || isEntrepreneur
              ? normalizeKesesuaianJurusan(payload.kesesuaianJurusan ?? existing.kesesuaianJurusan)
              : undefined,
          namaPerusahaan: canonicalPerusahaan,
          companyId: matchedCompanyId,
          jabatan: isWorking ? payload.jabatan?.trim() || undefined : undefined,
          bidangPekerjaan: isWorking ? payload.bidangPekerjaan?.trim() || undefined : undefined,
          lokasiKerja: isWorking || isEntrepreneur ? payload.lokasiKerja?.trim() || undefined : undefined,
          tahunMulaiBekerja: isWorking ? payload.tahunMulaiBekerja : undefined,
          namaPerguruanTinggi: isStudy ? payload.namaPerguruanTinggi?.trim() || undefined : undefined,
          programStudi: isStudy ? payload.programStudi?.trim() || undefined : undefined,
          jenisUsaha: isEntrepreneur ? payload.jenisUsaha?.trim() || undefined : undefined,
          statusPengisian: 'Diperbarui',
          editHistory: [
            {
              editedAt: nowIso(),
              editedBy: actor.nama,
              ringkasan: `Diperbarui status: ${nextStatus}`,
            },
            ...existing.editHistory,
          ],
          updatedAt: nowIso(),
        };
        this.db.tracerStudies[existingIdx] = resultRecord;
      } else {
        resultRecord = {
          ...payload,
          id: makeId('TRC'),
          periode: resolvedPeriode,
          statusSetelahLulus: nextStatus,
          kesesuaianJurusan:
            isWorking || isEntrepreneur
              ? normalizeKesesuaianJurusan(payload.kesesuaianJurusan)
              : undefined,
          namaPerusahaan: canonicalPerusahaan,
          companyId: matchedCompanyId,
          jabatan: isWorking ? payload.jabatan?.trim() || undefined : undefined,
          bidangPekerjaan: isWorking ? payload.bidangPekerjaan?.trim() || undefined : undefined,
          lokasiKerja: isWorking || isEntrepreneur ? payload.lokasiKerja?.trim() || undefined : undefined,
          tahunMulaiBekerja: isWorking ? payload.tahunMulaiBekerja : undefined,
          namaPerguruanTinggi: isStudy ? payload.namaPerguruanTinggi?.trim() || undefined : undefined,
          programStudi: isStudy ? payload.programStudi?.trim() || undefined : undefined,
          jenisUsaha: isEntrepreneur ? payload.jenisUsaha?.trim() || undefined : undefined,
          statusPengisian: 'Terkirim',
          submittedAt: nowIso(),
          editHistory: [],
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };
        this.db.tracerStudies.unshift(resultRecord);
      }

      this.applyTracerToAlumni(alumni, resultRecord, actor.nama, 'SUBMIT');
      if (isWorking && canonicalPerusahaan) {
        this.db.alumniEmployment.unshift({
          id: makeId('EMP'),
          alumniId: alumni.id,
          companyId: matchedCompanyId,
          namaPerusahaan: canonicalPerusahaan,
          jabatan: payload.jabatan || '-',
          bidangPekerjaan: payload.bidangPekerjaan || '-',
          lokasiKerja: payload.lokasiKerja || '-',
          tahunMulai: payload.tahunMulaiBekerja || new Date().getFullYear(),
          masihBekerja: true,
          sumberData: 'Tracer Study',
          createdAt: nowIso(),
          updatedAt: nowIso(),
        });
      }

      this.logActivity(
        'SUBMIT_TRACER_STUDY',
        'Tracer',
        `Tracer study ${alumni.namaLengkap} (${nextStatus}) disimpan & disinkronkan ke data alumni.`
      );
      this.persist();
      return { success: true, data: resultRecord, message: 'Tracer Study berhasil dikirim dan tersinkronisasi.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateTracerStudy(
    id: string,
    payload: Partial<Omit<TracerStudy, 'id' | 'createdAt' | 'updatedAt' | 'submittedAt' | 'editHistory'>>
  ): Promise<ApiResponse<TracerStudy>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
      const idx = this.db.tracerStudies.findIndex((t) => t.id === id);
      if (idx === -1) return { success: false, error: 'Data tracer study tidak ditemukan.' };

      const existing = this.db.tracerStudies[idx];
      if (actor.role === 'ALUMNI') {
        if (actor.alumniId !== existing.alumniId) {
          return { success: false, error: 'Anda hanya dapat mengubah tracer study milik sendiri.' };
        }
        if (!this.db.schoolSettings.tracerAllowEdit) {
          return { success: false, error: 'Kebijakan sekolah tidak mengizinkan pengeditan ulang tracer.' };
        }
      }

      const targetAlumniId = payload.alumniId || existing.alumniId;
      const alumni = this.db.alumni.find((a) => a.id === targetAlumniId);
      if (!alumni) return { success: false, error: 'Data alumni terkait tidak ditemukan.' };

      const rawStatus = payload.statusSetelahLulus || existing.statusSetelahLulus;
      const nextStatus = normalizeAlumniWorkStatus(rawStatus) || rawStatus;
      const nextPeriode =
        actor.role === 'ALUMNI'
          ? existing.periode
          : payload.periode?.trim() || existing.periode;
      const rawPerusahaan = payload.namaPerusahaan !== undefined ? payload.namaPerusahaan : existing.namaPerusahaan;
      const normComp = normalizeCompanyKey(rawPerusahaan);
      const matchedComp =
        nextStatus === 'Bekerja'
          ? payload.companyId
            ? this.db.companies.find((c) => c.id === payload.companyId)
            : normComp
            ? this.db.companies.find((c) => normalizeCompanyKey(c.namaPerusahaan) === normComp)
            : undefined
          : undefined;

      const updated: TracerStudy = {
        ...existing,
        ...payload,
        alumniId: alumni.id,
        alumniNama: alumni.namaLengkap,
        tahunLulus: alumni.tahunLulus,
        kompetensiKeahlian: alumni.jurusan,
        periode: nextPeriode,
        statusSetelahLulus: nextStatus,
        companyId: nextStatus === 'Bekerja' ? matchedComp?.id || payload.companyId : undefined,
        namaPerusahaan:
          nextStatus === 'Bekerja' ? matchedComp?.namaPerusahaan || rawPerusahaan?.trim() || undefined : undefined,
        jabatan:
          nextStatus === 'Bekerja'
            ? (payload.jabatan !== undefined ? payload.jabatan : existing.jabatan)?.trim() || undefined
            : undefined,
        namaPerguruanTinggi:
          nextStatus === 'Melanjutkan pendidikan'
            ? (payload.namaPerguruanTinggi !== undefined
                ? payload.namaPerguruanTinggi
                : existing.namaPerguruanTinggi)?.trim() || undefined
            : undefined,
        programStudi:
          nextStatus === 'Melanjutkan pendidikan'
            ? (payload.programStudi !== undefined ? payload.programStudi : existing.programStudi)?.trim() ||
              undefined
            : undefined,
        jenisUsaha:
          nextStatus === 'Berwirausaha'
            ? (payload.jenisUsaha !== undefined ? payload.jenisUsaha : existing.jenisUsaha)?.trim() || undefined
            : undefined,
        kesesuaianJurusan:
          nextStatus === 'Bekerja' || nextStatus === 'Berwirausaha'
            ? normalizeKesesuaianJurusan(payload.kesesuaianJurusan ?? existing.kesesuaianJurusan)
            : undefined,
        statusPengisian: 'Diperbarui',
        editHistory: [
          {
            editedAt: nowIso(),
            editedBy: actor.nama,
            ringkasan: `Diperbarui dari Manajemen Tracer Study: ${nextStatus}`,
          },
          ...existing.editHistory,
        ],
        updatedAt: nowIso(),
      };

      this.db.tracerStudies[idx] = updated;
      this.applyTracerToAlumni(alumni, updated, actor.nama, 'EDIT');

      this.logActivity(
        'EDIT_TRACER_STUDY',
        'Tracer',
        `Memperbarui tracer study ${alumni.namaLengkap} (${updated.periode}: ${updated.statusSetelahLulus}).`
      );
      this.persist();
      return {
        success: true,
        data: updated,
        message: 'Data Tracer Study berhasil diperbarui & disinkronkan ke Data Alumni.',
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async deleteTracerStudy(id: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      const target = this.db.tracerStudies.find((t) => t.id === id);
      if (!target) return { success: false, error: 'Data tracer study tidak ditemukan.' };

      this.db.tracerStudies = this.db.tracerStudies.filter((t) => t.id !== id);

      const alumni = this.db.alumni.find((a) => a.id === target.alumniId);
      if (alumni) {
        const remainingLatest = this.db.tracerStudies
          .filter((t) => t.alumniId === alumni.id)
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];

        if (remainingLatest) {
          this.applyTracerToAlumni(alumni, remainingLatest, actor.nama, 'SYNC');
        } else {
          const oldStatus = alumni.statusPekerjaanSaatIni || 'Belum terlacak';
          alumni.statusPekerjaanSaatIni = undefined;
          alumni.perusahaanSaatIni = undefined;
          alumni.companyIdSaatIni = undefined;
          alumni.jabatanSaatIni = undefined;
          alumni.sedangMencariKerja = true;
          alumni.sumberVerifikasi = undefined;
          alumni.tanggalVerifikasiStatus = undefined;
          if (oldStatus !== 'Belum terlacak') {
            alumni.statusRiwayat.unshift({
              tanggal: nowIso().slice(0, 10),
              statusLama: oldStatus,
              statusBaru: 'Belum terlacak',
              sumber: 'Hapus Tracer Study',
              oleh: actor.nama,
            });
          }
          alumni.updatedAt = nowIso();
        }
      }

      this.logActivity(
        'HAPUS_TRACER_STUDY',
        'Tracer',
        `Menghapus tracer study ${target.alumniNama} (${target.periode}).`
      );
      this.persist();
      return {
        success: true,
        data: null,
        message: `Data Tracer Study ${target.alumniNama} berhasil dihapus.`,
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async bulkImportTracerStudy(
    rows: BulkTracerImportRow[],
    options?: BulkTracerImportOptions
  ): Promise<ApiResponse<BulkTracerImportResult>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
      if (!Array.isArray(rows) || rows.length === 0) {
        return { success: false, error: 'Tidak ada baris data tracer study yang valid untuk diimpor.' };
      }

      const autoCreate = options?.autoCreateMissingAlumni !== false;
      const activeSettingsPeriod =
        (this.db.schoolSettings.tracerActivePeriod || '').trim() ||
        `Tracer Study ${new Date().getFullYear()}`;
      const defaultPeriode =
        actor.role === 'ALUMNI'
          ? activeSettingsPeriod
          : options?.defaultPeriode?.trim() || activeSettingsPeriod;
      const defaultPassword = (options?.defaultPassword || 'Alumni123!').trim();
      if (autoCreate && defaultPassword.length < 8) {
        return { success: false, error: 'Kata sandi default minimal 8 karakter.' };
      }

      const usedNisn = new Set(this.db.alumni.map((a) => a.nisn.trim()).filter(Boolean));
      const usedEmails = new Set([
        ...this.db.alumni.map((a) => a.email.trim().toLowerCase()).filter(Boolean),
        ...this.db.users.map((u) => u.email.trim().toLowerCase()).filter(Boolean),
      ]);
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      const findAlumniMatch = (item: BulkTracerImportRow): Alumni | undefined => {
        const nisn = (item.nisn || '').trim();
        if (nisn) {
          const byNisn = this.db.alumni.find((a) => a.nisn.trim() === nisn);
          if (byNisn) return byNisn;
        }
        const email = (item.email || '').trim().toLowerCase();
        if (email) {
          const byEmail = this.db.alumni.find((a) => a.email.trim().toLowerCase() === email);
          if (byEmail) return byEmail;
        }
        const normNama = (item.namaLengkap || '').trim().toLowerCase();
        if (!normNama) return undefined;
        const tahun = Number(item.tahunLulus);
        if (tahun > 1950) {
          const byNameYear = this.db.alumni.find(
            (a) => a.namaLengkap.trim().toLowerCase() === normNama && a.tahunLulus === tahun
          );
          if (byNameYear) return byNameYear;
        }
        const sameName = this.db.alumni.filter((a) => a.namaLengkap.trim().toLowerCase() === normNama);
        return sameName.length === 1 ? sameName[0] : undefined;
      };

      let insertedTracerCount = 0;
      let updatedTracerCount = 0;
      let createdAlumniCount = 0;
      let updatedAlumniCount = 0;
      let skippedCount = 0;
      const errors: BulkTracerImportResult['errors'] = [];
      let autoSeq = 1;

      for (let i = 0; i < rows.length; i += 1) {
        const item = rows[i];
        const rowNumber = i + 1;
        const nama = (item.namaLengkap || '').trim();
        const statusLulus = normalizeAlumniWorkStatus(item.statusSetelahLulus);
        if (!nama || !statusLulus) {
          skippedCount += 1;
          errors.push({
            rowNumber,
            label: nama || `Baris ${rowNumber}`,
            reason: 'Nama Alumni dan Status Setelah Lulus wajib diisi.',
          });
          continue;
        }

        let alumni = findAlumniMatch(item);
        const existedBefore = Boolean(alumni);

        if (!alumni) {
          if (!autoCreate) {
            skippedCount += 1;
            errors.push({
              rowNumber,
              label: nama,
              reason: 'Alumni belum terdaftar di Data Alumni Terpadu.',
            });
            continue;
          }

          const tahunLulus =
            Number(item.tahunLulus) >= 1980 && Number(item.tahunLulus) <= 2100
              ? Number(item.tahunLulus)
              : new Date().getFullYear();
          const jurusan =
            (item.jurusan || '').trim() ||
            this.db.schoolSettings.kompetensiJurusan?.[0] ||
            'Rekayasa Perangkat Lunak';

          let nisn = (item.nisn || '').trim();
          while (!nisn || usedNisn.has(nisn)) {
            nisn = `TR${tahunLulus}${String(autoSeq).padStart(4, '0')}`;
            autoSeq += 1;
          }

          const rawEmail = (item.email || '').trim().toLowerCase();
          let email = rawEmail && emailRegex.test(rawEmail) && !usedEmails.has(rawEmail) ? rawEmail : '';
          if (!email) {
            const slug = nama
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '.')
              .replace(/^\.+|\.+$/g, '')
              .slice(0, 24);
            let candidate = `${slug || 'alumni'}.${tahunLulus}@alumni.sekolah.local`;
            let suffix = 1;
            while (usedEmails.has(candidate)) {
              candidate = `${slug || 'alumni'}.${tahunLulus}.${suffix}@alumni.sekolah.local`;
              suffix += 1;
            }
            email = candidate;
          }

          const alumniId = makeId('ALM');
          const userId = makeId('USR');
          const salt = createSalt();
          const passwordHash = await hashPassword(defaultPassword, salt);

          const newUser: User = {
            id: userId,
            nama,
            email,
            passwordHash,
            salt,
            role: 'ALUMNI',
            status: 'Active',
            alumniId,
            failedAttempts: 0,
            createdAt: nowIso(),
            updatedAt: nowIso(),
          };

          const newAlumni: Alumni = {
            id: alumniId,
            userId,
            namaLengkap: nama,
            nisn,
            nis: nisn,
            tahunLulus,
            jurusan,
            jenisKelamin: item.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
            email,
            nomorWhatsapp: item.nomorWhatsapp?.trim() || '-',
            alamat: item.alamat?.trim() || '-',
            keahlian: [],
            sertifikatList: [],
            verifikasiStatus: 'Terverifikasi',
            sedangMencariKerja: statusLulus === 'Mencari pekerjaan' || statusLulus === 'Belum bekerja',
            statusRiwayat: [
              {
                tanggal: nowIso().slice(0, 10),
                statusLama: 'Baru diimpor (Tracer)',
                statusBaru: statusLulus,
                sumber: 'Upload Data Tracer Study CSV',
                oleh: actor.nama,
              },
            ],
            createdAt: nowIso(),
            updatedAt: nowIso(),
          };

          this.db.users.push(newUser);
          this.db.alumni.unshift(newAlumni);
          usedNisn.add(nisn);
          usedEmails.add(email);
          alumni = newAlumni;
          createdAlumniCount += 1;
        }

        const periode =
          actor.role === 'ALUMNI'
            ? defaultPeriode
            : (item.periode || '').trim() || defaultPeriode;
        const isWorking = statusLulus === 'Bekerja';
        const isStudy = statusLulus === 'Melanjutkan pendidikan';
        const isEntrepreneur = statusLulus === 'Berwirausaha';

        const rawPerusahaan = isWorking ? item.namaPerusahaan?.trim() : undefined;
        const normComp = normalizeCompanyKey(rawPerusahaan);
        const matchedComp =
          isWorking && normComp
            ? this.db.companies.find((c) => normalizeCompanyKey(c.namaPerusahaan) === normComp)
            : undefined;
        const canonicalPerusahaan = isWorking ? matchedComp?.namaPerusahaan || rawPerusahaan : undefined;
        const matchedCompanyId = isWorking ? matchedComp?.id : undefined;

        const kesesuaian =
          isWorking || isEntrepreneur
            ? normalizeKesesuaianJurusan(item.kesesuaianJurusan) || (isWorking ? 'Sesuai' : undefined)
            : undefined;

        const existingIdx = this.db.tracerStudies.findIndex(
          (t) => t.alumniId === alumni!.id && t.periode === periode
        );

        let resultRecord: TracerStudy;
        if (existingIdx !== -1) {
          const existing = this.db.tracerStudies[existingIdx];
          resultRecord = {
            ...existing,
            alumniNama: alumni.namaLengkap,
            tahunLulus: alumni.tahunLulus,
            kompetensiKeahlian: alumni.jurusan,
            periode,
            statusSetelahLulus: statusLulus,
            companyId: matchedCompanyId,
            namaPerusahaan: canonicalPerusahaan,
            jabatan: isWorking ? item.jabatan?.trim() || undefined : undefined,
            kesesuaianJurusan: kesesuaian,
            namaPerguruanTinggi: isStudy ? item.namaPerguruanTinggi?.trim() || undefined : undefined,
            programStudi: isStudy ? item.programStudi?.trim() || undefined : undefined,
            jenisUsaha: isEntrepreneur ? item.jenisUsaha?.trim() || undefined : undefined,
            saranUntukSekolah: item.saranUntukSekolah?.trim() || existing.saranUntukSekolah,
            statusPengisian: 'Diperbarui',
            editHistory: [
              {
                editedAt: nowIso(),
                editedBy: actor.nama,
                ringkasan: `Upload Massal Tracer CSV (${statusLulus})`,
              },
              ...existing.editHistory,
            ],
            updatedAt: nowIso(),
          };
          this.db.tracerStudies[existingIdx] = resultRecord;
          updatedTracerCount += 1;
        } else {
          resultRecord = {
            id: makeId('TRC'),
            alumniId: alumni.id,
            alumniNama: alumni.namaLengkap,
            tahunLulus: alumni.tahunLulus,
            kompetensiKeahlian: alumni.jurusan,
            periode,
            statusPengisian: 'Terkirim',
            statusSetelahLulus: statusLulus,
            companyId: matchedCompanyId,
            namaPerusahaan: canonicalPerusahaan,
            jabatan: isWorking ? item.jabatan?.trim() || undefined : undefined,
            kesesuaianJurusan: kesesuaian,
            namaPerguruanTinggi: isStudy ? item.namaPerguruanTinggi?.trim() || undefined : undefined,
            programStudi: isStudy ? item.programStudi?.trim() || undefined : undefined,
            jenisUsaha: isEntrepreneur ? item.jenisUsaha?.trim() || undefined : undefined,
            saranUntukSekolah: item.saranUntukSekolah?.trim() || undefined,
            submittedAt: nowIso(),
            editHistory: [],
            createdAt: nowIso(),
            updatedAt: nowIso(),
          };
          this.db.tracerStudies.unshift(resultRecord);
          insertedTracerCount += 1;
        }

        this.applyTracerToAlumni(
          alumni,
          resultRecord,
          actor.nama,
          existedBefore ? 'EDIT' : 'SUBMIT'
        );
        if (existedBefore) {
          updatedAlumniCount += 1;
        }

        if (isWorking && canonicalPerusahaan) {
          const alreadyEmployment = this.db.alumniEmployment.some(
            (emp) =>
              emp.alumniId === alumni!.id &&
              normalizeCompanyKey(emp.namaPerusahaan) === normalizeCompanyKey(canonicalPerusahaan)
          );
          if (!alreadyEmployment) {
            this.db.alumniEmployment.unshift({
              id: makeId('EMP'),
              alumniId: alumni.id,
              companyId: matchedCompanyId,
              namaPerusahaan: canonicalPerusahaan,
              jabatan: item.jabatan?.trim() || '-',
              bidangPekerjaan: '-',
              lokasiKerja: '-',
              tahunMulai: new Date().getFullYear(),
              masihBekerja: true,
              sumberData: 'Tracer Study',
              createdAt: nowIso(),
              updatedAt: nowIso(),
            });
          }
        }
      }

      const totalProcessed = insertedTracerCount + updatedTracerCount;
      this.logActivity(
        'IMPORT_MASSAL_TRACER',
        'Tracer',
        `Upload CSV Tracer Study: ${insertedTracerCount} tracer baru, ${updatedTracerCount} tracer diperbarui, ${createdAlumniCount} alumni baru dibuat, ${updatedAlumniCount} alumni disinkronkan (${skippedCount} dilewati).`
      );
      this.persist();

      return {
        success: true,
        data: {
          insertedTracerCount,
          updatedTracerCount,
          createdAlumniCount,
          updatedAlumniCount,
          skippedCount,
          errors,
        },
        message: `${totalProcessed} data Tracer Study berhasil diimpor dan disinkronkan ke Data Alumni Terpadu (${createdAlumniCount} alumni baru, ${updatedAlumniCount} alumni diperbarui).`,
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async getTracerStatistics(filters?: TracerFilterParams): Promise<ApiResponse<TracerStatistics>> {
    await this.ensureInitialized();

    const companyById = new Map(this.db.companies.map((c) => [c.id, c]));
    const companyByNormName = new Map(
      this.db.companies.map((c) => [normalizeCompanyKey(c.namaPerusahaan), c])
    );
    const filterCompanyNorm =
      filters?.perusahaan && filters.perusahaan !== 'ALL'
        ? normalizeCompanyKey(filters.perusahaan)
        : '';
    const filterCompanyObj = filterCompanyNorm ? companyByNormName.get(filterCompanyNorm) : undefined;
    const activePeriod =
      this.db.schoolSettings.tracerActivePeriod || String(new Date().getFullYear());
    const hasPeriodFilter = Boolean(filters?.periode && filters.periode !== 'ALL');

    const latestTracerAllByAlumni = new Map<string, TracerStudy>();
    const periodTracerByAlumni = new Map<string, TracerStudy>();
    this.db.tracerStudies.forEach((t) => {
      const tTime = t.updatedAt || t.submittedAt || '';
      const prevAll = latestTracerAllByAlumni.get(t.alumniId);
      const prevAllTime = prevAll ? prevAll.updatedAt || prevAll.submittedAt || '' : '';
      if (!prevAll || tTime > prevAllTime) {
        latestTracerAllByAlumni.set(t.alumniId, t);
      }
      if (hasPeriodFilter && t.periode === filters?.periode) {
        const prevP = periodTracerByAlumni.get(t.alumniId);
        const prevPTime = prevP ? prevP.updatedAt || prevP.submittedAt || '' : '';
        if (!prevP || tTime > prevPTime) {
          periodTracerByAlumni.set(t.alumniId, t);
        }
      }
    });

    const getEffectiveStatus = (a: Alumni): AlumniWorkStatus | undefined => {
      if (hasPeriodFilter) {
        const trPeriod = periodTracerByAlumni.get(a.id);
        if (trPeriod) return normalizeAlumniWorkStatus(trPeriod.statusSetelahLulus);
        if (filters?.periode === activePeriod) {
          return normalizeAlumniWorkStatus(a.statusPekerjaanSaatIni);
        }
        return undefined;
      }
      const latest = latestTracerAllByAlumni.get(a.id);
      return (
        normalizeAlumniWorkStatus(a.statusPekerjaanSaatIni) ||
        normalizeAlumniWorkStatus(latest?.statusSetelahLulus)
      );
    };

    const filteredAlumni = this.db.alumni.filter((a) => {
      if (filters?.tahunLulus && filters.tahunLulus !== 'ALL' && a.tahunLulus !== filters.tahunLulus) {
        return false;
      }
      if (filters?.jurusan && filters.jurusan !== 'ALL' && a.jurusan !== filters.jurusan) {
        return false;
      }
      if (filters?.status && filters.status !== 'ALL') {
        const st = getEffectiveStatus(a) || 'Belum terlacak';
        if (st !== filters.status) return false;
      }
      if (filterCompanyNorm) {
        const matchesId = Boolean(filterCompanyObj && a.companyIdSaatIni === filterCompanyObj.id);
        const matchesName = normalizeCompanyKey(a.perusahaanSaatIni) === filterCompanyNorm;
        if (!matchesId && !matchesName) return false;
      }
      return true;
    });

    const alumniIdSet = new Set(filteredAlumni.map((a) => a.id));
    const filteredTracers = this.db.tracerStudies.filter((t) => {
      if (!alumniIdSet.has(t.alumniId)) return false;
      if (hasPeriodFilter && t.periode !== filters?.periode) {
        return false;
      }
      return true;
    });

    const filledTracerAlumniIds = new Set(filteredTracers.map((t) => t.alumniId));
    const totalAlumni = filteredAlumni.length;
    const verifiedAlumni = filteredAlumni.filter((a) => a.verifikasiStatus === 'Terverifikasi').length;
    const filledTracerCount = filledTracerAlumniIds.size;

    let workingCount = 0;
    let studyingCount = 0;
    let entrepreneurCount = 0;
    let jobSeekingCount = 0;
    let unemployedCount = 0;
    let untrackedCount = 0;

    filteredAlumni.forEach((a) => {
      switch (getEffectiveStatus(a)) {
        case 'Bekerja':
          workingCount += 1;
          break;
        case 'Melanjutkan pendidikan':
          studyingCount += 1;
          break;
        case 'Berwirausaha':
          entrepreneurCount += 1;
          break;
        case 'Mencari pekerjaan':
          jobSeekingCount += 1;
          break;
        case 'Belum bekerja':
          unemployedCount += 1;
          break;
        default:
          untrackedCount += 1;
          break;
      }
    });

    const trackedAlumniCount = totalAlumni - untrackedCount;
    const responseRate = totalAlumni > 0 ? Number(((filledTracerCount / totalAlumni) * 100).toFixed(1)) : 0;
    const employmentRate = trackedAlumniCount > 0 ? Number(((workingCount / trackedAlumniCount) * 100).toFixed(1)) : 0;

    const byStatus = [
      { name: 'Bekerja', value: workingCount, color: '#15803D' },
      { name: 'Melanjutkan Pendidikan', value: studyingCount, color: '#2563EB' },
      { name: 'Berwirausaha', value: entrepreneurCount, color: '#0F294A' },
      { name: 'Mencari Pekerjaan', value: jobSeekingCount, color: '#EA580C' },
      { name: 'Belum Bekerja', value: unemployedCount, color: '#DC2626' },
      { name: 'Belum Terlacak', value: untrackedCount, color: '#94A3B8' },
    ];

    const years = Array.from(new Set(filteredAlumni.map((a) => a.tahunLulus))).sort((a, b) => a - b);
    const byYear = years.map((tahun) => {
      const group = filteredAlumni.filter((a) => a.tahunLulus === tahun);
      return {
        tahun,
        bekerja: group.filter((a) => getEffectiveStatus(a) === 'Bekerja').length,
        kuliah: group.filter((a) => getEffectiveStatus(a) === 'Melanjutkan pendidikan').length,
        wirausaha: group.filter((a) => getEffectiveStatus(a) === 'Berwirausaha').length,
        mencari: group.filter((a) => {
          const st = getEffectiveStatus(a);
          return st === 'Mencari pekerjaan' || st === 'Belum bekerja';
        }).length,
        total: group.length,
      };
    });

    const majors = Array.from(new Set(filteredAlumni.map((a) => a.jurusan)));
    const byMajor = majors.map((jurusan) => {
      const group = filteredAlumni.filter((a) => a.jurusan === jurusan);
      return {
        jurusan,
        bekerja: group.filter((a) => getEffectiveStatus(a) === 'Bekerja').length,
        kuliah: group.filter((a) => getEffectiveStatus(a) === 'Melanjutkan pendidikan').length,
        wirausaha: group.filter((a) => getEffectiveStatus(a) === 'Berwirausaha').length,
        mencari: group.filter((a) => {
          const st = getEffectiveStatus(a);
          return st === 'Mencari pekerjaan' || st === 'Belum bekerja';
        }).length,
        belumTerlacak: group.filter((a) => !getEffectiveStatus(a)).length,
      };
    });

    const latestTracerByAlumni = new Map<string, (typeof filteredTracers)[number]>();
    filteredTracers.forEach((t) => {
      const existing = latestTracerByAlumni.get(t.alumniId);
      if (!existing || t.submittedAt > existing.submittedAt) {
        latestTracerByAlumni.set(t.alumniId, t);
      }
    });

    const linearityByMajor = majors.map((jurusan) => {
      const group = filteredAlumni.filter((a) => a.jurusan === jurusan);
      let sesuai = 0;
      let tidakSesuai = 0;
      group.forEach((a) => {
        const tracer = latestTracerByAlumni.get(a.id);
        const norm = normalizeKesesuaianJurusan(tracer?.kesesuaianJurusan);
        if (norm === 'Sesuai') {
          sesuai += 1;
        } else if (norm === 'Tidak Sesuai') {
          tidakSesuai += 1;
        }
      });
      return {
        jurusan,
        sesuai,
        tidakSesuai,
      };
    });

    const partnerMap = new Map<string, { perusahaan: string; jumlah: number }>();

    this.db.companies
      .filter((c) => c.statusKemitraan !== 'Nonaktif')
      .filter((c) => !filterCompanyNorm || normalizeCompanyKey(c.namaPerusahaan) === filterCompanyNorm)
      .forEach((c) => {
        const key = normalizeCompanyKey(c.namaPerusahaan);
        if (key && !partnerMap.has(key)) {
          partnerMap.set(key, { perusahaan: c.namaPerusahaan, jumlah: 0 });
        }
      });

    filteredAlumni.forEach((a) => {
      const latestTracer = latestTracerByAlumni.get(a.id);
      const effectiveStatus = getEffectiveStatus(a) || latestTracer?.statusSetelahLulus;
      if (effectiveStatus !== 'Bekerja') return;

      const compId = a.companyIdSaatIni || latestTracer?.companyId;
      const rawName = (a.perusahaanSaatIni || latestTracer?.namaPerusahaan || '').trim();
      const matched =
        (compId && companyById.get(compId)) ||
        (rawName && companyByNormName.get(normalizeCompanyKey(rawName))) ||
        undefined;

      const displayName = matched
        ? matched.namaPerusahaan
        : rawName && rawName !== '-'
        ? rawName
        : '';
      const key = normalizeCompanyKey(displayName);
      if (!key) return;
      if (filterCompanyNorm && key !== filterCompanyNorm) return;

      const prev = partnerMap.get(key);
      if (prev) {
        prev.jumlah += 1;
      } else {
        partnerMap.set(key, { perusahaan: displayName, jumlah: 1 });
      }
    });

    const byCompany = Array.from(partnerMap.values())
      .sort((a, b) => b.jumlah - a.jumlah || a.perusahaan.localeCompare(b.perusahaan));

    return {
      success: true,
      data: {
        totalAlumni,
        verifiedAlumni,
        filledTracerCount,
        trackedAlumniCount,
        workingCount,
        studyingCount,
        entrepreneurCount,
        jobSeekingCount,
        unemployedCount,
        untrackedCount,
        responseRate,
        employmentRate,
        byStatus,
        byYear,
        byMajor,
        linearityByMajor,
        byCompany,
      },
    };
  }

  async getUsers(): Promise<ApiResponse<Array<Omit<User, 'passwordHash' | 'salt'>>>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN']);
      return { success: true, data: this.db.users.map(stripSensitiveUser) };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  private syncUserRoleAssignment(userId: string, role: UserRoleCode): void {
    const now = nowIso();
    const existing = this.db.userRoles.find((ur) => ur.userId === userId);
    if (existing) {
      existing.roleCode = role;
      existing.updatedAt = now;
    } else {
      this.db.userRoles.push({
        id: makeId('UR'),
        userId,
        roleCode: role,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  async createUser(payload: AdminUserCreatePayload): Promise<ApiResponse<Omit<User, 'passwordHash' | 'salt'>>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN']);
      const cleanNama = payload.nama.trim();
      const cleanEmail = payload.email.trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!cleanNama) {
        return { success: false, error: 'Nama pengguna wajib diisi.' };
      }
      if (!emailRegex.test(cleanEmail)) {
        return { success: false, error: 'Format email tidak valid.' };
      }
      if (!VALID_USER_ROLES.includes(payload.role)) {
        return { success: false, error: 'Role pengguna tidak valid.' };
      }
      const nextStatus: User['status'] = payload.status && VALID_USER_STATUSES.includes(payload.status) ? payload.status : 'Active';
      if (!payload.password || payload.password.length < 8) {
        return { success: false, error: 'Kata sandi minimal 8 karakter.' };
      }
      if (this.db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
        return { success: false, error: 'Email sudah digunakan.' };
      }
      const salt = createSalt();
      const passwordHash = await hashPassword(payload.password, salt);
      const user: User = {
        id: makeId('USR'),
        nama: cleanNama,
        email: cleanEmail,
        passwordHash,
        salt,
        role: payload.role,
        status: nextStatus,
        failedAttempts: 0,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.db.users.unshift(user);
      this.syncUserRoleAssignment(user.id, user.role);
      this.logActivity(
        'TAMBAH_PENGGUNA',
        'Pengaturan',
        `Menambahkan akun ${user.email} (${ROLE_LABELS[user.role]} / ${user.status}).`
      );
      this.persist();
      return { success: true, data: stripSensitiveUser(user), message: 'Pengguna baru berhasil ditambahkan.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateUser(
    id: string,
    payload: AdminUserUpdatePayload
  ): Promise<ApiResponse<Omit<User, 'passwordHash' | 'salt'>>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN']);
      const user = this.db.users.find((u) => u.id === id);
      if (!user) return { success: false, error: 'Pengguna tidak ditemukan.' };

      const nextNama = payload.nama !== undefined ? payload.nama.trim() : user.nama;
      if (!nextNama) {
        return { success: false, error: 'Nama pengguna wajib diisi.' };
      }

      const nextEmail = payload.email !== undefined ? payload.email.trim().toLowerCase() : user.email;
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(nextEmail)) {
        return { success: false, error: 'Format email tidak valid.' };
      }
      if (this.db.users.some((u) => u.id !== id && u.email.toLowerCase() === nextEmail)) {
        return { success: false, error: 'Email sudah digunakan oleh akun lain.' };
      }

      const nextRole = payload.role ?? user.role;
      if (!VALID_USER_ROLES.includes(nextRole)) {
        return { success: false, error: 'Role pengguna tidak valid.' };
      }

      const nextStatus = payload.status ?? user.status;
      if (!VALID_USER_STATUSES.includes(nextStatus)) {
        return { success: false, error: 'Status akun tidak valid.' };
      }

      if (user.id === actor.id && (nextRole !== 'SUPER_ADMIN' || nextStatus !== 'Active')) {
        return {
          success: false,
          error: 'Anda tidak dapat menurunkan role atau menonaktifkan akun Super Admin yang sedang Anda gunakan.',
        };
      }

      if (user.role === 'SUPER_ADMIN' && user.status === 'Active' && (nextRole !== 'SUPER_ADMIN' || nextStatus !== 'Active')) {
        const otherActiveSuperAdmins = this.db.users.filter(
          (u) => u.id !== id && u.role === 'SUPER_ADMIN' && u.status === 'Active'
        );
        if (otherActiveSuperAdmins.length === 0) {
          return {
            success: false,
            error: 'Minimal harus terdapat satu akun Super Admin yang aktif.',
          };
        }
      }

      if (payload.newPassword !== undefined && payload.newPassword.trim() !== '') {
        if (user.role === 'SUPER_ADMIN') {
          return {
            success: false,
            error: 'Akun Super Admin dilarang di-reset kata sandinya. Gunakan menu Ganti Sandi pada akun masing-masing.',
          };
        }
        if (payload.newPassword.length < 8) {
          return { success: false, error: 'Kata sandi baru minimal 8 karakter.' };
        }
        const newSalt = createSalt();
        user.salt = newSalt;
        user.passwordHash = await hashPassword(payload.newPassword, newSalt);
      }

      if (payload.unlockAccount) {
        user.failedAttempts = 0;
        user.lockedUntil = undefined;
      }

      user.nama = nextNama;
      user.email = nextEmail;
      user.role = nextRole;
      user.status = nextStatus;
      user.updatedAt = nowIso();

      this.syncUserRoleAssignment(user.id, user.role);

      if (this.activeSession && this.activeSession.user.id === user.id) {
        this.activeSession = {
          ...this.activeSession,
          user: stripSensitiveUser(user),
        };
        try {
          sessionStorage.setItem(APP_CONFIG.SESSION_STORAGE_KEY, JSON.stringify(this.activeSession));
        } catch {
          // ignore
        }
      }

      this.logActivity(
        'UBAH_PENGGUNA',
        'Pengaturan',
        `Memperbarui akun ${user.email} (${ROLE_LABELS[user.role]} / ${user.status}).`
      );
      this.persist();
      return {
        success: true,
        data: stripSensitiveUser(user),
        message: 'Data akun pengguna berhasil diperbarui.',
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async updateUserRoleAndStatus(
    id: string,
    role: UserRoleCode,
    status: User['status']
  ): Promise<ApiResponse<null>> {
    const res = await this.updateUser(id, { role, status });
    if (!res.success) {
      return { success: false, error: res.error };
    }
    return { success: true, data: null, message: 'Hak akses pengguna diperbarui.' };
  }

  async deleteUser(id: string): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      const actor = this.requireAuth(['SUPER_ADMIN']);
      const user = this.db.users.find((u) => u.id === id);
      if (!user) return { success: false, error: 'Pengguna tidak ditemukan.' };

      if (user.id === actor.id) {
        return {
          success: false,
          error: 'Anda tidak dapat menghapus akun Super Admin yang sedang digunakan.',
        };
      }

      if (user.role === 'SUPER_ADMIN') {
        const otherActiveSuperAdmins = this.db.users.filter(
          (u) => u.id !== id && u.role === 'SUPER_ADMIN' && u.status === 'Active'
        );
        if (otherActiveSuperAdmins.length === 0) {
          return {
            success: false,
            error: 'Tidak dapat menghapus satu-satunya akun Super Admin yang aktif.',
          };
        }
      }

      this.db.users = this.db.users.filter((u) => u.id !== id);
      this.db.userRoles = this.db.userRoles.filter((ur) => ur.userId !== id);
      this.db.alumni.forEach((a) => {
        if (a.userId === id) {
          a.userId = undefined;
        }
      });

      this.logActivity(
        'HAPUS_PENGGUNA',
        'Pengaturan',
        `Menghapus akun ${user.email} (${ROLE_LABELS[user.role]}).`
      );
      this.persist();
      return {
        success: true,
        data: null,
        message: `Akun pengguna ${user.nama} berhasil dihapus.`,
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async getNotifications(): Promise<ApiResponse<AppNotification[]>> {
    await this.ensureInitialized();
    const actor = this.activeSession?.user;
    if (!actor) return { success: true, data: [] };
    const list = this.db.notifications.filter(
      (n) =>
        n.targetUserId === actor.id ||
        n.targetRole === actor.role ||
        ((actor.role === 'SUPER_ADMIN' || actor.role === 'ADMIN_UTAMA') && Boolean(n.targetRole))
    );
    return { success: true, data: structuredClone(list) };
  }

  async markNotificationRead(id: string): Promise<void> {
    await this.ensureInitialized();
    const n = this.db.notifications.find((item) => item.id === id);
    if (n) {
      n.dibaca = true;
      this.persist();
    }
  }

  async getActivityLogs(): Promise<ApiResponse<ActivityLog[]>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN']);
      return { success: true, data: structuredClone(this.db.activityLogs) };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async createBackup(): Promise<ApiResponse<PortalDatabase>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN']);
      this.logActivity('BACKUP_DATABASE', 'Backup', 'Membuat snapshot backup seluruh tabel database.');
      this.persist();
      const snapshot = structuredClone(this.db);
      return { success: true, data: snapshot, message: 'Snapshot backup berhasil dibuat.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async restoreBackup(snapshot: PortalDatabase): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN']);
      if (!snapshot || !snapshot.schoolSettings || !Array.isArray(snapshot.alumni)) {
        return { success: false, error: 'Format file backup tidak valid.' };
      }
      this.db = structuredClone(snapshot);
      this.reconcileAlumniAndTracer();
      this.logActivity('RESTORE_DATABASE', 'Backup', 'Memulihkan database dari snapshot backup.');
      this.persist();
      return { success: true, data: null, message: 'Database berhasil dipulihkan dari backup.' };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }

  async resetDemoData(): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    this.db = structuredClone(INITIAL_DEMO_DATABASE);
    for (const u of this.db.users) {
      if (u.passwordHash === 'PENDING_INIT_DEMO_PASSWORD') {
        u.passwordHash = await hashPassword('DemoPassword123!', u.salt);
      }
    }
    this.persist();
    return { success: true, data: null, message: 'Data simulasi berhasil direset ke kondisi awal.' };
  }

  async resetAllData(): Promise<ApiResponse<null>> {
    await this.ensureInitialized();
    try {
      this.requireAuth(['SUPER_ADMIN']);
      const superAdmins = this.db.users.filter((u) => u.role === 'SUPER_ADMIN');
      const superAdminIds = new Set(superAdmins.map((u) => u.id));
      const superAdminRoles = this.db.userRoles.filter((ur) => superAdminIds.has(ur.userId));

      this.db = {
        users: superAdmins,
        roles: this.db.roles,
        userRoles: superAdminRoles,
        schoolSettings: this.db.schoolSettings,
        articles: [],
        categories: [],
        tags: [],
        articleTags: [],
        announcements: [],
        galleries: [],
        galleryPhotos: [],
        pages: [],
        comments: [],
        companies: [],
        jobVacancies: [],
        jobApplications: [],
        alumni: [],
        alumniEducation: [],
        alumniEmployment: [],
        tracerStudies: [],
        careerEvents: [],
        eventRegistrations: [],
        recruitmentSchedules: [],
        jobCategories: [],
        activityLogs: [],
        notifications: [],
        mediaFiles: [],
        settings: [],
      };

      this.logActivity(
        'RESET_SEMUA_DATA',
        'Pengaturan',
        'Mereset seluruh data operasional sistem kecuali akun Super Admin.'
      );
      this.persist();
      return {
        success: true,
        data: null,
        message: 'Seluruh data berhasil direset. Akun Super Admin tetap dipertahankan.',
      };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }
}
