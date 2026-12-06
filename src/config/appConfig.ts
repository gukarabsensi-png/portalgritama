export type AppMode = 'MOCK' | 'PRODUCTION';

const gasApiUrl = (import.meta.env.VITE_GAS_API_URL || '').trim();
const explicitEnvMode = (import.meta.env.VITE_APP_MODE || '').trim().toUpperCase();
const hasAppsScriptRuntime =
  typeof window !== 'undefined' &&
  Boolean((window as unknown as { google?: { script?: { run?: unknown } } }).google?.script?.run);

const resolvedAppMode: AppMode =
  explicitEnvMode === 'MOCK'
    ? 'MOCK'
    : explicitEnvMode === 'PRODUCTION' || gasApiUrl.length > 0 || hasAppsScriptRuntime
    ? 'PRODUCTION'
    : 'MOCK';

/**
 * Konfigurasi Mode Aplikasi:
 * - 'MOCK'       : Mode Preview / Demo di Google AI Studio dengan penyimpanan lokal.
 * - 'PRODUCTION' : Aktif otomatis saat VITE_GAS_API_URL diisi (Vercel) atau dijalankan di Google Apps Script,
 *                  terhubung ke Google Spreadsheet (28 sheet) & Google Drive.
 */
export const APP_CONFIG = {
  APP_MODE: resolvedAppMode,
  GAS_API_URL: gasApiUrl,
  STORAGE_KEY: 'isip_portal_database_v1',
  SESSION_STORAGE_KEY: 'isip_session_token_v1',
  SESSION_TTL_MS: 8 * 60 * 60 * 1000, // 8 jam
  MAX_LOGIN_ATTEMPTS: 5,
  LOCKOUT_MS: 5 * 60 * 1000, // 5 menit
  MAX_UPLOAD_SIZE_MB: 10,
  ALLOWED_IMAGE_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
  ALLOWED_DOC_TYPES: ['application/pdf'],
} as const;

export const GENERATED_MEDIA_PATHS = {
  heroCampus: '/src/assets/images/hero_school_campus_1796113094050.jpg',
  roboticsAward: '/src/assets/images/article_robotics_award_1796113095553.jpg',
  jobFair: '/src/assets/images/article_job_fair_1796113095748.jpg',
  alumniEngineers: '/src/assets/images/article_graduation_alumni_1796113096080.jpg',
  workshopLab: '/src/assets/images/gallery_workshop_lab_1796113096690.jpg',
} as const;
