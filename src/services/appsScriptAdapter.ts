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
import {
  clearAllSwrEntries,
  notifySwrUpdate,
  readSwrEntry,
  writeSwrEntry,
} from '../utils/swrCache';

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

const EDGE_BYPASS_KEY = 'isip_edge_bypass_until_v1';
const EDGE_PUBLIC_FNS = new Set<string>([
  'getSchoolSettings',
  'getDashboardSnapshot',
  'getArticles',
  'getCategories',
  'getTags',
  'getAnnouncements',
  'getGalleries',
  'getJobVacancies',
  'getCareerEvents',
  'getRecruitmentSchedules',
  'getJobCategories',
  'getTracerStatistics',
]);

function markEdgeBypass(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(EDGE_BYPASS_KEY, String(Date.now() + 90_000));
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}

function shouldBypassEdge(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const until = Number(window.localStorage.getItem(EDGE_BYPASS_KEY) || '0');
    return until > Date.now();
  } catch {
    return false;
  }
}

function canUseEdgeProxy(fnName: string, args: unknown[]): boolean {
  if (typeof window === 'undefined') return false;
  if (window.google?.script?.run) return false;
  if (!EDGE_PUBLIC_FNS.has(fnName)) return false;
  const host = window.location.hostname;
  if (!host || host === 'localhost' || host === '127.0.0.1') return false;
  if (fnName === 'getDashboardSnapshot' || fnName === 'getTracerStatistics') {
    return !args[0];
  }
  if (
    fnName === 'getArticles' ||
    fnName === 'getAnnouncements' ||
    fnName === 'getGalleries' ||
    fnName === 'getJobVacancies'
  ) {
    return !args[0] && args[1] === true;
  }
  return true;
}

async function tryEdgeProxy<T>(fnName: string, args: unknown[]): Promise<ApiResponse<T> | null> {
  if (!canUseEdgeProxy(fnName, args)) return null;
  const params = new URLSearchParams({ fn: fnName });
  if (fnName === 'getTracerStatistics' && args[1] && typeof args[1] === 'object') {
    params.set('filters', JSON.stringify(args[1]));
  }
  if (shouldBypassEdge()) {
    params.set('cb', String(Date.now()));
  }
  try {
    const res = await fetch(`/api/portal?${params.toString()}`, {
      method: 'GET',
      credentials: 'omit',
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    const parsed = (await res.json()) as ApiResponse<T>;
    if (parsed && typeof parsed === 'object' && typeof parsed.success === 'boolean') {
      return parsed;
    }
    return null;
  } catch {
    return null;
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

  // Untuk baca publik anonim di produksi (Vercel), utamakan Edge CDN proxy (/api/portal) agar kunjungan awal instan (< 200ms)
  const edgeRes = await tryEdgeProxy<T>(fnName, args);
  if (edgeRes && edgeRes.success) {
    return edgeRes;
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

interface CacheEntry {
  expiresAt: number;
  response: ApiResponse<unknown>;
}

export class AppsScriptAdapter implements PortalDataAdapter {
  readonly mode = 'PRODUCTION' as const;
  private token = '';
  private readCache = new Map<string, CacheEntry>();
  private inflightCache = new Map<string, Promise<ApiResponse<unknown>>>();
  private sessionCache: { token: string; expiresAt: number; response: ApiResponse<AuthSession | null> } | null = null;

  private getScopeKey(): string {
    return this.token ? `u:${this.token.slice(-12)}` : 'anon';
  }

  private clearCache(): void {
    this.readCache.clear();
    this.inflightCache.clear();
    this.sessionCache = null;
    clearAllSwrEntries();
  }

  private setCachedResponse<T>(
    cacheKey: string,
    ttlMs: number,
    response: ApiResponse<T>,
    swrScope = this.getScopeKey(),
    persist = true
  ): void {
    if (response && response.success) {
      this.readCache.set(cacheKey, {
        expiresAt: Date.now() + ttlMs,
        response: response as ApiResponse<unknown>,
      });
      if (persist) {
        writeSwrEntry(swrScope, cacheKey, ttlMs, response);
      }
    }
  }

  private fetchAndCache<T>(
    cacheKey: string,
    ttlMs: number,
    fetcher: () => Promise<ApiResponse<T>>,
    swrScope: string,
    notifyOnComplete: boolean
  ): Promise<ApiResponse<T>> {
    const existingInflight = this.inflightCache.get(cacheKey);
    if (existingInflight) {
      return existingInflight as Promise<ApiResponse<T>>;
    }
    const promise = fetcher()
      .then((res) => {
        if (res && res.success) {
          this.setCachedResponse(cacheKey, ttlMs, res, swrScope, true);
          if (notifyOnComplete) {
            notifySwrUpdate(cacheKey);
          }
        }
        return res;
      })
      .finally(() => {
        this.inflightCache.delete(cacheKey);
      });
    this.inflightCache.set(cacheKey, promise as Promise<ApiResponse<unknown>>);
    return promise;
  }

  private async cachedRead<T>(
    cacheKey: string,
    ttlMs: number,
    fetcher: () => Promise<ApiResponse<T>>
  ): Promise<ApiResponse<T>> {
    const swrScope = this.getScopeKey();
    const now = Date.now();
    const mem = this.readCache.get(cacheKey);
    if (mem && mem.expiresAt > now) {
      return mem.response as ApiResponse<T>;
    }

    const persisted = readSwrEntry<ApiResponse<T>>(swrScope, cacheKey);
    if (persisted && persisted.response && persisted.response.success) {
      this.readCache.set(cacheKey, {
        expiresAt: persisted.freshUntil,
        response: persisted.response as ApiResponse<unknown>,
      });
      if (persisted.freshUntil <= now) {
        void this.fetchAndCache(cacheKey, ttlMs, fetcher, swrScope, true);
      }
      return persisted.response;
    }

    return this.fetchAndCache(cacheKey, ttlMs, fetcher, swrScope, false);
  }

  private async mutateAndInvalidate<T>(action: () => Promise<ApiResponse<T>>): Promise<ApiResponse<T>> {
    const res = await action();
    if (res && res.success) {
      markEdgeBypass();
      this.clearCache();
    }
    return res;
  }

  private warmCachesFromSnapshot(snap: PortalDatabase, scope: string): void {
    const shortTtl = 120_000;
    const staticTtl = 300_000;
    if (snap.schoolSettings) {
      this.setCachedResponse('schoolSettings', staticTtl, { success: true, data: snap.schoolSettings }, scope);
      notifySwrUpdate('schoolSettings');
    }
    if (Array.isArray(snap.categories)) {
      this.setCachedResponse('categories', staticTtl, { success: true, data: snap.categories }, scope);
    }
    if (Array.isArray(snap.tags)) {
      this.setCachedResponse('tags', staticTtl, { success: true, data: snap.tags }, scope);
    }
    if (Array.isArray(snap.jobCategories)) {
      this.setCachedResponse('jobCategories', staticTtl, { success: true, data: snap.jobCategories }, scope);
    }
    if (Array.isArray(snap.articles)) {
      const pubArticles = snap.articles
        .filter((a) => a.status === 'Published')
        .sort((a, b) =>
          String(b.tanggalPublikasi || b.createdAt || '').localeCompare(String(a.tanggalPublikasi || a.createdAt || ''))
        );
      this.setCachedResponse(`articles:pub:${scope}`, shortTtl, { success: true, data: pubArticles }, scope);
    }
    if (Array.isArray(snap.announcements)) {
      const pubAnn = snap.announcements
        .filter((a) => a.status === 'Published')
        .sort((a, b) =>
          String(b.createdAt || b.tanggalMulai || '').localeCompare(String(a.createdAt || a.tanggalMulai || ''))
        );
      this.setCachedResponse(`announcements:pub:${scope}`, shortTtl, { success: true, data: pubAnn }, scope);
    }
    if (Array.isArray(snap.galleries)) {
      const pubGal = snap.galleries.filter((g) => g.status === 'Published');
      this.setCachedResponse(`galleries:pub:${scope}`, shortTtl, { success: true, data: pubGal }, scope);
    }
    if (Array.isArray(snap.companies)) {
      this.setCachedResponse(`companies:${scope}`, shortTtl, { success: true, data: snap.companies }, scope);
    }
    if (Array.isArray(snap.jobVacancies)) {
      const pubJobs = snap.jobVacancies.filter(
        (j) => j.status === 'Active' || j.status === 'Closed' || j.status === 'Expired'
      );
      this.setCachedResponse(`jobs:pub:${scope}`, shortTtl, { success: true, data: pubJobs }, scope);
      if (scope === 'anon') {
        this.setCachedResponse(`jobs:all:${scope}`, shortTtl, { success: true, data: pubJobs }, scope);
      }
    }
    if (Array.isArray(snap.careerEvents)) {
      this.setCachedResponse('careerEvents', shortTtl, { success: true, data: snap.careerEvents }, scope);
    }
    if (Array.isArray(snap.recruitmentSchedules)) {
      this.setCachedResponse(
        'recruitmentSchedules',
        shortTtl,
        { success: true, data: snap.recruitmentSchedules },
        scope
      );
    }
    if (snap.tracerStatistics) {
      this.setCachedResponse('tracerStats:{}', staticTtl, { success: true, data: snap.tracerStatistics }, scope);
    }
    if (scope !== 'anon') {
      if (Array.isArray(snap.articles)) {
        const allArticles = snap.articles.slice().sort((a, b) =>
          String(b.tanggalPublikasi || b.createdAt || '').localeCompare(String(a.tanggalPublikasi || a.createdAt || ''))
        );
        this.setCachedResponse(`articles:all:${scope}`, shortTtl, { success: true, data: allArticles }, scope);
      }
      if (Array.isArray(snap.announcements)) {
        const allAnn = snap.announcements.slice().sort((a, b) =>
          String(b.createdAt || b.tanggalMulai || '').localeCompare(String(a.createdAt || a.tanggalMulai || ''))
        );
        this.setCachedResponse(`announcements:all:${scope}`, shortTtl, { success: true, data: allAnn }, scope);
      }
      if (Array.isArray(snap.galleries)) {
        this.setCachedResponse(`galleries:all:${scope}`, shortTtl, { success: true, data: snap.galleries }, scope);
      }
      if (Array.isArray(snap.jobVacancies)) {
        this.setCachedResponse(`jobs:all:${scope}`, shortTtl, { success: true, data: snap.jobVacancies }, scope);
      }
      if (Array.isArray(snap.alumni)) {
        this.setCachedResponse(`alumni:${scope}`, shortTtl, { success: true, data: snap.alumni }, scope);
      }
      if (Array.isArray(snap.jobApplications)) {
        this.setCachedResponse(`jobApps:${scope}`, shortTtl, { success: true, data: snap.jobApplications }, scope);
      }
      if (Array.isArray(snap.tracerStudies)) {
        this.setCachedResponse(`tracers:${scope}`, shortTtl, { success: true, data: snap.tracerStudies }, scope);
      }
      if (Array.isArray(snap.notifications)) {
        this.setCachedResponse(`notifications:${scope}`, shortTtl, { success: true, data: snap.notifications }, scope);
        notifySwrUpdate(`notifications:${scope}`);
      }
      if (Array.isArray(snap.users) && snap.users.length > 0) {
        this.setCachedResponse(`users:${scope}`, shortTtl, { success: true, data: snap.users }, scope);
      }
      if (Array.isArray(snap.activityLogs) && snap.activityLogs.length > 0) {
        this.setCachedResponse(`activityLogs:${scope}`, shortTtl, { success: true, data: snap.activityLogs }, scope);
      }
    }
  }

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
    this.clearCache();
    const res = await callGas<AuthSession>('loginUser', email, password);
    if (res.success && res.data?.token) {
      this.token = res.data.token;
    }
    return res;
  };

  logoutUser = async () => {
    const activeToken = this.token;
    this.token = '';
    this.clearCache();
    if (!activeToken) {
      return { success: true, data: null };
    }
    return callGas<null>('logoutUser', activeToken);
  };

  getCurrentUser = async (): Promise<ApiResponse<AuthSession | null>> => {
    if (!this.token) {
      return { success: true, data: null };
    }
    if (
      this.sessionCache &&
      this.sessionCache.token === this.token &&
      this.sessionCache.expiresAt > Date.now()
    ) {
      return this.sessionCache.response;
    }
    const res = await callGas<AuthSession | null>('getCurrentUser', this.token);
    if (!res.success || !res.data) {
      this.token = '';
      this.clearCache();
    } else {
      this.sessionCache = {
        token: this.token,
        expiresAt: Date.now() + 60_000,
        response: res,
      };
    }
    return res;
  };

  changeOwnPassword = (currentPassword: string, newPassword: string) =>
    callGas<null>('changeOwnPassword', this.token, currentPassword, newPassword);

  getSchoolSettings = () => {
    const scope = this.getScopeKey();
    const inflightSnap = this.inflightCache.get(`snapshot:${scope}`);
    if (inflightSnap) {
      return (inflightSnap as Promise<ApiResponse<PortalDatabase>>).then((snapRes) => {
        if (snapRes.success && snapRes.data?.schoolSettings) {
          return { success: true, data: snapRes.data.schoolSettings } as ApiResponse<SchoolSettings>;
        }
        return this.cachedRead('schoolSettings', 180_000, () => callGas<SchoolSettings>('getSchoolSettings'));
      });
    }
    return this.cachedRead('schoolSettings', 180_000, () => callGas<SchoolSettings>('getSchoolSettings'));
  };

  updateSchoolSettings = async (payload: Partial<SchoolSettings>): Promise<ApiResponse<SchoolSettings>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.logoUrl?.startsWith('data:')) {
        nextPayload.logoUrl = await this.offloadDataUrl(nextPayload.logoUrl, 'logo-sekolah', 'LOGO');
      }
      if (nextPayload.bannerUrl?.startsWith('data:')) {
        nextPayload.bannerUrl = await this.offloadDataUrl(nextPayload.bannerUrl, 'banner-sekolah', 'LOGO');
      }
      return this.mutateAndInvalidate(() =>
        callGas<SchoolSettings>('updateSchoolSettings', this.token, nextPayload)
      );
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  getDashboardSnapshot = () => {
    const scope = this.getScopeKey();
    return this.cachedRead(`snapshot:${scope}`, 120_000, async () => {
      const res = await callGas<PortalDatabase>('getDashboardSnapshot', this.token);
      if (res.success && res.data) {
        this.warmCachesFromSnapshot(res.data, scope);
      }
      return res;
    });
  };

  getArticles = (publicOnly = false) => {
    const scope = this.getScopeKey();
    const key = publicOnly ? `articles:pub:${scope}` : `articles:all:${scope}`;
    return this.cachedRead(key, 60_000, () => callGas<Article[]>('getArticles', this.token, publicOnly));
  };

  incrementArticleViews = async (id: string) => {
    if (!id) return;
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const guardKey = `isip_viewed_art:${id}`;
      try {
        if (window.sessionStorage.getItem(guardKey) === '1') return;
        window.sessionStorage.setItem(guardKey, '1');
      } catch {
        // Lanjutkan jika sessionStorage dibatasi
      }
    }
    void callGas<null>('incrementArticleViews', id);
  };

  private async offloadImageList(
    rawList: string[] | undefined,
    basePrefix: string,
    folderKey: MediaFile['folder']
  ): Promise<string[]> {
    if (!Array.isArray(rawList) || rawList.length === 0) return [];
    const results = await Promise.all(
      rawList.slice(0, 10).map(async (item, index) => {
        const clean = String(item || '').trim();
        if (!clean) return '';
        if (clean.startsWith('data:')) {
          return (await this.offloadDataUrl(clean, `${basePrefix}-${index + 1}`, folderKey)) || '';
        }
        return clean;
      })
    );
    return results.filter(Boolean);
  }

  createArticle = async (
    payload: Omit<Article, 'id' | 'createdAt' | 'updatedAt' | 'views'>
  ): Promise<ApiResponse<Article>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.gambarUtama?.startsWith('data:')) {
        nextPayload.gambarUtama =
          (await this.offloadDataUrl(nextPayload.gambarUtama, nextPayload.slug || 'media-berita', 'ARTICLES')) || '';
      }
      if (Array.isArray(nextPayload.gambarTambahan)) {
        nextPayload.gambarTambahan = await this.offloadImageList(
          nextPayload.gambarTambahan,
          `${nextPayload.slug || 'media-berita'}-galeri`,
          'ARTICLES'
        );
      }
      return this.mutateAndInvalidate(() => callGas<Article>('createArticle', this.token, nextPayload));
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
      if (Array.isArray(nextPayload.gambarTambahan)) {
        nextPayload.gambarTambahan = await this.offloadImageList(
          nextPayload.gambarTambahan,
          `artikel-${id}-galeri`,
          'ARTICLES'
        );
      }
      return this.mutateAndInvalidate(() => callGas<Article>('updateArticle', this.token, id, nextPayload));
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  publishArticle = (id: string, nextStatus: ArticleStatus, catatanEditor?: string) =>
    this.mutateAndInvalidate(() => callGas<Article>('publishArticle', this.token, id, nextStatus, catatanEditor));

  deleteArticle = (id: string) =>
    this.mutateAndInvalidate(() => callGas<null>('deleteArticle', this.token, id));

  addComment = (articleId: string, isi: string, authorName?: string) =>
    this.mutateAndInvalidate(() => callGas<null>('addComment', this.token, articleId, isi, authorName));

  getCategories = () => this.cachedRead('categories', 180_000, () => callGas<Category[]>('getCategories'));

  createCategory = (payload: { nama: string; deskripsi: string }) =>
    this.mutateAndInvalidate(() => callGas<Category>('createCategory', this.token, payload));

  deleteCategory = (id: string) =>
    this.mutateAndInvalidate(() => callGas<null>('deleteCategory', this.token, id));

  getTags = () => this.cachedRead('tags', 180_000, () => callGas<Tag[]>('getTags'));

  getAnnouncements = (publicOnly = false) => {
    const scope = this.getScopeKey();
    const key = publicOnly ? `announcements:pub:${scope}` : `announcements:all:${scope}`;
    return this.cachedRead(key, 60_000, () => callGas<Announcement[]>('getAnnouncements', this.token, publicOnly));
  };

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
      return this.mutateAndInvalidate(() => callGas<Announcement>('createAnnouncement', this.token, nextPayload));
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
      return this.mutateAndInvalidate(() => callGas<Announcement>('updateAnnouncement', this.token, id, nextPayload));
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  deleteAnnouncement = (id: string) =>
    this.mutateAndInvalidate(() => callGas<null>('deleteAnnouncement', this.token, id));

  getGalleries = (publicOnly = false) => {
    const scope = this.getScopeKey();
    const key = publicOnly ? `galleries:pub:${scope}` : `galleries:all:${scope}`;
    return this.cachedRead(key, 60_000, () => callGas<Gallery[]>('getGalleries', this.token, publicOnly));
  };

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
      return this.mutateAndInvalidate(() => callGas<Gallery>('createGallery', this.token, nextPayload));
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
      return this.mutateAndInvalidate(() => callGas<Gallery>('updateGallery', this.token, id, nextPayload));
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  deleteGallery = (id: string) =>
    this.mutateAndInvalidate(() => callGas<null>('deleteGallery', this.token, id));

  getCompanies = () => {
    const scope = this.getScopeKey();
    return this.cachedRead(`companies:${scope}`, 60_000, () => callGas<Company[]>('getCompanies', this.token));
  };

  createCompany = async (payload: Omit<Company, 'id' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<Company>> => {
    try {
      const nextPayload = { ...payload };
      if (nextPayload.logoUrl?.startsWith('data:')) {
        nextPayload.logoUrl =
          (await this.offloadDataUrl(nextPayload.logoUrl, `logo-mitra-${Date.now()}`, 'COMPANIES')) || '';
      }
      return this.mutateAndInvalidate(() => callGas<Company>('createCompany', this.token, nextPayload));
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
      return this.mutateAndInvalidate(() => callGas<Company>('updateCompany', this.token, id, nextPayload));
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  deleteCompany = (id: string) =>
    this.mutateAndInvalidate(() => callGas<null>('deleteCompany', this.token, id));

  getJobCategories = () =>
    this.cachedRead('jobCategories', 180_000, () => callGas<JobCategory[]>('getJobCategories'));

  getJobVacancies = (publicOnly = false) => {
    const scope = this.getScopeKey();
    const key = publicOnly ? `jobs:pub:${scope}` : `jobs:all:${scope}`;
    return this.cachedRead(key, 60_000, () => callGas<JobVacancy[]>('getJobVacancies', this.token, publicOnly));
  };

  createJobVacancy = (payload: Omit<JobVacancy, 'id' | 'createdAt' | 'updatedAt'>) =>
    this.mutateAndInvalidate(() => callGas<JobVacancy>('createJobVacancy', this.token, payload));

  updateJobVacancy = (id: string, payload: Partial<JobVacancy>) =>
    this.mutateAndInvalidate(() => callGas<JobVacancy>('updateJobVacancy', this.token, id, payload));

  verifyJobVacancy = (id: string, approve: boolean, catatan?: string) =>
    this.mutateAndInvalidate(() => callGas<JobVacancy>('verifyJobVacancy', this.token, id, approve, catatan));

  deleteJobVacancy = (id: string) =>
    this.mutateAndInvalidate(() => callGas<null>('deleteJobVacancy', this.token, id));

  getJobApplications = () => {
    const scope = this.getScopeKey();
    return this.cachedRead(`jobApps:${scope}`, 45_000, () =>
      callGas<JobApplication[]>('getJobApplications', this.token)
    );
  };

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
      return this.mutateAndInvalidate(() => callGas<JobApplication>('createJobApplication', this.token, nextPayload));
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
    this.mutateAndInvalidate(() =>
      callGas<JobApplication>(
        'updateApplicationStatus',
        this.token,
        id,
        statusSeleksi,
        catatanAdmin,
        verifikasiPenyaluran,
        buktiPenyaluran
      )
    );

  deleteJobApplication = (id: string) =>
    this.mutateAndInvalidate(() => callGas<null>('deleteJobApplication', this.token, id));

  getCareerEvents = () => this.cachedRead('careerEvents', 60_000, () => callGas<CareerEvent[]>('getCareerEvents'));

  createCareerEvent = (payload: Omit<CareerEvent, 'id' | 'createdAt' | 'updatedAt'>) =>
    this.mutateAndInvalidate(() => callGas<CareerEvent>('createCareerEvent', this.token, payload));

  updateCareerEvent = (id: string, payload: Partial<CareerEvent>) =>
    this.mutateAndInvalidate(() => callGas<CareerEvent>('updateCareerEvent', this.token, id, payload));

  deleteCareerEvent = (id: string) =>
    this.mutateAndInvalidate(() => callGas<null>('deleteCareerEvent', this.token, id));

  registerForEvent = (eventId: string) =>
    this.mutateAndInvalidate(() => callGas<null>('registerForEvent', this.token, eventId));

  getRecruitmentSchedules = () =>
    this.cachedRead('recruitmentSchedules', 60_000, () =>
      callGas<RecruitmentSchedule[]>('getRecruitmentSchedules')
    );

  createRecruitmentSchedule = (payload: Omit<RecruitmentSchedule, 'id' | 'createdAt' | 'updatedAt'>) =>
    this.mutateAndInvalidate(() =>
      callGas<RecruitmentSchedule>('createRecruitmentSchedule', this.token, payload)
    );

  updateRecruitmentSchedule = (id: string, payload: Partial<RecruitmentSchedule>) =>
    this.mutateAndInvalidate(() =>
      callGas<RecruitmentSchedule>('updateRecruitmentSchedule', this.token, id, payload)
    );

  deleteRecruitmentSchedule = (id: string) =>
    this.mutateAndInvalidate(() => callGas<null>('deleteRecruitmentSchedule', this.token, id));

  getAlumni = () => {
    const scope = this.getScopeKey();
    return this.cachedRead(`alumni:${scope}`, 45_000, () => callGas<Alumni[]>('getAlumni', this.token));
  };

  registerAlumni = (payload: AlumniRegistrationPayload) =>
    this.mutateAndInvalidate(() => callGas<Alumni>('registerAlumni', payload));

  createAlumni = (payload: AdminAlumniUpsertPayload) =>
    this.mutateAndInvalidate(() => callGas<Alumni>('createAlumni', this.token, payload));

  updateAlumni = (id: string, payload: AdminAlumniUpsertPayload) =>
    this.mutateAndInvalidate(() => callGas<Alumni>('updateAlumni', this.token, id, payload));

  deleteAlumni = (id: string) =>
    this.mutateAndInvalidate(() => callGas<null>('deleteAlumni', this.token, id));

  deleteAllAlumni = () => this.mutateAndInvalidate(() => callGas<null>('deleteAllAlumni', this.token));

  bulkImportAlumni = (rows: BulkAlumniImportRow[], options?: BulkAlumniImportOptions) =>
    this.mutateAndInvalidate(() => callGas<BulkAlumniImportResult>('bulkImportAlumni', this.token, rows, options));

  verifyAlumni = (id: string, status: Alumni['verifikasiStatus'], catatan?: string) =>
    this.mutateAndInvalidate(() => callGas<Alumni>('verifyAlumni', this.token, id, status, catatan));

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
      return this.mutateAndInvalidate(() => callGas<Alumni>('updateAlumniProfile', this.token, id, nextPayload));
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  };

  addAlumniEducation = (payload: Omit<AlumniEducation, 'id' | 'createdAt' | 'updatedAt'>) =>
    this.mutateAndInvalidate(() => callGas<AlumniEducation>('addAlumniEducation', this.token, payload));

  addAlumniEmployment = (payload: Omit<AlumniEmployment, 'id' | 'createdAt' | 'updatedAt'>) =>
    this.mutateAndInvalidate(() => callGas<AlumniEmployment>('addAlumniEmployment', this.token, payload));

  updateAlumniEmploymentStatusByBkk = (
    alumniId: string,
    payload: {
      statusBaru: NonNullable<Alumni['statusPekerjaanSaatIni']>;
      perusahaan?: string;
      companyId?: string;
      jabatan?: string;
      catatan: string;
    }
  ) =>
    this.mutateAndInvalidate(() =>
      callGas<Alumni>('updateAlumniEmploymentStatusByBkk', this.token, alumniId, payload)
    );

  getTracerStudies = () => {
    const scope = this.getScopeKey();
    return this.cachedRead(`tracers:${scope}`, 45_000, () => callGas<TracerStudy[]>('getTracerStudies', this.token));
  };

  submitTracerStudy = (
    payload: Omit<TracerStudy, 'id' | 'createdAt' | 'updatedAt' | 'submittedAt' | 'editHistory' | 'statusPengisian'>
  ) => this.mutateAndInvalidate(() => callGas<TracerStudy>('submitTracerStudy', this.token, payload));

  updateTracerStudy = (
    id: string,
    payload: Partial<Omit<TracerStudy, 'id' | 'createdAt' | 'updatedAt' | 'submittedAt' | 'editHistory'>>
  ) => this.mutateAndInvalidate(() => callGas<TracerStudy>('updateTracerStudy', this.token, id, payload));

  deleteTracerStudy = (id: string) =>
    this.mutateAndInvalidate(() => callGas<null>('deleteTracerStudy', this.token, id));

  bulkImportTracerStudy = (rows: BulkTracerImportRow[], options?: BulkTracerImportOptions) =>
    this.mutateAndInvalidate(() =>
      callGas<BulkTracerImportResult>('bulkImportTracerStudy', this.token, rows, options)
    );

  getTracerStatistics = (filters?: TracerFilterParams) => {
    const filterKey = JSON.stringify(filters || {});
    return this.cachedRead(`tracerStats:${filterKey}`, 60_000, () =>
      callGas<TracerStatistics>('getTracerStatistics', this.token, filters)
    );
  };

  getUsers = () => {
    const scope = this.getScopeKey();
    return this.cachedRead(`users:${scope}`, 45_000, () =>
      callGas<Array<Omit<User, 'passwordHash' | 'salt'>>>('getUsers', this.token)
    );
  };

  createUser = (payload: AdminUserCreatePayload) =>
    this.mutateAndInvalidate(() =>
      callGas<Omit<User, 'passwordHash' | 'salt'>>('createUser', this.token, payload)
    );

  updateUser = (id: string, payload: AdminUserUpdatePayload) =>
    this.mutateAndInvalidate(() =>
      callGas<Omit<User, 'passwordHash' | 'salt'>>('updateUser', this.token, id, payload)
    );

  updateUserRoleAndStatus = (id: string, role: UserRoleCode, status: User['status']) =>
    this.mutateAndInvalidate(() => callGas<null>('updateUserRoleAndStatus', this.token, id, role, status));

  deleteUser = (id: string) => this.mutateAndInvalidate(() => callGas<null>('deleteUser', this.token, id));

  getNotifications = () => {
    const scope = this.getScopeKey();
    return this.cachedRead(`notifications:${scope}`, 30_000, () =>
      callGas<AppNotification[]>('getNotifications', this.token)
    );
  };

  markNotificationRead = async (id: string) => {
    await this.mutateAndInvalidate(() => callGas<null>('markNotificationRead', this.token, id));
  };

  getActivityLogs = () => {
    const scope = this.getScopeKey();
    return this.cachedRead(`activityLogs:${scope}`, 30_000, () =>
      callGas<ActivityLog[]>('getActivityLogs', this.token)
    );
  };

  createBackup = () => callGas<PortalDatabase>('createBackup', this.token);

  restoreBackup = (snapshot: PortalDatabase) =>
    this.mutateAndInvalidate(() => callGas<null>('restoreBackup', this.token, snapshot));

  resetDemoData = async () => ({
    success: false,
    error: 'Reset demo data tidak tersedia di mode PRODUCTION.',
  });

  resetAllData = () => this.mutateAndInvalidate(() => callGas<null>('resetAllData', this.token));
}
