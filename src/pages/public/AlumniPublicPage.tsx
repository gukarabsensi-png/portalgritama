import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, GraduationCap, UserPlus } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { TracerStatistics } from '../../types/portal';
import { subscribeSwrUpdates } from '../../utils/swrCache';

const JURUSAN_LIST = [
  'Rekayasa Perangkat Lunak',
  'Teknik Komputer dan Jaringan',
  'Teknik Elektronika Industri',
  'Teknik Pemesinan',
  'Akuntansi dan Keuangan Lembaga',
  'Bisnis Daring dan Pemasaran',
];

export function AlumniPublicPage() {
  const { adapter, session, schoolSettings, showToast } = usePortal();
  const [stats, setStats] = useState<TracerStatistics | null>(null);
  const [registeredMsg, setRegisteredMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const majorOptions =
    schoolSettings.kompetensiJurusan && schoolSettings.kompetensiJurusan.length > 0
      ? schoolSettings.kompetensiJurusan
      : JURUSAN_LIST;

  const [form, setForm] = useState({
    namaLengkap: '',
    nisn: '',
    nis: '',
    tahunLulus: new Date().getFullYear(),
    jurusan: majorOptions[0] || '',
    jenisKelamin: 'Laki-laki' as 'Laki-laki' | 'Perempuan',
    tempatLahir: '',
    tanggalLahir: '',
    email: '',
    nomorWhatsapp: '',
    alamat: '',
    password: '',
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      const snapRes = await adapter.getDashboardSnapshot();
      if (!active) return;
      if (snapRes.success && snapRes.data?.tracerStatistics) {
        setStats(snapRes.data.tracerStatistics);
        return;
      }
      const res = await adapter.getTracerStatistics();
      if (active && res.success && res.data) setStats(res.data);
    };
    void load();
    const unsub = subscribeSwrUpdates((key) => {
      if (key.startsWith('tracerStats:') || key.startsWith('snapshot:')) {
        void load();
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [adapter]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await adapter.registerAlumni(form);
    setSubmitting(false);
    if (res.success) {
      setRegisteredMsg(res.message || 'Registrasi berhasil. Menunggu verifikasi Admin BKK & Alumni.');
      showToast('Registrasi alumni berhasil dikirim.', 'success');
      setForm({
        namaLengkap: '',
        nisn: '',
        nis: '',
        tahunLulus: new Date().getFullYear(),
        jurusan: majorOptions[0] || '',
        jenisKelamin: 'Laki-laki',
        tempatLahir: '',
        tanggalLahir: '',
        email: '',
        nomorWhatsapp: '',
        alamat: '',
        password: '',
      });
    } else {
      showToast(res.error || 'Gagal mendaftar.', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <nav className="text-xs text-slate-500 flex items-center gap-2">
        <Link to="/" className="hover:text-[#0F294A]">Beranda</Link>
        <span>/</span>
        <span className="text-slate-900 dark:text-white font-medium">Portal Alumni &amp; Tracer Study</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Alumni Portal Info + Stats */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#0F294A] text-white rounded-2xl p-6 sm:p-8 space-y-4">
            <GraduationCap className="w-8 h-8 text-blue-200" />
            <h1 className="font-display text-2xl sm:text-3xl font-bold">Portal Alumni Terintegrasi</h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              Satu akun alumni menghubungkan profil kompetensi Anda dengan pengisian Tracer Study resmi sekolah dan peluang karir di Bursa Kerja Khusus (BKK).
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              {session?.user.role === 'ALUMNI' ? (
                <Link
                  to="/dashboard/alumni-portal"
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-white text-[#0F294A]"
                >
                  Buka Dashboard Alumni Saya
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-white text-[#0F294A]"
                >
                  Sudah Terdaftar? Masuk di Sini
                </Link>
              )}
            </div>
          </div>

          {stats && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Ringkasan Statistik Lulusan
              </h2>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-xs text-slate-500">Total Alumni</p>
                  <p className="font-mono text-xl font-bold tabular-nums">{stats.totalAlumni}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-xs text-slate-500">Response Rate</p>
                  <p className="font-mono text-xl font-bold tabular-nums text-[#2563EB]">{stats.responseRate}%</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-xs text-slate-500">Bekerja</p>
                  <p className="font-mono text-xl font-bold tabular-nums text-[#15803D]">{stats.workingCount}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-xs text-slate-500">Kuliah / Wirausaha</p>
                  <p className="font-mono text-xl font-bold tabular-nums">
                    {stats.studyingCount + stats.entrepreneurCount}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Alumni Registration Form */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
            <UserPlus className="w-5 h-5 text-[#2563EB]" />
            <div>
              <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                Formulir Registrasi Akun Alumni
              </h2>
              <p className="text-xs text-slate-500">
                Pendaftaran divalidasi terhadap duplikasi NISN/NIS/Email dan diverifikasi oleh Admin BKK &amp; Alumni.
              </p>
            </div>
          </div>

          {registeredMsg && (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-start gap-3 text-sm text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <p>{registeredMsg}</p>
            </div>
          )}

          <form onSubmit={handleRegister} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Nama Lengkap *</label>
              <input
                type="text"
                required
                value={form.namaLengkap ?? ''}
                onChange={(e) => setForm({ ...form, namaLengkap: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">NISN *</label>
              <input
                type="text"
                required
                value={form.nisn ?? ''}
                onChange={(e) => setForm({ ...form, nisn: e.target.value })}
                placeholder="10 digit NISN"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">NIS *</label>
              <input
                type="text"
                required
                value={form.nis ?? ''}
                onChange={(e) => setForm({ ...form, nis: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Tahun Lulus *</label>
              <input
                type="number"
                required
                min={2000}
                max={2035}
                value={Number.isFinite(form.tahunLulus) ? form.tahunLulus : ''}
                onChange={(e) => setForm({ ...form, tahunLulus: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Kompetensi Keahlian / Jurusan *</label>
              <select
                value={form.jurusan ?? ''}
                onChange={(e) => setForm({ ...form, jurusan: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {majorOptions.map((j) => (
                  <option key={j} value={j}>{j}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Jenis Kelamin *</label>
              <select
                value={form.jenisKelamin || 'Laki-laki'}
                onChange={(e) => setForm({ ...form, jenisKelamin: e.target.value as 'Laki-laki' | 'Perempuan' })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Nomor WhatsApp *</label>
              <input
                type="text"
                required
                value={form.nomorWhatsapp ?? ''}
                onChange={(e) => setForm({ ...form, nomorWhatsapp: e.target.value })}
                placeholder="628xxxxxxxxxx"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Tempat Lahir (Opsional)</label>
              <input
                type="text"
                value={form.tempatLahir ?? ''}
                onChange={(e) => setForm({ ...form, tempatLahir: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Tanggal Lahir (Opsional)</label>
              <input
                type="date"
                value={form.tanggalLahir ?? ''}
                onChange={(e) => setForm({ ...form, tanggalLahir: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Email Aktif *</label>
              <input
                type="email"
                required
                value={form.email ?? ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Kata Sandi (Min. 8 karakter) *</label>
              <input
                type="password"
                required
                minLength={8}
                value={form.password ?? ''}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Alamat Domisili *</label>
              <textarea
                rows={2}
                required
                value={form.alamat ?? ''}
                onChange={(e) => setForm({ ...form, alamat: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="sm:col-span-2 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-[#0F294A] hover:bg-[#173a67] transition-colors"
              >
                {submitting ? 'Memvalidasi & Mengirim...' : 'Daftar Akun Alumni'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
