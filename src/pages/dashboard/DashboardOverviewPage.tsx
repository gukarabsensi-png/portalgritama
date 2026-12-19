import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  Briefcase,
  Building2,
  ClipboardCheck,
  GraduationCap,
  Newspaper,
  Trash2,
  Users,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { PortalDatabase, TracerStatistics } from '../../types/portal';
import { formatTanggalId, ROLE_LABELS } from '../../utils/security';
import { subscribeSwrUpdates } from '../../utils/swrCache';

export function DashboardOverviewPage() {
  const { adapter, session, schoolSettings, askConfirm, showToast, refreshSchoolSettings } = usePortal();
  const [db, setDb] = useState<PortalDatabase | null>(null);
  const [stats, setStats] = useState<TracerStatistics | null>(null);

  const loadOverview = useCallback(async () => {
    const sRes = await adapter.getDashboardSnapshot();
    if (sRes.success && sRes.data) {
      setDb(sRes.data);
      if (sRes.data.tracerStatistics) {
        setStats(sRes.data.tracerStatistics);
        return;
      }
    }
    const tRes = await adapter.getTracerStatistics();
    if (tRes.success && tRes.data) setStats(tRes.data);
  }, [adapter]);

  useEffect(() => {
    void loadOverview();
    return subscribeSwrUpdates((key) => {
      if (key.startsWith('snapshot:') || key.startsWith('tracerStats:')) {
        void loadOverview();
      }
    });
  }, [loadOverview]);

  const handleResetAllData = () => {
    askConfirm({
      title: 'Reset Semua Data Sistem',
      message:
        'Apakah Anda yakin ingin menghapus seluruh data operasional (berita, pengumuman, galeri, BKK, lowongan, alumni, tracer study, serta akun pengguna selain Super Admin)? Akun Super Admin tetap dipertahankan.',
      confirmLabel: 'Ya, RESET DATA',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.resetAllData();
        if (res.success) {
          await Promise.all([loadOverview(), refreshSchoolSettings()]);
          showToast(res.message || 'Seluruh data berhasil direset kecuali akun Super Admin.', 'success');
        } else {
          showToast(res.error || 'Gagal mereset data sistem.', 'error');
        }
      },
    });
  };

  if (!db || !stats) {
    return (
      <div className="space-y-6">
        <div className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const publishedNews = db.articles.filter((a) => a.status === 'Published').length;
  const pendingNews = db.articles.filter((a) => a.status === 'Menunggu persetujuan').length;
  const activeJobs = db.jobVacancies.filter((j) => j.status === 'Active').length;
  const pendingJobs = db.jobVacancies.filter((j) => j.status === 'Pending').length;

  return (
    <div className="space-y-8">
      {/* Header Welcome */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#2563EB] dark:text-blue-400">
            {schoolSettings.namaSekolah} · {session ? ROLE_LABELS[session.user.role] : ''}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
            Selamat Datang, {session?.user.nama}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Ringkasan operasional terintegrasi Buletin Sekolah, Bursa Kerja Khusus (BKK), dan Portal Alumni.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/dashboard/berita"
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
          >
            Kelola Berita
          </Link>
          <Link
            to="/dashboard/lowongan"
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800"
          >
            Kelola Lowongan
          </Link>
          <Link
            to="/dashboard/laporan"
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Laporan Tracer
          </Link>
          {session?.user.role === 'SUPER_ADMIN' && (
            <button
              type="button"
              onClick={handleResetAllData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              RESET DATA
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Berita Terbit</span>
            <Newspaper className="w-4 h-4 text-[#2563EB]" />
          </div>
          <p className="font-mono text-2xl font-bold mt-2 tabular-nums">{publishedNews}</p>
          <p className="text-xs text-slate-500 mt-1">{pendingNews} menunggu persetujuan editor</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Lowongan Aktif BKK</span>
            <Briefcase className="w-4 h-4 text-[#15803D]" />
          </div>
          <p className="font-mono text-2xl font-bold mt-2 tabular-nums text-[#15803D]">{activeJobs}</p>
          <p className="text-xs text-slate-500 mt-1">
            {pendingJobs} pending · {db.companies.length} mitra perusahaan
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Data Alumni Terpadu</span>
            <GraduationCap className="w-4 h-4 text-[#0F294A] dark:text-blue-300" />
          </div>
          <p className="font-mono text-2xl font-bold mt-2 tabular-nums">{stats.totalAlumni}</p>
          <p className="text-xs text-slate-500 mt-1">
            {stats.verifiedAlumni} terverifikasi · {stats.jobSeekingCount} mencari kerja
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Employment &amp; Response Rate</span>
            <ClipboardCheck className="w-4 h-4 text-[#EA580C]" />
          </div>
          <p className="font-mono text-2xl font-bold mt-2 tabular-nums">{stats.employmentRate}%</p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Response Rate: {stats.responseRate}% ({stats.filledTracerCount}/{stats.totalAlumni})
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-semibold text-base">Penyerapan Lulusan per Tahun</h2>
            <Link to="/dashboard/laporan" className="text-xs font-semibold text-[#2563EB] hover:underline">
              Analisis Lengkap →
            </Link>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.byYear}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="tahun" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="bekerja" name="Bekerja" fill="#15803D" radius={[4, 4, 0, 0]} />
                <Bar dataKey="kuliah" name="Kuliah" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="wirausaha" name="Wirausaha" fill="#0F294A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col">
          {(() => {
            const activeStatuses = stats.byStatus.filter((s) => s.value > 0);
            const totalStatusValue = activeStatuses.reduce((sum, s) => sum + s.value, 0);
            return (
              <>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className="font-display font-semibold text-base">Distribusi Status Alumni</h2>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    Total: {totalStatusValue}
                  </span>
                </div>
                {activeStatuses.length === 0 ? (
                  <div className="flex-1 min-h-56 flex items-center justify-center">
                    <p className="text-xs text-slate-400">Belum ada data status alumni.</p>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col justify-between gap-3">
                    <div className="relative h-48 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={activeStatuses}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={48}
                            outerRadius={76}
                            paddingAngle={2}
                            labelLine={false}
                            stroke="none"
                          >
                            {activeStatuses.map((entry) => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(value, name) => {
                              const num = Number(value) || 0;
                              const pct =
                                totalStatusValue > 0 ? ((num / totalStatusValue) * 100).toFixed(1) : '0.0';
                              return [`${num} alumni (${pct}%)`, String(name)];
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <span className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                          {totalStatusValue}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Alumni</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {activeStatuses.map((item) => {
                        const pct =
                          totalStatusValue > 0 ? ((item.value / totalStatusValue) * 100).toFixed(1) : '0.0';
                        return (
                          <div key={item.name} className="flex items-center justify-between gap-2 text-xs min-w-0">
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: item.color }}
                              />
                              <span className="truncate text-slate-700 dark:text-slate-300" title={item.name}>
                                {item.name}
                              </span>
                            </span>
                            <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                              {item.value}{' '}
                              <span className="font-normal text-slate-500 dark:text-slate-400">({pct}%)</span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </div>
      </div>

      {/* Recent Activity & Quick Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div
          className={`${
            session?.user.role === 'SUPER_ADMIN' ? 'lg:col-span-6' : 'lg:col-span-12'
          } bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4`}
        >
          {(() => {
            const visibleApps =
              session?.user.role === 'ALUMNI'
                ? db.jobApplications.filter(
                    (app) => Boolean(session.user.alumniId) && app.alumniId === session.user.alumniId
                  )
                : db.jobApplications;
            return (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-semibold text-base flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#15803D]" />{' '}
                    {session?.user.role === 'ALUMNI' ? 'Status Lamaran Kerja Saya' : 'Lamaran Kerja Terbaru'}
                  </h2>
                  <Link to="/dashboard/lamaran" className="text-xs text-[#2563EB] hover:underline">
                    {session?.user.role === 'ALUMNI' ? 'Lamaran Saya →' : 'Semua Lamaran →'}
                  </Link>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleApps.length === 0 ? (
                    <p className="py-4 text-xs text-slate-400">Belum ada lamaran kerja.</p>
                  ) : (
                    visibleApps.slice(0, 4).map((app) => (
                      <div key={app.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate">
                            {session?.user.role === 'ALUMNI' ? app.posisiDilamar : app.alumniNama}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {session?.user.role === 'ALUMNI'
                              ? `${app.namaPerusahaan} · ${formatTanggalId(app.tanggalPendaftaran)}`
                              : `${app.posisiDilamar} · ${app.namaPerusahaan}`}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-[#2563EB] shrink-0">{app.statusSeleksi}</span>
                      </div>
                    ))
                  )}
                </div>
              </>
            );
          })()}
        </div>

        {session?.user.role === 'SUPER_ADMIN' && (
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#2563EB]" /> Aktivitas Sistem Terbaru
              </h2>
              <Link to="/dashboard/log" className="text-xs text-[#2563EB] hover:underline">
                Audit Log →
              </Link>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {db.activityLogs.length === 0 ? (
                <p className="py-4 text-xs text-slate-400">Belum ada aktivitas sistem tercatat.</p>
              ) : (
                db.activityLogs.slice(0, 4).map((log) => (
                  <div key={log.id} className="py-3 space-y-0.5">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{log.userName}</span>
                      <span>{formatTanggalId(log.createdAt)}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{log.detail}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Quick Role Links (Super Admin Only) */}
      {session?.user.role === 'SUPER_ADMIN' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <Users className="w-4 h-4 text-[#0F294A] dark:text-blue-400" />
            <span>Butuh dokumentasi arsitektur Google Apps Script &amp; 28 sheet Spreadsheet?</span>
          </div>
          <Link
            to="/dashboard/backup"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline"
          >
            Lihat Skema Database &amp; Backup <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
