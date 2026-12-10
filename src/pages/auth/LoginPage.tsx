import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { APP_CONFIG } from '../../config/appConfig';
import { DEMO_ACCOUNTS } from '../../data/demoSeed';
import { SchoolLogoMark } from '../../components/common/SchoolLogoMark';
import { usePortal } from '../../context/PortalContext';

function getDefaultRouteForRole(role?: string): string {
  switch (role) {
    case 'ALUMNI':
      return '/dashboard/alumni-portal';
    case 'ADMIN_BKK':
    case 'PERUSAHAAN':
      return '/dashboard/bkk';
    case 'ADMIN_BULETIN':
    case 'EDITOR':
    case 'PENULIS':
      return '/dashboard/buletin';
    default:
      return '/dashboard';
  }
}

export function LoginPage() {
  const { login, schoolSettings } = usePortal();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await login(email, password);
    setLoading(false);
    if (res.success) {
      navigate(getDefaultRouteForRole(res.role));
    } else {
      setError(res.error || 'Login gagal.');
    }
  };

  const handleQuickFill = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Login Card */}
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <SchoolLogoMark
            logoUrl={schoolSettings.logoUrl}
            schoolName={schoolSettings.namaSekolah}
            accentColor={schoolSettings.warnaIdentitas}
            size="md"
          />
          <div>
            <h1 className="font-display text-xl font-bold text-[#0F294A] dark:text-white">
              Masuk Portal Terpadu
            </h1>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{schoolSettings.namaSekolah}</p>
            {schoolSettings.headline && (
              <p className="text-[11px] font-medium text-[#1E3A8A] dark:text-blue-300">{schoolSettings.headline}</p>
            )}
            {schoolSettings.tagline && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{schoolSettings.tagline}</p>
            )}
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Satu pintu masuk untuk Super Admin, Admin Utama, Admin Buletin, Editor, Penulis, Admin BKK &amp; Alumni, Guru, Siswa, Alumni, dan Perusahaan Mitra.
        </p>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Email Akun</label>
            <input
              type="email"
              required
              value={email ?? ''}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@sekolah.sch.id"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Kata Sandi</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password ?? ''}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className="w-full pl-3.5 pr-10 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                title={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-[#0F294A] hover:bg-[#173a67] transition-colors flex items-center justify-center gap-2"
          >
            <Lock className="w-4 h-4" />
            {loading ? 'Memverifikasi...' : 'Masuk ke Dashboard'}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>Belum punya akun alumni?</span>
          <Link to="/alumni" className="font-semibold text-[#2563EB] hover:underline">
            Registrasi Alumni →
          </Link>
        </div>
      </div>

      {/* Preview Mode Demo Accounts Panel */}
      {APP_CONFIG.APP_MODE === 'MOCK' && (
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-start gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <ShieldCheck className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                Akun Demo Pengujian Lokal (Hanya Mode Preview)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik salah satu peran untuk mengisi form login secara cepat dan menguji kontrol akses (RBAC). Kata sandi demo semua peran: <code className="font-mono font-semibold text-slate-800 dark:text-slate-200">DemoPassword123!</code>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.role}
                type="button"
                onClick={() => handleQuickFill(acc.email, acc.password)}
                className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#2563EB] hover:bg-blue-50/40 dark:hover:bg-slate-800 transition-colors space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-xs text-[#0F294A] dark:text-blue-300">{acc.label}</span>
                  <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                </div>
                <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">{acc.email}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{acc.deskripsi}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
