import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { APP_CONFIG, GENERATED_MEDIA_PATHS } from '../config/appConfig';
import { INITIAL_DEMO_DATABASE } from '../data/demoSeed';
import { getPortalAdapter } from '../services';
import { AuthSession, SchoolSettings } from '../types/portal';
import { DEFAULT_SOCIAL_MEDIA_SETTINGS, normalizeSocialMediaSettings } from '../utils/security';
import { applyDefaultSchoolMeta } from '../utils/seo';
import { subscribeSwrUpdates } from '../utils/swrCache';

interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface PortalContextValue {
  adapter: ReturnType<typeof getPortalAdapter>;
  session: AuthSession | null;
  schoolSettings: SchoolSettings;
  authReady: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  applySchoolSettings: (next: SchoolSettings) => void;
  refreshSchoolSettings: () => Promise<void>;
  refreshSession: () => Promise<void>;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string; role?: string }>;
  logout: () => Promise<void>;
  showToast: (message: string, type?: ToastItem['type']) => void;
  askConfirm: (options: ConfirmDialogState) => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

const PRODUCTION_SETTINGS_CACHE_KEY = 'isip_cached_school_settings_v1';

const PRODUCTION_INITIAL_SCHOOL_SETTINGS: SchoolSettings = {
  id: 'school-1',
  namaSekolah: 'GRITAMA NEWS',
  headline: 'Portal Berita, Informasi Sekolah & Pusat Karir Vokasi',
  heroHeadline: 'Menghubungkan Prestasi Akademik, Karir Industri & Jejaring Alumni',
  heroTagline:
    'Pusat publikasi resmi sekolah, lowongan kerja BKK terverifikasi, serta pendataan Tracer Study lulusan secara terpadu.',
  npsn: '',
  logoUrl: '',
  bannerUrl: GENERATED_MEDIA_PATHS.heroCampus,
  alamat: '',
  email: '',
  telepon: '',
  website: 'https://smkpgri1taman.sch.id',
  kepalaSekolah: '',
  wakaHubinmas: '',
  kepalaBkk: '',
  pengelolaBuletin: '',
  visi: '',
  misi: [],
  kompetensiJurusan: [],
  warnaIdentitas: '#0F294A',
  warnaAksenBkk: '#15803D',
  warnaAksenInfo: '#EA580C',
  tagline: 'Portal Informasi Resmi SMK PGRI 1 Taman — Media Gritama, BKK & Jejaring Alumni',
  bkkAutoApproveCompanyJobs: false,
  bkkContactEmail: 'bkk@smkpgri1taman.sch.id',
  bkkContactWhatsapp: '',
  tracerActivePeriod: '2026',
  tracerAllowEdit: true,
  socialMedia: normalizeSocialMediaSettings(DEFAULT_SOCIAL_MEDIA_SETTINGS),
  createdAt: '',
  updatedAt: '',
};

function loadInitialProductionSchoolSettings(): SchoolSettings {
  if (typeof window === 'undefined') {
    return PRODUCTION_INITIAL_SCHOOL_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(PRODUCTION_SETTINGS_CACHE_KEY);
    if (!raw) return PRODUCTION_INITIAL_SCHOOL_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SchoolSettings> | null;
    if (!parsed || typeof parsed !== 'object') {
      return PRODUCTION_INITIAL_SCHOOL_SETTINGS;
    }
    return {
      ...PRODUCTION_INITIAL_SCHOOL_SETTINGS,
      ...parsed,
      namaSekolah: String(parsed.namaSekolah || '').trim() || PRODUCTION_INITIAL_SCHOOL_SETTINGS.namaSekolah,
      headline:
        parsed.headline !== undefined
          ? String(parsed.headline || '').trim()
          : PRODUCTION_INITIAL_SCHOOL_SETTINGS.headline || '',
      tagline:
        parsed.tagline !== undefined
          ? String(parsed.tagline || '').trim()
          : PRODUCTION_INITIAL_SCHOOL_SETTINGS.tagline,
      heroHeadline:
        parsed.heroHeadline !== undefined
          ? String(parsed.heroHeadline || '').trim()
          : PRODUCTION_INITIAL_SCHOOL_SETTINGS.heroHeadline || '',
      heroTagline:
        parsed.heroTagline !== undefined
          ? String(parsed.heroTagline || '').trim()
          : PRODUCTION_INITIAL_SCHOOL_SETTINGS.heroTagline || '',
      misi: Array.isArray(parsed.misi) ? parsed.misi : [],
      kompetensiJurusan: Array.isArray(parsed.kompetensiJurusan) ? parsed.kompetensiJurusan : [],
      socialMedia: normalizeSocialMediaSettings(parsed.socialMedia),
    };
  } catch {
    return PRODUCTION_INITIAL_SCHOOL_SETTINGS;
  }
}

const INITIAL_SCHOOL_SETTINGS_BY_MODE: SchoolSettings =
  APP_CONFIG.APP_MODE === 'PRODUCTION'
    ? loadInitialProductionSchoolSettings()
    : INITIAL_DEMO_DATABASE.schoolSettings;

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const adapter = getPortalAdapter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [schoolSettings, setSchoolSettings] = useState<SchoolSettings>(INITIAL_SCHOOL_SETTINGS_BY_MODE);
  const [darkMode, setDarkMode] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const showToast = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const applySchoolSettings = useCallback((next: SchoolSettings) => {
    const normalized: SchoolSettings = {
      ...next,
      headline: String(next.headline ?? '').trim(),
      tagline: String(next.tagline ?? '').trim(),
      heroHeadline: String(next.heroHeadline ?? '').trim(),
      heroTagline: String(next.heroTagline ?? '').trim(),
      socialMedia: normalizeSocialMediaSettings(next.socialMedia),
    };
    setSchoolSettings(normalized);
    applyDefaultSchoolMeta(normalized);
    if (APP_CONFIG.APP_MODE === 'PRODUCTION' && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(PRODUCTION_SETTINGS_CACHE_KEY, JSON.stringify(normalized));
      } catch {
        // Abaikan jika storage browser penuh atau mode privat
      }
    }
  }, []);

  const refreshSchoolSettings = useCallback(async () => {
    const res = await adapter.getSchoolSettings();
    if (res.success && res.data) {
      applySchoolSettings(res.data);
    }
  }, [adapter, applySchoolSettings]);

  const refreshSession = useCallback(async () => {
    const res = await adapter.getCurrentUser();
    if (res.success) {
      setSession(res.data ?? null);
    }
    setAuthReady(true);
  }, [adapter]);

  useEffect(() => {
    applyDefaultSchoolMeta(INITIAL_SCHOOL_SETTINGS_BY_MODE);
    refreshSchoolSettings();
    refreshSession();
    return subscribeSwrUpdates((key) => {
      if (key === 'schoolSettings') {
        void refreshSchoolSettings();
      }
    });
  }, [refreshSchoolSettings, refreshSession]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await adapter.loginUser(email, password);
      if (res.success && res.data) {
        setSession(res.data);
        showToast(res.message || 'Berhasil masuk ke portal.', 'success');
        return { success: true, role: res.data.user.role };
      }
      showToast(res.error || 'Gagal masuk.', 'error');
      return { success: false, error: res.error };
    },
    [adapter, showToast]
  );

  const logout = useCallback(async () => {
    await adapter.logoutUser();
    setSession(null);
    showToast('Anda telah keluar dari sesi portal.', 'info');
  }, [adapter, showToast]);

  const askConfirm = useCallback((options: ConfirmDialogState) => {
    setConfirmState(options);
  }, []);

  const handleConfirm = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.onConfirm();
    } finally {
      setConfirmBusy(false);
      setConfirmState(null);
    }
  };

  return (
    <PortalContext.Provider
      value={{
        adapter,
        session,
        schoolSettings,
        authReady,
        darkMode,
        toggleDarkMode,
        applySchoolSettings,
        refreshSchoolSettings,
        refreshSession,
        login,
        logout,
        showToast,
        askConfirm,
      }}
    >
      {children}

      {/* Toast Notifications */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[70] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 no-print"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg text-sm transition-all ${
              t.type === 'success'
                ? 'bg-white dark:bg-slate-900 border-emerald-200 dark:border-emerald-800 text-slate-900 dark:text-slate-100'
                : t.type === 'error'
                ? 'bg-white dark:bg-slate-900 border-red-200 dark:border-red-800 text-slate-900 dark:text-slate-100'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
            }`}
          >
            {t.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : t.type === 'error' ? (
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            )}
            <p className="flex-1 leading-snug">{t.message}</p>
            <button
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              aria-label="Tutup notifikasi"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Confirmation Modal */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{confirmState.title}</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{confirmState.message}</p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={handleConfirm}
                className={`px-4 py-2 text-sm font-medium rounded-lg text-white transition-colors ${
                  confirmState.danger
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#0F294A] hover:bg-[#173a67]'
                }`}
              >
                {confirmBusy ? 'Memproses...' : confirmState.confirmLabel || 'Ya, Lanjutkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PortalContext.Provider>
  );
}

export function usePortal(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider');
  return ctx;
}
