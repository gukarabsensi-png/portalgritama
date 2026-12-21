import { JobStatus, JobVacancy, SocialMediaSettings, SocialPlatformKey, UserRoleCode } from '../types/portal';

/**
 * Menghasilkan slug URL bersih dari judul.
 */
export function generateSlug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/**
 * Validasi URL aman (mencegah javascript: atau skema berbahaya).
 */
export function sanitizeUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    trimmed.startsWith('/') ||
    /^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,/i.test(trimmed) ||
    /^data:video\/(mp4|webm|ogg|quicktime);base64,/i.test(trimmed) ||
    /^data:application\/pdf;base64,/i.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

export const SOCIAL_PLATFORM_META: {
  key: SocialPlatformKey;
  label: string;
  placeholder: string;
}[] = [
  { key: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/akun_resmi' },
  { key: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/halaman_resmi' },
  { key: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@kanal_resmi' },
  { key: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@akun_resmi' },
];

export const DEFAULT_SOCIAL_MEDIA_SETTINGS: SocialMediaSettings = {
  instagram: { url: '', enabled: true },
  facebook: { url: '', enabled: true },
  youtube: { url: '', enabled: true },
  tiktok: { url: '', enabled: true },
  whatsapp: {
    number: '',
    enabled: false,
    label: 'Humas & Layanan Sekolah',
    defaultMessage: 'Halo Admin/Humas, saya ingin menanyakan informasi terkait sekolah dan BKK.',
  },
};

export function validateSocialUrl(
  rawUrl?: string,
  label = 'Tautan'
): { valid: boolean; normalized: string; error?: string } {
  let trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return { valid: false, normalized: '', error: `${label}: skema URL tidak diizinkan.` };
  }
  if (/\s/.test(trimmed)) {
    return { valid: false, normalized: trimmed, error: `${label}: URL tidak boleh mengandung spasi.` };
  }
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    trimmed = `https://${trimmed.replace(/^\/+/, '')}`;
  } else if (!/^https?:\/\//i.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      error: `${label}: URL harus menggunakan skema https:// atau http://`,
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname || !parsed.hostname.includes('.') || parsed.hostname.endsWith('.')) {
      return {
        valid: false,
        normalized: trimmed,
        error: `${label}: domain URL tidak valid.`,
      };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return { valid: false, normalized: trimmed, error: `${label}: format URL tidak valid.` };
  }
}

export function normalizeWhatsappDigits(raw?: string): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  return digits;
}

export function validateWhatsappNumber(raw?: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  const normalized = normalizeWhatsappDigits(trimmed);
  if (normalized.length < 9 || normalized.length > 16) {
    return {
      valid: false,
      normalized,
      error: 'Nomor WhatsApp harus berisi 9–16 digit angka (contoh: 6281234567890).',
    };
  }
  return { valid: true, normalized };
}

export function buildWhatsappHref(number?: string, message?: string): string {
  const digits = normalizeWhatsappDigits(number);
  if (!digits) return '';
  const text = String(message || '').trim();
  return text ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/${digits}`;
}

export function normalizeSocialMediaSettings(
  raw?: Partial<SocialMediaSettings> | string | null
): SocialMediaSettings {
  let src: Partial<SocialMediaSettings> = {};
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      try {
        src = JSON.parse(trimmed) as Partial<SocialMediaSettings>;
      } catch {
        src = {};
      }
    }
  } else if (raw && typeof raw === 'object') {
    src = raw;
  }

  const normalizeLink = (key: SocialPlatformKey) => {
    const entry = src[key];
    const urlCheck = validateSocialUrl(entry?.url || '', key);
    const enabledVal = entry?.enabled as unknown;
    return {
      url: urlCheck.valid ? urlCheck.normalized : '',
      enabled: enabledVal !== false && enabledVal !== 'false',
    };
  };
  const waRaw = src.whatsapp;
  const waDigits = normalizeWhatsappDigits(waRaw?.number || '');
  const waEnabledVal = waRaw?.enabled as unknown;
  return {
    instagram: normalizeLink('instagram'),
    facebook: normalizeLink('facebook'),
    youtube: normalizeLink('youtube'),
    tiktok: normalizeLink('tiktok'),
    whatsapp: {
      number: waDigits,
      enabled: waEnabledVal === true || waEnabledVal === 'true',
      label: String(waRaw?.label || DEFAULT_SOCIAL_MEDIA_SETTINGS.whatsapp.label || 'Admin / Humas').trim(),
      defaultMessage: String(
        waRaw?.defaultMessage || DEFAULT_SOCIAL_MEDIA_SETTINGS.whatsapp.defaultMessage || ''
      ).trim(),
    },
  };
}


export function extractYouTubeVideoId(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    let candidate = '';
    if (host === 'youtu.be') {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (parsed.pathname === '/watch') {
        candidate = parsed.searchParams.get('v') || '';
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v') {
          candidate = parts[1] || '';
        }
      }
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function isYouTubeUrl(url?: string): boolean {
  return Boolean(extractYouTubeVideoId(url));
}

export function getYouTubeEmbedUrl(
  url?: string,
  options?: { autoPlay?: boolean; muted?: boolean; controls?: boolean }
): string {
  const videoId = extractYouTubeVideoId(url);
  if (!videoId) return '';
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    controls: options?.controls === false ? '0' : '1',
  });
  if (options?.autoPlay) {
    params.set('autoplay', '1');
    if (options?.muted !== false) {
      params.set('mute', '1');
    }
  }
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
}

export function getYouTubeThumbnailUrl(url?: string): string {
  const videoId = extractYouTubeVideoId(url);
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '';
}

export function isVideoMediaUrl(url?: string): boolean {
  if (!url) return false;
  if (isYouTubeUrl(url)) return true;
  const trimmed = url.trim().toLowerCase();
  if (trimmed.startsWith('data:video/')) return true;
  if (trimmed.includes('drive.google.com/') && trimmed.includes('ext=mp4')) return true;
  const withoutQuery = trimmed.split('?')[0].split('#')[0];
  return /\.(mp4|webm|ogg|mov|m4v)$/.test(withoutQuery);
}

export function isPdfUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (trimmed.startsWith('data:application/pdf')) return true;
  if (trimmed.includes('drive.google.com/') && (trimmed.includes('ext=pdf') || trimmed.includes('/preview'))) {
    return !trimmed.includes('ext=mp4');
  }
  const withoutQuery = trimmed.split('?')[0].split('#')[0];
  return /\.pdf$/.test(withoutQuery);
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
    reader.readAsDataURL(file);
  });
}

export const MAX_IMAGE_FILE_BYTES = 1 * 1024 * 1024; // 1 MB batas keras server
export const OPTIMIZED_IMAGE_TARGET_BYTES = 280 * 1024; // Target kompres otomatis 280 KB (rentang 200-300 KB)
export const OPTIMIZED_IMAGE_TARGET_MB = OPTIMIZED_IMAGE_TARGET_BYTES / (1024 * 1024);
export const MAX_IMAGE_INPUT_BYTES = 25 * 1024 * 1024; // 25 MB batas aman input sebelum kompres otomatis

let cachedWebpSupport: boolean | null = null;

function supportsWebpEncoding(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  if (typeof document === 'undefined') {
    cachedWebpSupport = false;
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const dataUrl = canvas.toDataURL('image/webp', 0.8);
    cachedWebpSupport = dataUrl.startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64 = dataUrl.slice(commaIdx + 1).replace(/\s+/g, '');
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function encodeCanvasToDataUrl(
  img: HTMLImageElement,
  scale: number,
  outType: 'image/webp' | 'image/png' | 'image/jpeg',
  quality?: number
): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (outType === 'image/jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  if (outType === 'image/png') {
    return canvas.toDataURL('image/png');
  }
  const encoded = canvas.toDataURL(outType, quality ?? 0.82);
  if (outType === 'image/webp' && !encoded.startsWith('data:image/webp')) {
    return null;
  }
  return encoded;
}

export function resizeImageToDataUrl(
  file: File,
  maxWidth = 1280,
  preserveAlpha = false,
  maxSizeMb = OPTIMIZED_IMAGE_TARGET_MB,
  convertWebpToJpeg = false
): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      reject(new Error('Format foto harus PNG, JPG, WEBP, atau GIF.'));
      return;
    }
    if (file.size > MAX_IMAGE_INPUT_BYTES) {
      reject(
        new Error(
          `Ukuran berkas sumber terlalu besar (${formatFileSize(file.size)}). Maksimal ${Math.round(
            MAX_IMAGE_INPUT_BYTES / (1024 * 1024)
          )} MB sebelum kompres otomatis.`
        )
      );
      return;
    }

    const targetMaxBytes = Math.max(64 * 1024, Math.round(maxSizeMb * 1024 * 1024));
    const canEncodeWebp = !convertWebpToJpeg && supportsWebpEncoding();
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const mustConvertWebp = convertWebpToJpeg && file.type === 'image/webp';
      // GIF animasi <= targetMaxBytes dipertahankan apa adanya
      if (file.type === 'image/gif' && file.size <= targetMaxBytes) {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Berkas gambar tidak valid.'));
      img.onload = () => {
        const withinDimensions = img.width <= maxWidth && img.height <= maxWidth;
        const alreadyWebp = file.type === 'image/webp';
        if (
          !mustConvertWebp &&
          withinDimensions &&
          file.size <= targetMaxBytes &&
          (!canEncodeWebp || alreadyWebp)
        ) {
          resolve(dataUrl);
          return;
        }

        const baseScale = Math.min(1, maxWidth / Math.max(img.width, img.height, 1));
        const minScale = Math.min(1, 240 / Math.max(img.width, img.height, 1));
        let smallestCandidate = '';
        let smallestBytes = Number.POSITIVE_INFINITY;

        const trackCandidate = (candidate: string | null): number => {
          if (!candidate) return Number.POSITIVE_INFINITY;
          const bytes = estimateDataUrlBytes(candidate);
          if (bytes < smallestBytes) {
            smallestBytes = bytes;
            smallestCandidate = candidate;
          }
          return bytes;
        };

        // 1) Utamakan WebP (ringan, dukung transparansi PNG, target <= 280 KB)
        if (canEncodeWebp) {
          const initialQualities = [0.82, 0.74, 0.66, 0.58, 0.5, 0.42, 0.34];
          const fallbackQualities = [0.72, 0.58, 0.46, 0.36, 0.28];
          let currentScale = baseScale;

          for (let scalePass = 0; scalePass < 7; scalePass += 1) {
            const qualities = scalePass === 0 ? initialQualities : fallbackQualities;
            for (const q of qualities) {
              const candidate = encodeCanvasToDataUrl(img, currentScale, 'image/webp', q);
              const bytes = trackCandidate(candidate);
              if (candidate && bytes <= targetMaxBytes) {
                // Jika file asli sudah <= targetMaxBytes dan dalam batas dimensi, ambil yang lebih kecil
                if (withinDimensions && file.size <= targetMaxBytes && file.size <= bytes) {
                  resolve(dataUrl);
                } else {
                  resolve(candidate);
                }
                return;
              }
            }
            if (currentScale <= minScale) break;
            currentScale = Math.max(minScale, currentScale * 0.76);
          }
        }

        // 2) Fallback PNG transparan bila WebP tidak tersedia pada browser lama
        if (preserveAlpha && file.type === 'image/png' && !canEncodeWebp) {
          let pngScale = baseScale;
          for (let attempt = 0; attempt < 4; attempt += 1) {
            const candidate = encodeCanvasToDataUrl(img, pngScale, 'image/png');
            const bytes = trackCandidate(candidate);
            if (candidate && bytes <= targetMaxBytes) {
              resolve(candidate);
              return;
            }
            if (pngScale <= minScale) break;
            pngScale = Math.max(minScale, pngScale * 0.78);
          }
        }

        // 3) Fallback kompres otomatis JPEG bertahap (kualitas lalu dimensi) hingga <= targetMaxBytes
        const initialQualities = [0.82, 0.74, 0.66, 0.58, 0.5, 0.42, 0.34];
        const fallbackQualities = [0.72, 0.58, 0.46, 0.36, 0.28];
        let currentScale = baseScale;

        for (let scalePass = 0; scalePass < 7; scalePass += 1) {
          const qualities = scalePass === 0 ? initialQualities : fallbackQualities;
          for (const q of qualities) {
            const candidate = encodeCanvasToDataUrl(img, currentScale, 'image/jpeg', q);
            const bytes = trackCandidate(candidate);
            if (candidate && bytes <= targetMaxBytes) {
              resolve(candidate);
              return;
            }
          }
          if (currentScale <= minScale) break;
          currentScale = Math.max(minScale, currentScale * 0.76);
        }

        if (smallestCandidate && smallestBytes <= MAX_IMAGE_FILE_BYTES) {
          resolve(smallestCandidate);
          return;
        }
        reject(
          new Error(
            `Foto tidak dapat dikompres di bawah ${formatFileSize(targetMaxBytes)}. Silakan gunakan foto dengan resolusi lebih kecil.`
          )
        );
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Sanitasi HTML dasar untuk rich-text editor lokal (menghapus tag script/iframe/on* handler).
 */
export function sanitizeRichHtml(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, '');
}

/**
 * Menghapus tag HTML untuk ekstraksi teks murni.
 */
export function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Hash kata sandi menggunakan Web Crypto SHA-256 + salt (untuk mode preview lokal).
 * Pada mode PRODUCTION, hashing dilakukan di server Google Apps Script (Security.gs).
 */
export async function hashPassword(password: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${salt}:${password}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function createSalt(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const ROLE_LABELS: Record<UserRoleCode, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN_UTAMA: 'Admin Utama',
  ADMIN_BULETIN: 'Admin Buletin',
  EDITOR: 'Editor',
  PENULIS: 'Penulis',
  ADMIN_BKK: 'Admin BKK & Alumni',
  GURU: 'Guru',
  SISWA: 'Siswa',
  ALUMNI: 'Alumni',
  PERUSAHAAN: 'Perusahaan',
};

export type DashboardSectionKey =
  | 'overview'
  | 'bulletin_overview'
  | 'articles'
  | 'categories'
  | 'announcements'
  | 'galleries'
  | 'bkk_overview'
  | 'companies'
  | 'jobs'
  | 'applications'
  | 'alumni_portal'
  | 'alumni_data'
  | 'tracer_study'
  | 'reports'
  | 'users'
  | 'settings'
  | 'backup'
  | 'logs';

export const ROLE_MENU_ACCESS: Record<UserRoleCode, DashboardSectionKey[]> = {
  SUPER_ADMIN: [
    'overview',
    'bulletin_overview',
    'articles',
    'categories',
    'announcements',
    'galleries',
    'bkk_overview',
    'companies',
    'jobs',
    'applications',
    'alumni_data',
    'tracer_study',
    'reports',
    'users',
    'settings',
    'backup',
    'logs',
  ],
  ADMIN_UTAMA: [
    'overview',
    'bulletin_overview',
    'articles',
    'categories',
    'announcements',
    'galleries',
    'bkk_overview',
    'companies',
    'jobs',
    'applications',
    'alumni_data',
    'tracer_study',
    'reports',
  ],
  ADMIN_BULETIN: ['overview', 'bulletin_overview', 'articles', 'categories', 'announcements', 'galleries'],
  EDITOR: ['overview', 'bulletin_overview', 'articles', 'categories', 'announcements'],
  PENULIS: ['overview', 'bulletin_overview', 'articles'],
  ADMIN_BKK: [
    'overview',
    'announcements',
    'bkk_overview',
    'companies',
    'jobs',
    'applications',
    'alumni_data',
    'tracer_study',
    'reports',
  ],
  GURU: ['overview', 'bulletin_overview', 'articles', 'announcements', 'galleries'],
  SISWA: ['overview', 'bulletin_overview', 'articles', 'jobs'],
  ALUMNI: ['overview', 'alumni_portal', 'jobs', 'applications', 'tracer_study'],
  PERUSAHAAN: ['overview', 'bkk_overview', 'companies', 'jobs', 'applications'],
};

export const ANNOUNCEMENT_MANAGE_ROLES: UserRoleCode[] = [
  'SUPER_ADMIN',
  'ADMIN_UTAMA',
  'ADMIN_BULETIN',
  'EDITOR',
  'ADMIN_BKK',
];

export const COMPANY_CONTACT_ROLES: UserRoleCode[] = [
  'SUPER_ADMIN',
  'ADMIN_UTAMA',
  'ADMIN_BKK',
  'PERUSAHAAN',
];

export function hasAnnouncementManageAccess(role: UserRoleCode | undefined): boolean {
  if (!role) return false;
  return ANNOUNCEMENT_MANAGE_ROLES.includes(role);
}

export function canViewCompanyContact(role: UserRoleCode | undefined): boolean {
  if (!role) return false;
  return COMPANY_CONTACT_ROLES.includes(role);
}

export function canViewSpecificCompanyContact(
  user: { role: UserRoleCode; companyId?: string } | undefined | null,
  companyId?: string
): boolean {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_UTAMA' || user.role === 'ADMIN_BKK') {
    return true;
  }
  if (user.role === 'PERUSAHAAN') {
    return !companyId || user.companyId === companyId;
  }
  return false;
}

export function hasSectionAccess(role: UserRoleCode | undefined, section: DashboardSectionKey): boolean {
  if (!role) return false;
  return ROLE_MENU_ACCESS[role]?.includes(section) ?? false;
}

export function formatTanggalId(iso: string): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Mengecek apakah batas waktu/tanggal penutupan lowongan sudah terlewati.
 * - Jika format tanggal saja (YYYY-MM-DD), lowongan dianggap tutup setelah hari tersebut berakhir.
 * - Jika format menyertakan jam (ISO timestamp / HH:mm), membandingkan langsung terhadap waktu saat ini.
 */
export function isJobDeadlinePassed(batasAkhir?: string, referenceDate = new Date()): boolean {
  if (!batasAkhir) return false;
  const trimmed = batasAkhir.trim();
  if (!trimmed) return false;

  if (trimmed.includes('T') || /\d{2}:\d{2}/.test(trimmed)) {
    const parsed = new Date(trimmed).getTime();
    return !Number.isNaN(parsed) && referenceDate.getTime() > parsed;
  }

  const dateOnly = trimmed.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) {
    const parsed = new Date(trimmed).getTime();
    return !Number.isNaN(parsed) && referenceDate.getTime() > parsed;
  }

  const localToday = [
    referenceDate.getFullYear(),
    String(referenceDate.getMonth() + 1).padStart(2, '0'),
    String(referenceDate.getDate()).padStart(2, '0'),
  ].join('-');
  return localToday > dateOnly;
}

export function getEffectiveJobStatus(job: { status: JobStatus; batasAkhir?: string }): JobStatus {
  if ((job.status === 'Active' || job.status === 'Expired') && isJobDeadlinePassed(job.batasAkhir)) {
    return 'Closed';
  }
  return job.status;
}

function getClosingTimestamp(batasAkhir?: string): number {
  if (!batasAkhir) return Number.MAX_SAFE_INTEGER;
  const trimmed = batasAkhir.trim();
  if (!trimmed) return Number.MAX_SAFE_INTEGER;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const t = new Date(`${trimmed}T23:59:59`).getTime();
    return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
  }
  const t = new Date(trimmed).getTime();
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
}

export type JobClosingSortMode = 'soonest' | 'newest_deadline' | 'oldest_deadline';

export function sortJobsByClosingDate(
  jobs: JobVacancy[],
  mode: JobClosingSortMode = 'soonest'
): JobVacancy[] {
  return [...jobs].sort((a, b) => {
    const timeA = getClosingTimestamp(a.batasAkhir);
    const timeB = getClosingTimestamp(b.batasAkhir);

    if (mode === 'newest_deadline') {
      if (timeB !== timeA) return timeB - timeA;
      return b.tanggalPublikasi.localeCompare(a.tanggalPublikasi);
    }
    if (mode === 'oldest_deadline') {
      if (timeA !== timeB) return timeA - timeB;
      return b.tanggalPublikasi.localeCompare(a.tanggalPublikasi);
    }

    // Default 'soonest': lowongan aktif diurutkan dari penutupan terdekat, diikuti lowongan ditutup
    const statusA = getEffectiveJobStatus(a);
    const statusB = getEffectiveJobStatus(b);
    const rank = (s: JobStatus) => (s === 'Active' ? 0 : s === 'Closed' || s === 'Expired' ? 1 : 2);
    const rankDiff = rank(statusA) - rank(statusB);
    if (rankDiff !== 0) return rankDiff;

    if (statusA === 'Closed' || statusA === 'Expired') {
      if (timeB !== timeA) return timeB - timeA;
    } else if (timeA !== timeB) {
      return timeA - timeB;
    }
    return b.tanggalPublikasi.localeCompare(a.tanggalPublikasi);
  });
}
