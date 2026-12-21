import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  ClipboardCheck,
  DatabaseBackup,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  FolderTree,
  GraduationCap,
  Image,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Newspaper,
  Settings,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../../config/appConfig';
import { usePortal } from '../../context/PortalContext';
import { AppNotification } from '../../types/portal';
import { DashboardSectionKey, hasSectionAccess, ROLE_LABELS, sanitizeUrl } from '../../utils/security';
import { subscribeSwrUpdates } from '../../utils/swrCache';
import { SchoolLogoMark } from '../common/SchoolLogoMark';

interface SidebarItem {
  key: DashboardSectionKey;
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SIDEBAR_ITEMS: SidebarItem[] = [
  { key: 'overview', to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'bulletin_overview', to: '/dashboard/buletin', label: 'Buletin Sekolah', icon: Newspaper },
  { key: 'articles', to: '/dashboard/berita', label: 'Berita', icon: Newspaper },
  { key: 'categories', to: '/dashboard/kategori', label: 'Kategori', icon: FolderTree },
  { key: 'announcements', to: '/dashboard/pengumuman', label: 'Pengumuman', icon: Megaphone },
  { key: 'galleries', to: '/dashboard/galeri', label: 'Galeri', icon: Image },
  { key: 'bkk_overview', to: '/dashboard/bkk', label: 'BKK', icon: Briefcase },
  { key: 'companies', to: '/dashboard/perusahaan', label: 'Perusahaan', icon: Building2 },
  { key: 'jobs', to: '/dashboard/lowongan', label: 'Lowongan Kerja', icon: Briefcase },
  { key: 'applications', to: '/dashboard/lamaran', label: 'Lamaran Kerja', icon: FileCheck2 },
  { key: 'alumni_portal', to: '/dashboard/alumni-portal', label: 'Portal Alumni', icon: GraduationCap },
  { key: 'alumni_data', to: '/dashboard/alumni', label: 'Data Alumni', icon: UserCheck },
  { key: 'tracer_study', to: '/dashboard/tracer', label: 'Tracer Study', icon: ClipboardCheck },
  { key: 'reports', to: '/dashboard/laporan', label: 'Laporan', icon: BarChart3 },
  { key: 'users', to: '/dashboard/pengguna', label: 'Pengguna', icon: Users },
  { key: 'settings', to: '/dashboard/pengaturan', label: 'Pengaturan', icon: Settings },
  { key: 'backup', to: '/dashboard/backup', label: 'Backup Database', icon: DatabaseBackup },
  { key: 'logs', to: '/dashboard/log', label: 'Log Aktivitas', icon: Activity },
];

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { adapter, session, schoolSettings, darkMode, toggleDarkMode, logout, askConfirm, showToast } = usePortal();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [showPwd, setShowPwd] = useState({ current: false, next: false, confirm: false });
  const [savingPwd, setSavingPwd] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const loadNotif = () => {
      adapter.getNotifications().then((res) => {
        if (active && res.success && res.data) {
          setNotifications(res.data);
        }
      });
    };
    loadNotif();
    const unsub = subscribeSwrUpdates((key) => {
      if (key.startsWith('notifications:') || key.startsWith('snapshot:')) {
        loadNotif();
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [adapter, session?.user.id]);

  const role = session?.user.role;
  const visibleItems = SIDEBAR_ITEMS.filter((item) => hasSectionAccess(role, item.key));
  const currentMenu = SIDEBAR_ITEMS.find((i) => i.to === location.pathname) ?? visibleItems[0];
  const unreadCount = notifications.filter((n) => !n.dibaca).length;

  const handleLogout = () => {
    askConfirm({
      title: 'Konfirmasi Keluar Sesi',
      message: 'Apakah anda yakin ingin keluar?',
      confirmLabel: 'Ya, Keluar',
      danger: true,
      onConfirm: async () => {
        await logout();
        navigate('/login');
      },
    });
  };

  const openChangePasswordModal = () => {
    setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setShowPwd({ current: false, next: false, confirm: false });
    setPwdModalOpen(true);
    setSidebarOpen(false);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwdForm.newPassword.trim().length < 8) {
      showToast('Kata sandi baru minimal 8 karakter.', 'error');
      return;
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      showToast('Konfirmasi kata sandi baru tidak cocok.', 'error');
      return;
    }
    setSavingPwd(true);
    try {
      const res = await adapter.changeOwnPassword(pwdForm.currentPassword, pwdForm.newPassword);
      if (res.success) {
        showToast(res.message || 'Kata sandi Anda berhasil diperbarui.', 'success');
        setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
        setPwdModalOpen(false);
      } else {
        showToast(res.error || 'Gagal mengganti kata sandi.', 'error');
      }
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 shrink-0 bg-[#0F294A] text-slate-100 flex flex-col border-r border-slate-800 transition-transform duration-200 lg:translate-x-0 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <SchoolLogoMark
              logoUrl={schoolSettings.logoUrl}
              schoolName={schoolSettings.namaSekolah}
              accentColor="#1D4ED8"
              size="sm"
            />
            <span className="font-display font-semibold text-sm text-white truncate">
              {schoolSettings.namaSekolah}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.key}
                to={item.to}
                end={item.to === '/dashboard'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-white/15 text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={openChangePasswordModal}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 bg-white/5 hover:bg-white/10 transition-colors"
          >
            <KeyRound className="w-4 h-4 shrink-0" />
            <span>Ganti Kata Sandi</span>
          </button>
          <Link
            to="/"
            className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-200 bg-white/5 hover:bg-white/10 transition-colors"
          >
            <span>Lihat Website Publik</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-red-200 hover:bg-red-500/20 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar Sesi</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka sidebar"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 dark:text-slate-400 truncate">
              <span>Portal</span>
              <span className="mx-2">/</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {currentMenu?.label || 'Dashboard'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline-block text-xs text-slate-500 dark:text-slate-400">
              {APP_CONFIG.APP_MODE === 'MOCK' ? 'Mode Preview Simulasi' : 'Produksi'}
            </span>
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Ubah tema"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifikasi"
                className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EA580C] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-3 z-50">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">Notifikasi</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-600"
                    >
                      Tutup
                    </button>
                  </div>
                  <div className="mt-2 max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">Belum ada notifikasi.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={async () => {
                            await adapter.markNotificationRead(n.id);
                            setNotifications((prev) =>
                              prev.map((item) => (item.id === n.id ? { ...item, dibaca: true } : item))
                            );
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          className={`w-full text-left py-2.5 px-2 rounded hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${
                            n.dibaca ? 'opacity-65' : ''
                          }`}
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">{n.judul}</p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">{n.pesan}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {session && (
              <div className="pl-3 border-l border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
                {sanitizeUrl(session.user.avatarUrl) ? (
                  <img
                    src={sanitizeUrl(session.user.avatarUrl)}
                    alt={session.user.nama}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[#0F294A] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {session.user.nama.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="text-right hidden sm:block">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate max-w-[140px]">
                    {session.user.nama}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {ROLE_LABELS[session.user.role]}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openChangePasswordModal}
                  title="Ganti Kata Sandi"
                  aria-label="Ganti Kata Sandi"
                  className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Modal Ganti Kata Sandi Pengguna */}
      {pwdModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Ganti Kata Sandi"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-base flex items-center gap-2 text-slate-900 dark:text-white">
                <KeyRound className="w-4 h-4 text-[#2563EB]" /> Ganti Kata Sandi
              </h2>
              <button
                type="button"
                onClick={() => {
                  setPwdModalOpen(false);
                  setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
                }}
                aria-label="Tutup modal ganti kata sandi"
              >
                <X className="w-5 h-5 text-slate-400 hover:text-slate-600" />
              </button>
            </div>

            {session && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                <p className="font-semibold text-slate-900 dark:text-white">{session.user.nama}</p>
                <p className="text-slate-500 font-mono">{session.user.email}</p>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1">Kata Sandi Saat Ini *</label>
                <div className="relative">
                  <input
                    type={showPwd.current ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={pwdForm.currentPassword ?? ''}
                    onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                    placeholder="Masukkan kata sandi saat ini"
                    className="w-full pl-3 pr-10 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((p) => ({ ...p, current: !p.current }))}
                    aria-label="Tampilkan/sembunyikan kata sandi saat ini"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPwd.current ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Kata Sandi Baru (Min. 8 karakter) *</label>
                <div className="relative">
                  <input
                    type={showPwd.next ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={pwdForm.newPassword ?? ''}
                    onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                    placeholder="Minimal 8 karakter"
                    className="w-full pl-3 pr-10 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((p) => ({ ...p, next: !p.next }))}
                    aria-label="Tampilkan/sembunyikan kata sandi baru"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPwd.next ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Konfirmasi Kata Sandi Baru *</label>
                <div className="relative">
                  <input
                    type={showPwd.confirm ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={pwdForm.confirmPassword ?? ''}
                    onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                    placeholder="Ulangi kata sandi baru"
                    className="w-full pl-3 pr-10 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((p) => ({ ...p, confirm: !p.confirm }))}
                    aria-label="Tampilkan/sembunyikan konfirmasi kata sandi"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPwd.confirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {pwdForm.confirmPassword && pwdForm.newPassword !== pwdForm.confirmPassword && (
                  <p className="text-[11px] text-red-600 mt-1">Konfirmasi kata sandi tidak cocok.</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setPwdModalOpen(false);
                    setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingPwd}
                  className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69] disabled:opacity-50"
                >
                  {savingPwd ? 'Menyimpan...' : 'Simpan Kata Sandi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
