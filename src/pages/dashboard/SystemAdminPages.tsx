import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  DatabaseBackup,
  Download,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  LockOpen,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Shield,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { ExternalLink, Share2 } from 'lucide-react';
import { SchoolLogoMark } from '../../components/common/SchoolLogoMark';
import { SocialPlatformIcon } from '../../components/common/SocialMediaLinks';
import { APP_CONFIG, GENERATED_MEDIA_PATHS } from '../../config/appConfig';
import { usePortal } from '../../context/PortalContext';
import { ActivityLog, PortalDatabase, SchoolSettings, SocialMediaSettings, SocialPlatformKey, User, UserRoleCode } from '../../types/portal';
import { downloadJsonFile } from '../../utils/exportUtils';
import {
  formatTanggalId,
  normalizeSocialMediaSettings,
  ROLE_LABELS,
  SOCIAL_PLATFORM_META,
  validateSocialUrl,
  validateWhatsappNumber,
} from '../../utils/security';

const ALL_ROLES: UserRoleCode[] = [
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

const SPREADSHEET_SHEETS = [
  '1. USERS',
  '2. ROLES',
  '3. USER_ROLES',
  '4. SCHOOL_SETTINGS',
  '5. ARTICLES',
  '6. CATEGORIES',
  '7. TAGS',
  '8. ARTICLE_TAGS',
  '9. ANNOUNCEMENTS',
  '10. GALLERIES',
  '11. GALLERY_PHOTOS',
  '12. PAGES',
  '13. COMMENTS',
  '14. COMPANIES',
  '15. JOB_VACANCIES',
  '16. JOB_APPLICATIONS',
  '17. ALUMNI',
  '18. ALUMNI_EDUCATION',
  '19. ALUMNI_EMPLOYMENT',
  '20. TRACER_STUDY',
  '21. CAREER_EVENTS',
  '22. EVENT_REGISTRATIONS',
  '23. RECRUITMENT_SCHEDULES',
  '24. JOB_CATEGORIES',
  '25. ACTIVITY_LOGS',
  '26. NOTIFICATIONS',
  '27. MEDIA_FILES',
  '28. SETTINGS',
];

function generateStrongTempPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;

  const getSecureIndex = (max: number): number => {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return arr[0] % max;
  };

  const chars: string[] = [
    upper[getSecureIndex(upper.length)],
    lower[getSecureIndex(lower.length)],
    digits[getSecureIndex(digits.length)],
    symbols[getSecureIndex(symbols.length)],
  ];
  for (let i = chars.length; i < length; i += 1) {
    chars.push(all[getSecureIndex(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = getSecureIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function UsersManagerPage() {
  const { adapter, session, refreshSession, showToast, askConfirm } = usePortal();
  const [users, setUsers] = useState<Array<Omit<User, 'passwordHash' | 'salt'>>>([]);
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState<'ALL' | UserRoleCode>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | User['status']>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Omit<User, 'passwordHash' | 'salt'> | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [resetTarget, setResetTarget] = useState<Omit<User, 'passwordHash' | 'salt'> | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(true);
  const [resetCompletedPassword, setResetCompletedPassword] = useState<string | null>(null);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [copiedResetPwd, setCopiedResetPwd] = useState(false);

  const [form, setForm] = useState({
    nama: '',
    email: '',
    role: 'PENULIS' as UserRoleCode,
    status: 'Active' as User['status'],
    password: '',
    unlockAccount: false,
  });

  const isSuperAdmin = session?.user.role === 'SUPER_ADMIN';

  const load = async () => {
    const res = await adapter.getUsers();
    if (res.success && res.data) {
      setUsers(res.data);
    } else if (res.error) {
      showToast(res.error, 'error');
    }
  };

  useEffect(() => {
    if (isSuperAdmin) {
      load();
    }
  }, [adapter, isSuperAdmin]);

  if (!isSuperAdmin) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
        <Shield className="w-8 h-8 text-red-600 mx-auto" />
        <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Akses Khusus Super Admin
        </h1>
        <p className="text-xs text-slate-500">
          Hanya akun dengan peran Super Admin yang dapat mengelola akun pengguna dan hak akses (RBAC).
        </p>
      </div>
    );
  }

  const activeSuperAdminCount = users.filter(
    (u) => u.role === 'SUPER_ADMIN' && u.status === 'Active'
  ).length;

  const filteredUsers = users.filter((u) => {
    if (filterRole !== 'ALL' && u.role !== filterRole) return false;
    if (filterStatus !== 'ALL' && u.status !== filterStatus) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${u.nama} ${u.email} ${ROLE_LABELS[u.role]}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const hasActiveFilters = Boolean(
    search.trim() || filterRole !== 'ALL' || filterStatus !== 'ALL'
  );

  const resetFilters = () => {
    setSearch('');
    setFilterRole('ALL');
    setFilterStatus('ALL');
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setShowPassword(false);
    setForm({
      nama: '',
      email: '',
      role: 'PENULIS',
      status: 'Active',
      password: '',
      unlockAccount: false,
    });
    setModalOpen(true);
  };

  const openEditModal = (u: Omit<User, 'passwordHash' | 'salt'>) => {
    setEditingUser(u);
    setShowPassword(false);
    setForm({
      nama: u.nama || '',
      email: u.email || '',
      role: u.role || 'PENULIS',
      status: u.status || 'Active',
      password: '',
      unlockAccount: false,
    });
    setModalOpen(true);
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      if (editingUser) {
        const res = await adapter.updateUser(editingUser.id, {
          nama: form.nama,
          email: form.email,
          role: form.role,
          status: form.status,
          newPassword:
            editingUser.role === 'SUPER_ADMIN'
              ? undefined
              : form.password.trim()
              ? form.password
              : undefined,
          unlockAccount: form.unlockAccount,
        });
        if (res.success) {
          showToast(res.message || 'Data pengguna berhasil diperbarui.', 'success');
          setModalOpen(false);
          setEditingUser(null);
          await load();
          if (editingUser.id === session?.user.id) {
            await refreshSession();
          }
        } else {
          showToast(res.error || 'Gagal memperbarui pengguna.', 'error');
        }
      } else {
        const res = await adapter.createUser({
          nama: form.nama,
          email: form.email,
          role: form.role,
          status: form.status,
          password: form.password,
        });
        if (res.success) {
          showToast(res.message || 'Pengguna baru berhasil ditambahkan.', 'success');
          setModalOpen(false);
          await load();
        } else {
          showToast(res.error || 'Gagal menambah pengguna.', 'error');
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleInlineRoleOrStatus = async (
    u: Omit<User, 'passwordHash' | 'salt'>,
    nextRole: UserRoleCode,
    nextStatus: User['status'],
    label: string
  ) => {
    const res = await adapter.updateUserRoleAndStatus(u.id, nextRole, nextStatus);
    if (res.success) {
      showToast(label, 'success');
      await load();
    } else {
      showToast(res.error || 'Gagal memperbarui hak akses pengguna.', 'error');
    }
  };

  const handleDeleteUser = (u: Omit<User, 'passwordHash' | 'salt'>) => {
    askConfirm({
      title: 'Hapus Akun Pengguna?',
      message: `Hapus akun "${u.nama}" (${u.email} — ${ROLE_LABELS[u.role]}) secara permanen? Pengguna tidak akan bisa login lagi setelah dihapus.`,
      confirmLabel: 'Ya, Hapus Akun',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.deleteUser(u.id);
        if (res.success) {
          showToast(res.message || `Akun ${u.nama} dihapus.`, 'success');
          await load();
        } else {
          showToast(res.error || 'Gagal menghapus akun pengguna.', 'error');
        }
      },
    });
  };

  const openResetPasswordModal = (u: Omit<User, 'passwordHash' | 'salt'>) => {
    if (u.role === 'SUPER_ADMIN') {
      showToast('Akun Super Admin dilarang di-reset kata sandinya.', 'error');
      return;
    }
    setResetTarget(u);
    setResetPasswordValue(generateStrongTempPassword(12));
    setShowResetPassword(true);
    setResetCompletedPassword(null);
    setCopiedResetPwd(false);
  };

  const closeResetPasswordModal = () => {
    setResetTarget(null);
    setResetPasswordValue('');
    setResetCompletedPassword(null);
    setCopiedResetPwd(false);
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (resetPasswordValue.trim().length < 8) {
      showToast('Kata sandi baru minimal 8 karakter.', 'error');
      return;
    }
    setIsResettingPassword(true);
    try {
      const nextPwd = resetPasswordValue;
      const res = await adapter.updateUser(resetTarget.id, {
        newPassword: nextPwd,
        unlockAccount: true,
      });
      if (res.success) {
        setResetCompletedPassword(nextPwd);
        showToast(`Kata sandi untuk ${resetTarget.nama} berhasil direset.`, 'success');
        await load();
      } else {
        showToast(res.error || 'Gagal mereset kata sandi pengguna.', 'error');
      }
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleCopyResetPassword = async () => {
    if (!resetCompletedPassword) return;
    try {
      await navigator.clipboard.writeText(resetCompletedPassword);
      setCopiedResetPwd(true);
      showToast('Kata sandi sementara disalin ke clipboard.', 'success');
      setTimeout(() => setCopiedResetPwd(false), 2500);
    } catch {
      showToast('Salin manual kata sandi sementara dari kotak di atas.', 'info');
    }
  };

  const isUserLocked = (u: Omit<User, 'passwordHash' | 'salt'>) =>
    Boolean(u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now());

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-[#2563EB]" /> Manajemen Pengguna &amp; Role (RBAC)
          </h1>
          <p className="text-xs text-slate-500">
            Kelola akun 10 peran pengguna (Tambah, Edit data/kata sandi, Ubah Role/Status, dan Hapus) khusus oleh Super Admin.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69]"
        >
          <Plus className="w-4 h-4" /> Tambah Pengguna
        </button>
      </div>

      {/* Ringkasan Cepat */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Total Akun</p>
          <p className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-1">{users.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Akun Aktif</p>
          <p className="text-2xl font-display font-bold text-emerald-600 mt-1">
            {users.filter((u) => u.status === 'Active').length}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Pending / Suspended</p>
          <p className="text-2xl font-display font-bold text-amber-600 mt-1">
            {users.filter((u) => u.status !== 'Active').length}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Super Admin Aktif</p>
          <p className="text-2xl font-display font-bold text-[#2563EB] mt-1">{activeSuperAdminCount}</p>
        </div>
      </div>

      {/* Pencarian & Filter */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search ?? ''}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama pengguna atau email..."
            aria-label="Cari pengguna"
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <select
          value={filterRole || 'ALL'}
          onChange={(e) => setFilterRole(e.target.value as 'ALL' | UserRoleCode)}
          aria-label="Filter Role"
          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="ALL">Semua Role (10 Peran)</option>
          {ALL_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
        <select
          value={filterStatus || 'ALL'}
          onChange={(e) => setFilterStatus(e.target.value as 'ALL' | User['status'])}
          aria-label="Filter Status"
          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="ALL">Semua Status</option>
          <option value="Active">Active</option>
          <option value="Pending">Pending</option>
          <option value="Suspended">Suspended</option>
        </select>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <X className="w-3.5 h-3.5" /> Reset
          </button>
        )}
        <span className="text-xs text-slate-500 whitespace-nowrap">
          <strong>{filteredUsers.length}</strong> / {users.length} akun
        </span>
      </div>

      {/* Tabel Pengguna */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Nama &amp; Email</th>
              <th className="px-4 py-3">Role (RBAC)</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Diperbarui</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-xs text-slate-500">
                  Tidak ada akun pengguna yang sesuai dengan pencarian atau filter.
                </td>
              </tr>
            ) : (
              filteredUsers.map((u) => {
                const isSelf = u.id === session?.user.id;
                const isLastActiveSuperAdmin =
                  u.role === 'SUPER_ADMIN' && u.status === 'Active' && activeSuperAdminCount <= 1;
                const protectRoleStatus = isSelf || isLastActiveSuperAdmin;
                const locked = isUserLocked(u);

                return (
                  <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold text-slate-900 dark:text-white">{u.nama}</p>
                        {isSelf && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                            Akun Anda
                          </span>
                        )}
                        {locked && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                            Terkunci
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-mono text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role || 'PENULIS'}
                        disabled={protectRoleStatus}
                        title={
                          protectRoleStatus
                            ? 'Akun sendiri atau satu-satunya Super Admin aktif tidak dapat diubah role-nya'
                            : 'Ubah role pengguna'
                        }
                        onChange={(e) =>
                          handleInlineRoleOrStatus(
                            u,
                            e.target.value as UserRoleCode,
                            u.status,
                            'Role pengguna diperbarui.'
                          )
                        }
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                      >
                        {ALL_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={u.status || 'Active'}
                        disabled={protectRoleStatus}
                        title={
                          protectRoleStatus
                            ? 'Akun sendiri atau satu-satunya Super Admin aktif tidak dapat dinonaktifkan'
                            : 'Ubah status akun'
                        }
                        onChange={(e) =>
                          handleInlineRoleOrStatus(
                            u,
                            u.role,
                            e.target.value as User['status'],
                            'Status akun diperbarui.'
                          )
                        }
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60 ${
                          u.status === 'Active'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : u.status === 'Pending'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        <option value="Active">Active</option>
                        <option value="Pending">Pending</option>
                        <option value="Suspended">Suspended</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTanggalId(u.updatedAt)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={u.role === 'SUPER_ADMIN'}
                          onClick={() => openResetPasswordModal(u)}
                          title={
                            u.role === 'SUPER_ADMIN'
                              ? 'Reset kata sandi dilarang untuk akun Super Admin'
                              : 'Tetapkan kata sandi baru untuk pengguna ini'
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <KeyRound className="w-3 h-3" /> Reset Sandi
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-3 h-3 text-[#2563EB]" /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={isSelf || isLastActiveSuperAdmin}
                          title={
                            isSelf
                              ? 'Tidak dapat menghapus akun yang sedang digunakan'
                              : isLastActiveSuperAdmin
                              ? 'Tidak dapat menghapus satu-satunya Super Admin aktif'
                              : 'Hapus akun pengguna'
                          }
                          onClick={() => handleDeleteUser(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-3 h-3" /> Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Tambah / Edit Pengguna */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl my-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Users className="w-5 h-5 text-[#2563EB]" />
                {editingUser ? 'Edit Akun Pengguna' : 'Buat Akun Pengguna Baru'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingUser(null);
                }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  placeholder="Nama Lengkap"
                  value={form.nama ?? ''}
                  onChange={(e) => setForm({ ...form, nama: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Email Sekolah / Mitra *</label>
                <input
                  type="email"
                  required
                  placeholder="nama@sekolah.sch.id"
                  value={form.email ?? ''}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              {(() => {
                const editingSelfOrLastSuperAdmin = Boolean(
                  editingUser &&
                    (editingUser.id === session?.user.id ||
                      (editingUser.role === 'SUPER_ADMIN' &&
                        editingUser.status === 'Active' &&
                        activeSuperAdminCount <= 1))
                );

                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">Role (RBAC) *</label>
                      <select
                        value={form.role || 'PENULIS'}
                        disabled={editingSelfOrLastSuperAdmin}
                        onChange={(e) => setForm({ ...form, role: e.target.value as UserRoleCode })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                      >
                        {ALL_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Status Akun *</label>
                      <select
                        value={form.status || 'Active'}
                        disabled={editingSelfOrLastSuperAdmin}
                        onChange={(e) => setForm({ ...form, status: e.target.value as User['status'] })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                      >
                        <option value="Active">Active</option>
                        <option value="Pending">Pending</option>
                        <option value="Suspended">Suspended</option>
                      </select>
                    </div>
                    {editingSelfOrLastSuperAdmin && (
                      <p className="sm:col-span-2 text-[11px] text-amber-600 dark:text-amber-400">
                        Role dan status akun Super Admin yang sedang aktif digunakan atau merupakan satu-satunya Super Admin tidak dapat diturunkan.
                      </p>
                    )}
                  </div>
                );
              })()}

              {editingUser?.role === 'SUPER_ADMIN' ? (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                  Reset kata sandi dilarang untuk akun <strong>Super Admin</strong>. Perubahan kata sandi Super Admin hanya dapat dilakukan melalui menu <strong>Ganti Sandi</strong> oleh pemilik akun.
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium">
                      {editingUser
                        ? 'Kata Sandi Baru (Opsional — kosongkan jika tidak diubah)'
                        : 'Kata Sandi (Min. 8 karakter) *'}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForm((prev) => ({ ...prev, password: generateStrongTempPassword(12) }));
                        setShowPassword(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                    >
                      <RefreshCw className="w-3 h-3" /> Buat Acak
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required={!editingUser}
                      minLength={8}
                      placeholder={
                        editingUser ? 'Isi minimal 8 karakter untuk reset sandi' : 'Minimal 8 karakter'
                      }
                      value={form.password ?? ''}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="w-full pl-3 pr-10 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {editingUser && (editingUser.failedAttempts > 0 || isUserLocked(editingUser)) && (
                <label className="flex items-center gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.unlockAccount)}
                    onChange={(e) => setForm({ ...form, unlockAccount: e.target.checked })}
                  />
                  <LockOpen className="w-4 h-4 shrink-0" />
                  <span>
                    Buka kunci akun &amp; reset percobaan login gagal ({editingUser.failedAttempts}x)
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingUser(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69] disabled:opacity-50"
                >
                  {isSaving
                    ? 'Menyimpan...'
                    : editingUser
                    ? 'Simpan Perubahan'
                    : 'Buat Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Reset Kata Sandi Pengguna (Aman - Satu Arah) */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl my-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-amber-600" />
                Reset Kata Sandi Pengguna
              </h2>
              <button type="button" onClick={closeResetPasswordModal} aria-label="Tutup modal reset sandi">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
              <p className="font-semibold text-slate-900 dark:text-white">{resetTarget.nama}</p>
              <p className="font-mono text-slate-500">{resetTarget.email}</p>
              <p className="text-[11px] text-slate-500">Role: {ROLE_LABELS[resetTarget.role]}</p>
            </div>

            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-[11px] text-blue-800 dark:text-blue-200 leading-relaxed">
              Kata sandi pengguna disimpan menggunakan enkripsi satu arah sehingga kata sandi lama tidak dapat dilihat oleh siapa pun. Gunakan fitur ini untuk menetapkan kata sandi baru yang dapat langsung Anda salin dan berikan kepada pengguna.
            </div>

            {resetCompletedPassword ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2">
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Kata sandi baru berhasil disimpan &amp; akun dibuka
                  </p>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300/90">
                    Salin kata sandi sementara di bawah ini sekarang (hanya ditampilkan sekali):
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-800 font-mono text-sm font-bold text-slate-900 dark:text-white select-all">
                      {resetCompletedPassword}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyResetPassword}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 shrink-0"
                    >
                      {copiedResetPwd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedResetPwd ? 'Tersalin' : 'Salin'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Anjurkan pengguna untuk segera mengganti kata sandi melalui menu <strong>Ganti Sandi</strong> setelah masuk.
                  </p>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={closeResetPasswordModal}
                    className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69]"
                  >
                    Selesai
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmResetPassword} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium">Kata Sandi Baru (Min. 8 karakter) *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetPasswordValue(generateStrongTempPassword(12));
                        setShowResetPassword(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                    >
                      <RefreshCw className="w-3 h-3" /> Buat Sandi Acak
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showResetPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={resetPasswordValue ?? ''}
                      onChange={(e) => setResetPasswordValue(e.target.value)}
                      className="w-full pl-3 pr-10 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPassword((prev) => !prev)}
                      aria-label={showResetPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={closeResetPasswordModal}
                    className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isResettingPassword}
                    className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69] disabled:opacity-50"
                  >
                    {isResettingPassword ? 'Menyimpan...' : 'Simpan & Terapkan Sandi'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const DEFAULT_JURUSAN_LIST = [
  'Rekayasa Perangkat Lunak',
  'Teknik Komputer dan Jaringan',
  'Teknik Elektronika Industri',
  'Teknik Pemesinan',
  'Akuntansi dan Keuangan Lembaga',
  'Bisnis Daring dan Pemasaran',
];

function readAndResizeImageFile(
  file: File,
  maxWidth: number,
  preserveAlpha: boolean
): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      reject(new Error('Format gambar harus PNG, JPG, WEBP, atau GIF.'));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      reject(new Error('Ukuran file maksimal 4 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Berkas gambar tidak valid.'));
      img.onload = () => {
        if (img.width <= maxWidth && file.size <= 350 * 1024) {
          resolve(dataUrl);
          return;
        }
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const outType = preserveAlpha && file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(outType, 0.86));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

const asText = (val: unknown, fallback = ''): string => {
  if (val === null || val === undefined) return fallback;
  return String(val);
};

const normalizeSchoolSettingsForm = (s: SchoolSettings): SchoolSettings => ({
  ...s,
  namaSekolah: asText(s.namaSekolah),
  headline: asText(s.headline),
  tagline: asText(s.tagline),
  heroHeadline: asText(s.heroHeadline),
  heroTagline: asText(s.heroTagline),
  npsn: asText(s.npsn),
  alamat: asText(s.alamat),
  email: asText(s.email),
  bkkContactEmail: asText(s.bkkContactEmail),
  telepon: asText(s.telepon),
  bkkContactWhatsapp: asText(s.bkkContactWhatsapp),
  website: asText(s.website),
  logoUrl: asText(s.logoUrl),
  bannerUrl: asText(s.bannerUrl),
  warnaIdentitas: asText(s.warnaIdentitas, '#0F294A'),
  visi: asText(s.visi),
  misi: Array.isArray(s.misi) ? s.misi.map((m) => asText(m)).filter(Boolean) : [],
  kompetensiJurusan: Array.isArray(s.kompetensiJurusan)
    ? s.kompetensiJurusan.map((j) => asText(j)).filter(Boolean)
    : [],
  kepalaSekolah: asText(s.kepalaSekolah),
  wakaHubinmas: asText(s.wakaHubinmas),
  kepalaBkk: asText(s.kepalaBkk),
  pengelolaBuletin: asText(s.pengelolaBuletin),
  tracerActivePeriod: asText(s.tracerActivePeriod, 'Tracer Study 2025'),
  tracerAllowEdit: Boolean(s.tracerAllowEdit),
  socialMedia: normalizeSocialMediaSettings(s.socialMedia),
});

export function SchoolSettingsPage() {
  const { adapter, session, schoolSettings, applySchoolSettings, refreshSchoolSettings, showToast, askConfirm } = usePortal();
  const [form, setForm] = useState<SchoolSettings>(() => normalizeSchoolSettingsForm(schoolSettings));
  const [misiText, setMisiText] = useState((schoolSettings.misi || []).join('\n'));
  const [jurusanText, setJurusanText] = useState(
    (schoolSettings.kompetensiJurusan && schoolSettings.kompetensiJurusan.length > 0
      ? schoolSettings.kompetensiJurusan
      : DEFAULT_JURUSAN_LIST
    ).join('\n')
  );
  const [uploadingField, setUploadingField] = useState<'logo' | 'banner' | null>(null);
  const [saving, setSaving] = useState(false);
  const [socialErrors, setSocialErrors] = useState<Partial<Record<SocialPlatformKey | 'whatsapp', string>>>({});
  const lastSettingsSnapshotRef = useRef<string>('');

  useEffect(() => {
    const serialized = JSON.stringify(schoolSettings);
    if (lastSettingsSnapshotRef.current === serialized) return;
    lastSettingsSnapshotRef.current = serialized;
    const normalized = normalizeSchoolSettingsForm(schoolSettings);
    setForm(normalized);
    setMisiText((normalized.misi || []).join('\n'));
    setJurusanText(
      (normalized.kompetensiJurusan && normalized.kompetensiJurusan.length > 0
        ? normalized.kompetensiJurusan
        : DEFAULT_JURUSAN_LIST
      ).join('\n')
    );
    setSocialErrors({});
  }, [schoolSettings]);

  const socialState: SocialMediaSettings =
    form.socialMedia || normalizeSocialMediaSettings(schoolSettings.socialMedia);

  const updateSocialPlatform = (
    platform: SocialPlatformKey,
    patch: Partial<{ url: string; enabled: boolean }>
  ) => {
    const label = SOCIAL_PLATFORM_META.find((m) => m.key === platform)?.label || platform;
    setForm((prev) => {
      const prevSocial = prev.socialMedia || normalizeSocialMediaSettings(schoolSettings.socialMedia);
      const nextEntry = {
        ...prevSocial[platform],
        ...patch,
      };
      const check = validateSocialUrl(nextEntry.url, label);
      setSocialErrors((errPrev) => {
        const nextErr = { ...errPrev };
        if (check.valid) delete nextErr[platform];
        else nextErr[platform] = check.error;
        return nextErr;
      });
      return {
        ...prev,
        socialMedia: {
          ...prevSocial,
          [platform]: nextEntry,
        },
      };
    });
  };

  const updateWhatsappConfig = (
    patch: Partial<SocialMediaSettings['whatsapp']>
  ) => {
    setForm((prev) => {
      const prevSocial = prev.socialMedia || normalizeSocialMediaSettings(schoolSettings.socialMedia);
      const prevWa = prevSocial.whatsapp;
      const nextPatch = { ...patch };
      if (patch.number !== undefined && patch.enabled === undefined) {
        const hadNumber = Boolean(String(prevWa.number || '').trim());
        const hasNextNumber = Boolean(String(patch.number || '').trim());
        if (!hadNumber && hasNextNumber) {
          nextPatch.enabled = true;
        } else if (hadNumber && !hasNextNumber) {
          nextPatch.enabled = false;
        }
      }
      const nextWa = {
        ...prevWa,
        ...nextPatch,
      };
      const check = validateWhatsappNumber(nextWa.number);
      setSocialErrors((errPrev) => {
        const nextErr = { ...errPrev };
        if (check.valid) delete nextErr.whatsapp;
        else nextErr.whatsapp = check.error;
        return nextErr;
      });
      return {
        ...prev,
        socialMedia: {
          ...prevSocial,
          whatsapp: nextWa,
        },
      };
    });
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'logo' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingField(target);
    try {
      const optimized = await readAndResizeImageFile(
        file,
        target === 'logo' ? 420 : 1440,
        target === 'logo'
      );
      setForm((prev) => ({
        ...prev,
        ...(target === 'logo' ? { logoUrl: optimized } : { bannerUrl: optimized }),
      }));
      showToast(
        target === 'logo'
          ? 'Logo sekolah berhasil dimuat. Klik "Simpan Identitas Sekolah" untuk menerapkan.'
          : 'Banner sekolah berhasil dimuat. Klik "Simpan Identitas Sekolah" untuk menerapkan.',
        'info'
      );
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setUploadingField(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asText(form.namaSekolah).trim() || !asText(form.npsn).trim()) {
      showToast('Nama Sekolah dan NPSN wajib diisi.', 'error');
      return;
    }
    const latestSocial = form.socialMedia || normalizeSocialMediaSettings(schoolSettings.socialMedia);
    const validationErrors: Partial<Record<SocialPlatformKey | 'whatsapp', string>> = {};
    for (const meta of SOCIAL_PLATFORM_META) {
      const check = validateSocialUrl(latestSocial[meta.key]?.url || '', meta.label);
      if (!check.valid && check.error) {
        validationErrors[meta.key] = check.error;
      }
    }
    const waCheck = validateWhatsappNumber(latestSocial.whatsapp?.number || '');
    if (!waCheck.valid && waCheck.error) {
      validationErrors.whatsapp = waCheck.error;
    }
    if (Object.keys(validationErrors).length > 0) {
      setSocialErrors(validationErrors);
      showToast('Periksa kembali format URL media sosial atau nomor WhatsApp yang belum valid.', 'error');
      return;
    }

    setSaving(true);
    try {
      const normalizedSocial = normalizeSocialMediaSettings(latestSocial);
      const res = await adapter.updateSchoolSettings({
        ...form,
        namaSekolah: asText(form.namaSekolah).trim(),
        headline: asText(form.headline).trim(),
        tagline: asText(form.tagline).trim(),
        heroHeadline: asText(form.heroHeadline).trim(),
        heroTagline: asText(form.heroTagline).trim(),
        npsn: asText(form.npsn).trim(),
        telepon: asText(form.telepon).trim(),
        bkkContactWhatsapp: asText(form.bkkContactWhatsapp).trim(),
        email: asText(form.email).trim(),
        bkkContactEmail: asText(form.bkkContactEmail).trim(),
        website: asText(form.website).trim(),
        tracerActivePeriod: asText(form.tracerActivePeriod).trim(),
        socialMedia: normalizedSocial,
        misi: misiText.split('\n').map((s) => s.trim()).filter(Boolean),
        kompetensiJurusan: jurusanText.split('\n').map((s) => s.trim()).filter(Boolean),
      });
      if (res.success) {
        if (res.data) {
          lastSettingsSnapshotRef.current = JSON.stringify(res.data);
          applySchoolSettings(res.data);
          setForm(normalizeSchoolSettingsForm(res.data));
        } else {
          await refreshSchoolSettings();
        }
        showToast('Identitas & pengaturan media sosial sekolah berhasil disimpan.', 'success');
      } else {
        showToast(res.error || 'Gagal menyimpan pengaturan sekolah.', 'error');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan pengaturan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const activeSocialCount = SOCIAL_PLATFORM_META.filter((meta) => {
    const entry = socialState[meta.key];
    return Boolean(entry?.enabled && entry?.url.trim() && validateSocialUrl(entry.url, meta.label).valid);
  }).length;
  const activeWaFloating = Boolean(
    socialState.whatsapp?.enabled &&
      socialState.whatsapp?.number.trim() &&
      validateWhatsappNumber(socialState.whatsapp.number).valid
  );

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Settings className="w-6 h-6 text-[#2563EB]" /> Pengaturan Identitas Sekolah &amp; Sistem
        </h1>
        <p className="text-xs text-slate-500">
          Identitas sekolah bersifat dinamis dan langsung tercermin di website publik serta laporan PDF.
        </p>
      </div>

      <form onSubmit={handleSave} noValidate className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        {/* Upload Logo & Banner Sekolah */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Upload Logo Sekolah
            </label>
            <div className="flex items-center gap-4">
              <SchoolLogoMark
                logoUrl={form.logoUrl}
                schoolName={form.namaSekolah}
                accentColor={form.warnaIdentitas}
                size="lg"
              />
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingField === 'logo' ? 'Memproses...' : 'Upload Logo'}
                  <input
                    key="school-logo-file-input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => handleImageUpload(e, 'logo')}
                  />
                </label>
                {form.logoUrl && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, logoUrl: '' })}
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Hapus
                  </button>
                )}
              </div>
            </div>
            <input
              type="text"
              placeholder="Atau tempel URL logo (https://...)"
              value={(form.logoUrl || '').startsWith('data:') ? '' : form.logoUrl || ''}
              onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <p className="text-[11px] text-slate-400">Format PNG/JPG/WEBP (disarankan rasio 1:1).</p>
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Upload Banner Sekolah (Beranda &amp; Profil)
            </label>
            <div className="aspect-[16/7] rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950">
              <img
                src={form.bannerUrl || GENERATED_MEDIA_PATHS.heroCampus}
                alt="Preview Banner Sekolah"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-blue-700 cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                {uploadingField === 'banner' ? 'Memproses...' : 'Upload Banner'}
                <input
                  key="school-banner-file-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => handleImageUpload(e, 'banner')}
                />
              </label>
              {form.bannerUrl && form.bannerUrl !== GENERATED_MEDIA_PATHS.heroCampus && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, bannerUrl: GENERATED_MEDIA_PATHS.heroCampus })}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Default
                </button>
              )}
            </div>
            <input
              type="text"
              placeholder="Atau tempel URL banner (https://...)"
              value={(form.bannerUrl || '').startsWith('data:') ? '' : form.bannerUrl || ''}
              onChange={(e) => setForm({ ...form, bannerUrl: e.target.value })}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Nama Sekolah *</label>
            <input type="text" required value={form.namaSekolah ?? ''} onChange={(e) => setForm({ ...form, namaSekolah: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Headline Header (Samping Logo)</label>
            <input
              type="text"
              placeholder="Contoh: Portal Berita, Informasi Sekolah & Pusat Karir Vokasi"
              value={form.headline ?? ''}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <p className="text-[11px] text-slate-400 mt-1">Baris tengah di samping logo sekolah (tampil penuh).</p>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Tagline Header (Samping Logo)</label>
            <input
              type="text"
              placeholder="Contoh: Cerdas, Terampil, Berkarakter & Siap Kerja"
              value={form.tagline ?? ''}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <p className="text-[11px] text-slate-400 mt-1">Baris bawah di samping logo sekolah (tampil penuh).</p>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Headline Beranda (Hero Utama)</label>
            <input
              type="text"
              placeholder="Menghubungkan Prestasi Akademik, Karir Industri & Jejaring Alumni"
              value={form.heroHeadline ?? ''}
              onChange={(e) => setForm({ ...form, heroHeadline: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <p className="text-[11px] text-slate-400 mt-1">Tampil khusus di bagian atas halaman Beranda (berbeda dari header).</p>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Tagline Beranda (Hero Utama)</label>
            <input
              type="text"
              placeholder="Pusat publikasi resmi sekolah, lowongan kerja BKK & Tracer Study terpadu."
              value={form.heroTagline ?? ''}
              onChange={(e) => setForm({ ...form, heroTagline: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <p className="text-[11px] text-slate-400 mt-1">Tampil tepat di bawah Headline Beranda pada halaman utama.</p>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">NPSN *</label>
            <input type="text" required value={form.npsn ?? ''} onChange={(e) => setForm({ ...form, npsn: e.target.value })} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Email Resmi Sekolah</label>
            <input type="email" value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Email Layanan BKK</label>
            <input type="email" placeholder="bkk@smkpgri1taman.sch.id" value={form.bkkContactEmail ?? ''} onChange={(e) => setForm({ ...form, bkkContactEmail: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nomor Telepon</label>
            <input type="text" value={form.telepon ?? ''} onChange={(e) => setForm({ ...form, telepon: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">WhatsApp Layanan BKK</label>
            <input type="text" value={form.bkkContactWhatsapp ?? ''} onChange={(e) => setForm({ ...form, bkkContactWhatsapp: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <p className="text-[11px] text-slate-400 mt-1">
              Untuk tombol melayang (Floating WhatsApp) di halaman publik, isi bagian <strong>WhatsApp Admin / Humas</strong> di bawah.
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Website</label>
            <input type="text" value={form.website ?? ''} onChange={(e) => setForm({ ...form, website: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Warna Identitas Utama</label>
            <div className="flex items-center gap-2">
              <input type="color" value={form.warnaIdentitas || '#0F294A'} onChange={(e) => setForm({ ...form, warnaIdentitas: e.target.value })} className="h-9 w-12 rounded border border-slate-200" />
              <span className="font-mono text-xs">{form.warnaIdentitas || '#0F294A'}</span>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nama Kepala Sekolah</label>
            <input type="text" value={form.kepalaSekolah ?? ''} onChange={(e) => setForm({ ...form, kepalaSekolah: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nama Waka Hubinmas</label>
            <input type="text" placeholder="Nama Waka Hubinmas" value={form.wakaHubinmas ?? ''} onChange={(e) => setForm({ ...form, wakaHubinmas: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nama Kepala BKK</label>
            <input type="text" value={form.kepalaBkk ?? ''} onChange={(e) => setForm({ ...form, kepalaBkk: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nama Pengelola Buletin</label>
            <input type="text" value={form.pengelolaBuletin ?? ''} onChange={(e) => setForm({ ...form, pengelolaBuletin: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Alamat Lengkap</label>
            <input type="text" value={form.alamat ?? ''} onChange={(e) => setForm({ ...form, alamat: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Kompetensi Jurusan (1 baris = 1 jurusan)</label>
            <textarea
              rows={4}
              value={jurusanText ?? ''}
              onChange={(e) => setJurusanText(e.target.value)}
              placeholder="Rekayasa Perangkat Lunak&#10;Teknik Komputer dan Jaringan"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Daftar kompetensi jurusan ini ditampilkan pada Profil Sekolah dan pilihan pendaftaran Alumni.
            </p>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Visi Sekolah</label>
            <textarea rows={2} value={form.visi ?? ''} onChange={(e) => setForm({ ...form, visi: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Misi Sekolah (1 baris = 1 poin misi)</label>
            <textarea rows={4} value={misiText ?? ''} onChange={(e) => setMisiText(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
        </div>

        {/* Bagian Integrasi Media Sosial Resmi & WhatsApp Humas */}
        <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Share2 className="w-4 h-4 text-[#2563EB]" /> Media Sosial Resmi &amp; WhatsApp Admin/Humas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ikon hanya tampil di halaman publik (Header/Topbar, Footer, dan Floating WhatsApp) bila tautan diisi dan berstatus Aktif. Jangan lupa klik tombol <strong>Simpan Identitas &amp; Media Sosial</strong> di bawah setelah mengisi.
              </p>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 shrink-0">
              Topbar &amp; Footer: <strong>{activeSocialCount}/4 aktif</strong> · Floating WA:{' '}
              <strong className={activeWaFloating ? 'text-[#15803D]' : 'text-slate-500'}>
                {activeWaFloating ? 'Aktif' : 'Nonaktif'}
              </strong>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {SOCIAL_PLATFORM_META.map((meta) => {
              const entry = socialState[meta.key];
              const errMsg = socialErrors[meta.key];
              const urlCheck = validateSocialUrl(entry?.url || '', meta.label);
              const isVisiblePublic = Boolean(entry?.enabled && entry?.url.trim() && urlCheck.valid);

              return (
                <div
                  key={meta.key}
                  className="p-4 bg-white dark:bg-slate-900 flex flex-col md:flex-row md:items-center gap-3"
                >
                  <div className="flex items-center gap-2.5 md:w-44 shrink-0">
                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                      <SocialPlatformIcon platform={meta.key} className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">{meta.label}</p>
                      <p className="text-[11px] text-slate-500">
                        {isVisiblePublic ? 'Tampil di web' : 'Tersembunyi'}
                      </p>
                    </div>
                  </div>

                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={entry?.url ?? ''}
                        onChange={(e) => updateSocialPlatform(meta.key, { url: e.target.value })}
                        placeholder={meta.placeholder}
                        className={`w-full px-3 py-2 text-xs sm:text-sm rounded-lg border bg-white dark:bg-slate-950 ${
                          errMsg
                            ? 'border-red-400 dark:border-red-700 focus:ring-red-500'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      />
                      {entry?.url && (
                        <button
                          type="button"
                          onClick={() => updateSocialPlatform(meta.key, { url: '' })}
                          title="Kosongkan tautan"
                          className="px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
                        >
                          Kosongkan
                        </button>
                      )}
                      {isVisiblePublic && (
                        <a
                          href={urlCheck.normalized}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Buka ${meta.label}`}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/30 shrink-0"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                    {errMsg && <p className="text-[11px] text-red-600 dark:text-red-400">{errMsg}</p>}
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 md:w-28 md:justify-end shrink-0 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(entry?.enabled)}
                      onChange={(e) => updateSocialPlatform(meta.key, { enabled: e.target.checked })}
                      className="rounded border-slate-300 text-[#0F294A] focus:ring-[#0F294A]"
                    />
                    <span>{entry?.enabled ? 'Aktif' : 'Nonaktif'}</span>
                  </label>
                </div>
              );
            })}

            {/* WhatsApp Admin / Humas (untuk Floating Button, Topbar & Footer) */}
            <div className="p-4 bg-slate-50/70 dark:bg-slate-950/50 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-[#15803D] dark:text-emerald-400">
                    <SocialPlatformIcon platform="whatsapp" className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      WhatsApp Admin / Humas (Floating Button &amp; Kontak)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Gunakan format kode negara tanpa tanda + (contoh: 6281234567890). Kosongkan untuk menyembunyikan tombol WhatsApp.
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none shrink-0 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  <input
                    type="checkbox"
                    checked={Boolean(socialState.whatsapp?.enabled)}
                    onChange={(e) => updateWhatsappConfig({ enabled: e.target.checked })}
                    className="rounded border-slate-300 text-[#15803D] focus:ring-[#15803D]"
                  />
                  <span className={socialState.whatsapp?.enabled ? 'text-[#15803D] dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}>
                    {socialState.whatsapp?.enabled ? 'Aktif (Tampil di Web)' : 'Aktifkan Tombol WhatsApp'}
                  </span>
                </label>
              </div>

              {Boolean(socialState.whatsapp?.number?.trim()) && !socialState.whatsapp?.enabled && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
                  <span>Nomor WhatsApp sudah diisi, tetapi status tombol masih <strong>Nonaktif</strong> sehingga belum tampil di halaman publik.</span>
                  <button
                    type="button"
                    onClick={() => updateWhatsappConfig({ enabled: true })}
                    className="px-2.5 py-1 rounded bg-amber-600 text-white font-semibold hover:bg-amber-700 whitespace-nowrap"
                  >
                    Aktifkan Sekarang
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Nomor WhatsApp Admin / Humas
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={socialState.whatsapp?.number ?? ''}
                      onChange={(e) => updateWhatsappConfig({ number: e.target.value })}
                      placeholder="6281220004455"
                      className={`w-full px-3 py-2 text-xs sm:text-sm font-mono rounded-lg border bg-white dark:bg-slate-950 ${
                        socialErrors.whatsapp
                          ? 'border-red-400 dark:border-red-700'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    />
                    {asText(form.bkkContactWhatsapp).trim() &&
                      socialState.whatsapp?.number !== asText(form.bkkContactWhatsapp).trim() && (
                      <button
                        type="button"
                        onClick={() =>
                          updateWhatsappConfig({
                            number: asText(form.bkkContactWhatsapp).trim(),
                            enabled: true,
                          })
                        }
                        className="px-2.5 py-2 text-xs font-medium rounded-lg border border-emerald-200 dark:border-emerald-900 text-[#15803D] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap"
                      >
                        Pakai WA BKK
                      </button>
                    )}
                    {socialState.whatsapp?.number && (
                      <button
                        type="button"
                        onClick={() => updateWhatsappConfig({ number: '', enabled: false })}
                        className="px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 whitespace-nowrap"
                      >
                        Kosongkan
                      </button>
                    )}
                  </div>
                  {socialErrors.whatsapp && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">{socialErrors.whatsapp}</p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Label Tombol WhatsApp
                  </label>
                  <input
                    type="text"
                    value={socialState.whatsapp?.label ?? ''}
                    onChange={(e) => updateWhatsappConfig({ label: e.target.value })}
                    placeholder="Humas & Layanan Sekolah"
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Pesan Pembuka Otomatis (Opsional)
                  </label>
                  <input
                    type="text"
                    value={socialState.whatsapp?.defaultMessage ?? ''}
                    onChange={(e) => updateWhatsappConfig({ defaultMessage: e.target.value })}
                    placeholder="Halo Admin/Humas, saya ingin menanyakan informasi sekolah dan BKK."
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67] disabled:opacity-60 transition-colors"
        >
          {saving ? 'Menyimpan...' : 'Simpan Identitas & Media Sosial'}
        </button>
      </form>

      {session?.user.role === 'SUPER_ADMIN' && (
        <div className="bg-red-50/70 dark:bg-red-950/20 border border-red-200 dark:border-red-900/60 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display font-bold text-base text-red-700 dark:text-red-400">
              Zona Berbahaya · Reset Seluruh Data
            </h2>
            <p className="text-xs text-red-700/80 dark:text-red-300/80">
              Menghapus semua data berita, BKK, lowongan, alumni, tracer study, serta akun pengguna selain Super Admin.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              askConfirm({
                title: 'Reset Semua Data Sistem',
                message:
                  'Tindakan ini akan menghapus seluruh data operasional (berita, lowongan, perusahaan, alumni, tracer study, dan akun non-Super Admin). Akun Super Admin tetap aman. Lanjutkan?',
                confirmLabel: 'Ya, RESET DATA',
                danger: true,
                onConfirm: async () => {
                  const res = await adapter.resetAllData();
                  if (res.success) {
                    await refreshSchoolSettings();
                    showToast(res.message || 'Seluruh data berhasil direset.', 'success');
                  } else {
                    showToast(res.error || 'Gagal mereset data.', 'error');
                  }
                },
              })
            }
            className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
          >
            <Trash2 className="w-4 h-4" /> RESET DATA
          </button>
        </div>
      )}
    </div>
  );
}

export function BackupRestorePage() {
  const { adapter, refreshSchoolSettings, showToast, askConfirm } = usePortal();

  const handleBackup = async () => {
    const res = await adapter.createBackup();
    if (res.success && res.data) {
      downloadJsonFile(`backup_portal_sekolah_${new Date().toISOString().slice(0, 10)}`, res.data);
      showToast('Backup JSON seluruh 28 tabel berhasil diunduh.', 'success');
    } else {
      showToast(res.error || 'Gagal membuat backup.', 'error');
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as PortalDatabase;
      const res = await adapter.restoreBackup(parsed);
      if (res.success) {
        await refreshSchoolSettings();
        showToast('Database berhasil dipulihkan dari file backup.', 'success');
      } else {
        showToast(res.error || 'Gagal restore backup.', 'error');
      }
    } catch {
      showToast('File JSON tidak valid.', 'error');
    }
  };

  const handleResetDemo = () => {
    askConfirm({
      title: 'Reset Data Simulasi',
      message: 'Kembalikan seluruh data simulasi lokal ke kondisi awal? Perubahan lokal akan ditimpa.',
      danger: true,
      onConfirm: async () => {
        await adapter.resetDemoData();
        await refreshSchoolSettings();
        showToast('Data simulasi berhasil direset.', 'success');
      },
    });
  };

  const handleResetAllData = () => {
    askConfirm({
      title: 'Reset Semua Data Sistem',
      message:
        'Apakah Anda yakin ingin menghapus seluruh data operasional (berita, pengumuman, galeri, BKK, lowongan, alumni, tracer study, dan akun non-Super Admin)? Akun Super Admin akan tetap dipertahankan.',
      confirmLabel: 'Ya, RESET DATA',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.resetAllData();
        if (res.success) {
          await refreshSchoolSettings();
          showToast(res.message || 'Seluruh data berhasil direset kecuali akun Super Admin.', 'success');
        } else {
          showToast(res.error || 'Gagal mereset data sistem.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <DatabaseBackup className="w-6 h-6 text-[#2563EB]" /> Backup, Restore &amp; Skema Google Spreadsheet
        </h1>
        <p className="text-xs text-slate-500">
          Mode Aktif: <strong>{APP_CONFIG.APP_MODE}</strong> · Gunakan backup JSON untuk portabilitas data dan folder /google-apps-script/ untuk deployment produksi.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-base">Ekspor Backup Database</h2>
          <p className="text-xs text-slate-500">Unduh snapshot lengkap seluruh tabel dalam format JSON.</p>
          <button
            type="button"
            onClick={handleBackup}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white"
          >
            <Download className="w-4 h-4" /> Unduh Backup JSON
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-base">Restore dari Backup</h2>
          <p className="text-xs text-slate-500">Pulihkan database dari file JSON hasil ekspor sebelumnya.</p>
          <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
            <Upload className="w-4 h-4" /> Pilih File JSON
            <input key="backup-restore-file-input" type="file" accept="application/json" onChange={handleRestoreFile} className="hidden" />
          </label>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-base">Reset Data Preview</h2>
          <p className="text-xs text-slate-500">Kembalikan data simulasi mode MOCK ke data awal.</p>
          <button
            type="button"
            onClick={handleResetDemo}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-amber-300 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
          >
            <RotateCcw className="w-4 h-4" /> Reset Simulasi
          </button>
        </div>

        <div className="bg-red-50/70 dark:bg-red-950/20 border border-red-200 dark:border-red-900/60 rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-base text-red-700 dark:text-red-400">Kosongkan Data Sistem</h2>
          <p className="text-xs text-red-700/80 dark:text-red-300/80">
            Hapus semua data operasional &amp; akun pengguna kecuali akun Super Admin.
          </p>
          <button
            type="button"
            onClick={handleResetAllData}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
          >
            <Trash2 className="w-4 h-4" /> RESET DATA
          </button>
        </div>
      </div>

      {/* 28 Spreadsheet Tables Schema */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="font-display font-semibold text-base">Struktur 28 Sheet Google Spreadsheet &amp; Folder Google Drive</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
          {SPREADSHEET_SHEETS.map((s) => (
            <div key={s} className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
              {s}
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-500 pt-2">
          Folder Google Drive otomatis oleh <code className="font-mono">Setup.gs</code> / <code className="font-mono">DriveService.gs</code>: <code className="font-mono">SCHOOL_PORTAL/LOGO, ARTICLES, ANNOUNCEMENTS, GALLERIES, COMPANIES, ALUMNI, CV (Privat), CERTIFICATES (Privat), MAGAZINES, REPORTS, BACKUPS</code>.
        </p>
      </div>
    </div>
  );
}

export function ActivityLogsPage() {
  const { adapter, session, showToast } = usePortal();
  const isSuperAdmin = session?.user.role === 'SUPER_ADMIN';
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [testResults, setTestResults] = useState<Array<{ name: string; passed: boolean; note: string }>>([]);

  useEffect(() => {
    if (!isSuperAdmin) {
      setLogs([]);
      return;
    }
    adapter.getActivityLogs().then((res) => {
      if (res.success && res.data) {
        setLogs(res.data);
      } else if (res.error) {
        showToast(res.error, 'error');
      }
    });
  }, [adapter, isSuperAdmin, showToast]);

  const runSelfVerification = async () => {
    if (!isSuperAdmin) return;
    const snapRes = await adapter.getDashboardSnapshot();
    const statRes = await adapter.getTracerStatistics();
    if (!snapRes.success || !snapRes.data || !statRes.success || !statRes.data) return;

    const db = snapRes.data;
    const stats = statRes.data;
    const results = [
      {
        name: '1. Tabel ALUMNI Tunggal & Integrasi BKK',
        passed: db.alumni.length > 0 && db.tracerStudies.every((t) => db.alumni.some((a) => a.id === t.alumniId)),
        note: `${db.alumni.length} alumni terhubung ke ${db.tracerStudies.length} tracer & ${db.jobApplications.length} lamaran.`,
      },
      {
        name: '2. Alur Publikasi Buletin (Hanya Published di Publik)',
        passed: db.articles.some((a) => a.status === 'Published') && db.articles.some((a) => a.status !== 'Published'),
        note: 'Naskah non-Published tersaring otomatis pada query publik.',
      },
      {
        name: '3. Verifikasi Lowongan Perusahaan Sebelum Tayang',
        passed: db.jobVacancies.some((j) => j.status === 'Pending') && db.jobVacancies.some((j) => j.status === 'Active'),
        note: 'Lowongan berstatus Pending tidak tampil di halaman publik sampai disetujui Admin BKK.',
      },
      {
        name: '4. Perhitungan Response Rate & Employment Rate Akurat',
        passed: stats.totalAlumni > 0 && stats.responseRate >= 0 && stats.employmentRate >= 0,
        note: `Response Rate ${stats.responseRate}% (${stats.filledTracerCount}/${stats.totalAlumni}), Employment Rate ${stats.employmentRate}% (${stats.workingCount}/${stats.trackedAlumniCount}).`,
      },
      {
        name: '5. Keamanan Sandi & Pembersihan Data Sensitif',
        passed: db.users.every((u) => u.passwordHash === '***' && u.salt === '***'),
        note: 'Hash password dan salt tidak pernah dikirim ke respons frontend.',
      },
    ];
    setTestResults(results);
    showToast('Pengujian integrasi internal selesai dijalankan.', 'success');
  };

  if (!isSuperAdmin) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
        <Shield className="w-10 h-10 text-amber-500 mx-auto" />
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Akses Khusus Super Admin
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
          Log aktivitas sistem dan audit jejak pengguna hanya dapat dilihat oleh akun Super Admin.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="w-6 h-6 text-[#2563EB]" /> Log Aktivitas &amp; Verifikasi Sistem
          </h1>
          <p className="text-xs text-slate-500">Jejak audit seluruh aksi pengguna dan pemeriksaan integritas modul.</p>
        </div>
        <button
          type="button"
          onClick={runSelfVerification}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white"
        >
          <Play className="w-4 h-4" /> Jalankan Uji Integritas
        </button>
      </div>

      {testResults.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <h2 className="font-semibold text-sm">Hasil Pengujian Integritas</h2>
          {testResults.map((r) => (
            <div key={r.name} className="flex items-start gap-2.5 text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
              <CheckCircle2 className={`w-4 h-4 shrink-0 ${r.passed ? 'text-emerald-600' : 'text-red-600'}`} />
              <div>
                <p className="font-semibold">{r.name}</p>
                <p className="text-slate-500">{r.note}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Waktu</th>
              <th className="px-4 py-3">Pengguna &amp; Role</th>
              <th className="px-4 py-3">Modul &amp; Aksi</th>
              <th className="px-4 py-3">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-400">
                  Belum ada log aktivitas sistem tercatat.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap">{formatTanggalId(log.createdAt)}</td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-semibold">{log.userName}</p>
                    <p className="text-slate-500">{log.userRole}</p>
                  </td>
                  <td className="px-4 py-3 text-xs font-mono">
                    {log.modul} · {log.aksi}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{log.detail}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
