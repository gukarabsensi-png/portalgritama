import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  Calendar,
  Eye,
  FileText,
  GraduationCap,
  Megaphone,
  Star,
  TrendingUp,
} from 'lucide-react';
import { GENERATED_MEDIA_PATHS } from '../../config/appConfig';
import { SafeImage, SafeMedia } from '../../components/common/SafeImage';
import { usePortal } from '../../context/PortalContext';
import {
  Announcement,
  Article,
  CareerEvent,
  Category,
  Company,
  JobVacancy,
  TracerStatistics,
} from '../../types/portal';
import {
  formatTanggalId,
  generateSlug,
  getEffectiveJobStatus,
  isVideoMediaUrl,
  sanitizeUrl,
  stripHtml,
} from '../../utils/security';

import { subscribeSwrUpdates } from '../../utils/swrCache';

export function HomePage() {
  const { adapter, schoolSettings } = usePortal();
  const [articles, setArticles] = useState<Article[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [jobs, setJobs] = useState<JobVacancy[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [events, setEvents] = useState<CareerEvent[]>([]);
  const [stats, setStats] = useState<TracerStatistics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load(silent = false) {
      if (!silent) setLoading(true);
      const snapRes = await adapter.getDashboardSnapshot();
      if (!active) return;
      if (snapRes.success && snapRes.data) {
        const snap = snapRes.data;
        setArticles(
          snap.articles
            .filter((a) => a.status === 'Published')
            .sort((a, b) =>
              String(b.tanggalPublikasi || b.createdAt || '').localeCompare(
                String(a.tanggalPublikasi || a.createdAt || '')
              )
            )
        );
        setCategories(snap.categories);
        setAnnouncements(
          snap.announcements
            .filter((a) => a.status === 'Published')
            .sort((a, b) =>
              String(b.createdAt || b.tanggalMulai || '').localeCompare(
                String(a.createdAt || a.tanggalMulai || '')
              )
            )
        );
        setJobs(
          snap.jobVacancies.filter(
            (j) => j.status === 'Active' || j.status === 'Closed' || j.status === 'Expired'
          )
        );
        setCompanies(snap.companies);
        setEvents(snap.careerEvents);
        if (snap.tracerStatistics) {
          setStats(snap.tracerStatistics);
          setLoading(false);
          return;
        }
      }
      const statRes = await adapter.getTracerStatistics();
      if (!active) return;
      if (statRes.success && statRes.data) setStats(statRes.data);
      setLoading(false);
    }
    load();
    const unsub = subscribeSwrUpdates((key) => {
      if (key.startsWith('snapshot:') || key.startsWith('tracerStats:')) {
        void load(true);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [adapter]);

  const getCategoryName = (id: string) => categories.find((c) => c.id === id)?.nama || 'Buletin';

  const leadArticle =
    [...articles]
      .filter((a) => a.featured)
      .sort((a, b) =>
        String(b.updatedAt || b.tanggalPublikasi || '').localeCompare(
          String(a.updatedAt || a.tanggalPublikasi || '')
        )
      )[0] || articles[0];
  const latestArticles = articles.filter((a) => a.id !== leadArticle?.id).slice(0, 3);
  const popularArticles = [...articles].sort((a, b) => b.views - a.views).slice(0, 4);
  const achievementArticles = articles
    .filter((a) => a.tipe === 'Prestasi Siswa' || a.tipe === 'Prestasi Guru')
    .slice(0, 3);
  const activityArticles = articles.filter((a) => a.tipe === 'Kegiatan').slice(0, 2);

  return (
    <div className="space-y-16 pb-12">
      {/* 1. Editorial Hero Banner */}
      <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <p className="text-xs font-medium tracking-wider uppercase text-[#2563EB] dark:text-blue-400">
                Buletin Resmi · Bursa Kerja Khusus · Jejaring Alumni
              </p>
              <h1
                className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#0F294A] dark:text-white leading-[1.15]"
                style={{ textWrap: 'balance' }}
              >
                {schoolSettings.namaSekolah}
              </h1>
              <p className="text-base sm:text-xl font-semibold text-[#1E3A8A] dark:text-blue-300 leading-snug max-w-xl">
                {(schoolSettings.heroHeadline || '').trim() ||
                  'Menghubungkan Prestasi Akademik, Karir Industri & Jejaring Alumni'}
              </p>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                {(schoolSettings.heroTagline || '').trim() ||
                  'Pusat publikasi resmi sekolah, lowongan kerja BKK terverifikasi, serta pendataan Tracer Study lulusan secara terpadu.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/buletin"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white transition-colors"
                style={{ backgroundColor: schoolSettings.warnaIdentitas || '#0F294A' }}
              >
                Baca Buletin Sekolah
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/lowongan"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-950/50 text-[#15803D] dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
              >
                Lowongan Kerja BKK
              </Link>
              <Link
                to="/alumni"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Portal Alumni &amp; Tracer
              </Link>
            </div>

            {/* Key institutional snapshot adjacent to hero claim */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-slate-200 dark:border-slate-800">
              <div>
                <p className="font-mono text-2xl font-bold text-[#0F294A] dark:text-white tabular-nums">
                  {articles.length}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Publikasi Terbit</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-[#15803D] dark:text-emerald-400 tabular-nums">
                  {jobs.length}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Lowongan Aktif</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-[#2563EB] dark:text-blue-400 tabular-nums">
                  {companies.length}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Perusahaan Mitra</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-[#0F294A] dark:text-white tabular-nums">
                  {stats ? `${stats.employmentRate}%` : '—'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Keterserapan Kerja</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] lg:min-h-[380px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
              <SafeImage
                src={schoolSettings.bannerUrl || GENERATED_MEDIA_PATHS.heroCampus}
                alt={`Kampus ${schoolSettings.namaSekolah}`}
                fallbackTitle={schoolSettings.namaSekolah}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Important Announcements Strip */}
      {announcements.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 -mt-8">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#EA580C]" />
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  Pengumuman Resmi Sekolah &amp; BKK
                </h2>
              </div>
              <Link to="/pengumuman" className="text-xs font-semibold text-[#2563EB] hover:underline">
                Lihat semua pengumuman →
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
              {announcements.slice(0, 3).map((ann) => {
                const safePdfUrl = sanitizeUrl(ann.lampiranUrl);
                return (
                  <div key={ann.id} className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span
                        className={
                          ann.prioritas === 'Mendesak'
                            ? 'font-semibold text-[#EA580C]'
                            : ann.prioritas === 'Penting'
                            ? 'font-semibold text-[#2563EB]'
                            : 'font-medium text-slate-600 dark:text-slate-300'
                        }
                      >
                        {ann.prioritas}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTanggalId(ann.tanggalMulai)}</span>
                    </div>
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-white leading-snug">
                      {ann.judul}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {ann.isi}
                    </p>
                    {safePdfUrl && (
                      <a
                        href={safePdfUrl}
                        download={ann.lampiranNama || `${generateSlug(ann.judul) || 'lampiran'}.pdf`}
                        className="inline-flex items-center gap-1 pt-0.5 text-xs font-semibold text-[#2563EB] hover:underline"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        {ann.lampiranNama || 'Unduh Lampiran PDF'}
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 3. Editorial News Front-Page (Berita Utama + Terbaru + Populer) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex items-end justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Edisi Digital Buletin Sekolah
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F294A] dark:text-white mt-1">
              Berita Utama &amp; Liputan Terbaru
            </h2>
          </div>
          <Link to="/berita" className="text-sm font-semibold text-[#2563EB] hover:underline whitespace-nowrap">
            Semua Berita →
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 h-80 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="lg:col-span-5 h-80 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Lead Story */}
            {leadArticle && (
              <article className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
                {isVideoMediaUrl(leadArticle.gambarUtama) ? (
                  <div className="aspect-[16/10] overflow-hidden bg-slate-950">
                    <SafeMedia
                      src={leadArticle.gambarUtama}
                      alt={leadArticle.judul}
                      fallbackTitle={leadArticle.judul}
                      controls
                      autoPlay
                      muted
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <Link to={`/berita/${leadArticle.slug}`} className="block aspect-[16/10] overflow-hidden">
                    <SafeMedia
                      src={leadArticle.gambarUtama}
                      alt={leadArticle.judul}
                      fallbackTitle={leadArticle.judul}
                      className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                    />
                  </Link>
                )}
                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      {leadArticle.featured && (
                        <>
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                            <Star className="w-3.5 h-3.5 fill-current" />
                            Berita Utama
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="font-semibold text-[#2563EB] dark:text-blue-400">
                        {getCategoryName(leadArticle.categoryId)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{leadArticle.tipe}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTanggalId(leadArticle.tanggalPublikasi)}</span>
                    </div>
                    <Link to={`/berita/${leadArticle.slug}`}>
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white hover:text-[#2563EB] transition-colors leading-snug">
                        {leadArticle.judul}
                      </h3>
                    </Link>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {leadArticle.subjudul || stripHtml(leadArticle.isiBerita).slice(0, 160)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <span>Oleh {leadArticle.penulisNama}</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Eye className="w-3.5 h-3.5" /> {leadArticle.views.toLocaleString('id-ID')} dibaca
                    </span>
                  </div>
                </div>
              </article>
            )}

            {/* Berita Populer & Terbaru */}
            <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
                  Berita Populer
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {popularArticles.map((art, idx) => (
                    <Link
                      key={art.id}
                      to={`/berita/${art.slug}`}
                      className="flex items-start gap-3.5 py-3 first:pt-0 last:pb-0 group"
                    >
                      <span className="font-mono text-sm font-bold text-slate-400 tabular-nums mt-0.5">
                        0{idx + 1}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {getCategoryName(art.categoryId)} · {art.views.toLocaleString('id-ID')} kali dibaca
                        </p>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-[#2563EB] transition-colors line-clamp-2 leading-snug">
                          {art.judul}
                        </h4>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>

              <div className="bg-[#EFF6FF] dark:bg-slate-900 border border-blue-200/70 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#2563EB] dark:text-blue-400">Majalah Digital &amp; Galeri</p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                    Baca Buletin PDF Edisi Terbaru
                  </p>
                </div>
                <Link
                  to="/galeri"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67] whitespace-nowrap shrink-0"
                >
                  Buka Galeri
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Berita Terbaru Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {latestArticles.map((art) => (
            <article
              key={art.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
            >
              <Link to={`/berita/${art.slug}`} className="aspect-[4/3] overflow-hidden block">
                <SafeMedia
                  src={art.gambarUtama}
                  alt={art.judul}
                  fallbackTitle={art.judul}
                  className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                />
              </Link>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {getCategoryName(art.categoryId)} · {formatTanggalId(art.tanggalPublikasi)}
                  </p>
                  <Link to={`/berita/${art.slug}`}>
                    <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white hover:text-[#2563EB] line-clamp-2 leading-snug">
                      {art.judul}
                    </h3>
                  </Link>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {art.subjudul}
                  </p>
                </div>
                <p className="text-xs text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {art.penulisNama}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 4. Prestasi & Kegiatan Sekolah */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-[#EA580C]" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Prestasi Siswa &amp; Guru
              </h2>
            </div>
            <Link to="/prestasi" className="text-xs font-semibold text-[#2563EB] hover:underline">
              Lihat Semua →
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {achievementArticles.map((item) => (
              <Link
                key={item.id}
                to={`/berita/${item.slug}`}
                className="block py-4 first:pt-0 last:pb-0 group"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {item.tipe} · {formatTanggalId(item.tanggalPublikasi)}
                </p>
                <h3 className="font-semibold text-base text-slate-900 dark:text-white group-hover:text-[#2563EB] mt-1">
                  {item.judul}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">{item.subjudul}</p>
              </Link>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#2563EB]" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Kegiatan &amp; Agenda Karir
              </h2>
            </div>
            <Link to="/kegiatan" className="text-xs font-semibold text-[#2563EB] hover:underline">
              Semua Kegiatan →
            </Link>
          </div>
          <div className="space-y-4">
            {events.slice(0, 2).map((evt) => (
              <div key={evt.id} className="pb-4 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0">
                <p className="text-xs font-medium text-[#15803D] dark:text-emerald-400">
                  {evt.jenis} · {formatTanggalId(evt.tanggal)}
                </p>
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white mt-1">{evt.judul}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{evt.lokasi} · {evt.waktu}</p>
              </div>
            ))}
            {activityArticles.slice(0, 1).map((act) => (
              <Link
                key={act.id}
                to={`/berita/${act.slug}`}
                className="block pt-2 text-xs font-medium text-[#2563EB] hover:underline"
              >
                Liputan Kegiatan: {act.judul} →
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Bursa Kerja Khusus (BKK) & Perusahaan Mitra */}
      <section className="bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#15803D] dark:text-emerald-400">
                Bursa Kerja Khusus (BKK)
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
                Lowongan Kerja Terbaru Terverifikasi
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <Link
                to="/bkk"
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Portal BKK
              </Link>
              <Link
                to="/lowongan"
                className="px-4 py-2 text-sm font-semibold rounded-lg text-white bg-[#15803D] hover:bg-emerald-800"
              >
                Semua Lowongan
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {jobs.slice(0, 4).map((job) => {
              const isClosed = getEffectiveJobStatus(job) !== 'Active';
              return (
                <div
                  key={job.id}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-[#F8FAFC] dark:bg-slate-950 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-[#15803D] dark:text-emerald-400">
                        {job.jenisPekerjaan} · {job.lokasiKerja}
                      </p>
                      {isClosed && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900">
                          Ditutup
                        </span>
                      )}
                    </div>
                    <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white leading-snug">
                      {job.posisi}
                    </h3>
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{job.namaPerusahaan}</span>
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-slate-500">Batas {formatTanggalId(job.batasAkhir)}</span>
                    <Link to={`/lowongan?job=${job.id}`} className="font-semibold text-[#15803D] hover:underline">
                      {isClosed ? 'Detail →' : 'Detail & Lamar →'}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Partner Companies Strip */}
          <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-4">
              Perusahaan Mitra Industri Aktif
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {companies.slice(0, 4).map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-3"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#0F294A] text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                    {c.namaPerusahaan.replace(/^PT\s+|^CV\s+/i, '').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {c.namaPerusahaan}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {c.statusKemitraan} · {c.bidangUsaha}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Statistik Alumni & Tracer Study */}
      {stats && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="bg-[#0F294A] text-white rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-200">
                <GraduationCap className="w-4 h-4" />
                <span>Portal Alumni &amp; Tracer Study Terintegrasi</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold leading-snug">
                Pemantauan Keterserapan &amp; Karir Lulusan
              </h2>
              <p className="text-sm text-slate-200 leading-relaxed">
                Seluruh data alumni terhubung langsung dengan layanan penyaluran kerja BKK dan pelaporan Tracer Study nasional. Alumni yang kuliah atau berwirausaha tercatat pada jalur produktif masing-masing.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  to="/alumni"
                  className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-white text-[#0F294A] hover:bg-slate-100 transition-colors"
                >
                  Daftar / Isi Tracer Study
                </Link>
                <Link
                  to="/login"
                  className="px-4 py-2.5 rounded-lg text-sm font-medium border border-white/25 text-white hover:bg-white/10 transition-colors"
                >
                  Masuk Akun Alumni
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-white/10 border border-white/10">
                <p className="text-xs text-blue-200">Total Alumni Terdaftar</p>
                <p className="font-mono text-2xl font-bold mt-1 tabular-nums">{stats.totalAlumni}</p>
                <p className="text-[11px] text-slate-300 mt-1">Terverifikasi: {stats.verifiedAlumni}</p>
              </div>
              <div className="p-4 rounded-xl bg-white/10 border border-white/10">
                <p className="text-xs text-blue-200">Response Rate Tracer</p>
                <p className="font-mono text-2xl font-bold mt-1 tabular-nums">{stats.responseRate}%</p>
                <p className="text-[11px] text-slate-300 mt-1 tabular-nums">
                  {stats.filledTracerCount} / {stats.totalAlumni} alumni
                </p>
              </div>
              <div className="p-4 rounded-xl bg-white/10 border border-white/10">
                <p className="text-xs text-blue-200">Employment Rate</p>
                <p className="font-mono text-2xl font-bold mt-1 tabular-nums text-emerald-300">
                  {stats.employmentRate}%
                </p>
                <p className="text-[11px] text-slate-300 mt-1 tabular-nums">
                  {stats.workingCount} / {stats.trackedAlumniCount} terlacak
                </p>
              </div>
              <div className="p-4 rounded-xl bg-white/10 border border-white/10">
                <p className="text-xs text-blue-200">Bekerja di Industri</p>
                <p className="font-mono text-xl font-bold mt-1 tabular-nums">{stats.workingCount}</p>
              </div>
              <div className="p-4 rounded-xl bg-white/10 border border-white/10">
                <p className="text-xs text-blue-200">Melanjutkan Kuliah</p>
                <p className="font-mono text-xl font-bold mt-1 tabular-nums">{stats.studyingCount}</p>
              </div>
              <div className="p-4 rounded-xl bg-white/10 border border-white/10">
                <p className="text-xs text-blue-200">Berwirausaha</p>
                <p className="font-mono text-xl font-bold mt-1 tabular-nums">{stats.entrepreneurCount}</p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Quick Role Shortcut Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Briefcase className="w-5 h-5 text-[#2563EB] mt-0.5 shrink-0" />
            <div>
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Mitra Perusahaan atau Pengelola Sekolah?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Masuk ke dashboard terpadu untuk mengelola berita, memverifikasi lowongan, atau meninjau laporan Tracer Study.
              </p>
            </div>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#0F294A] text-white hover:bg-[#173a67] whitespace-nowrap shrink-0"
          >
            <TrendingUp className="w-4 h-4" />
            Masuk Dashboard
          </Link>
        </div>
      </section>
    </div>
  );
}
