import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileDown, Printer, X } from 'lucide-react';
import { SchoolLogoMark } from '../../components/common/SchoolLogoMark';
import { usePortal } from '../../context/PortalContext';
import { TracerFilterParams } from '../../services/dataAdapter';
import { Alumni, AlumniWorkStatus, Company, TracerStatistics, TracerStudy } from '../../types/portal';
import { attemptBrowserPrint, downloadTracerReportPdf, exportToExcel } from '../../utils/exportUtils';
import { formatTanggalId } from '../../utils/security';
import { subscribeSwrUpdates } from '../../utils/swrCache';

type ReportTab =
  | 'angkatan'
  | 'jurusan'
  | 'penyaluran'
  | 'perusahaan'
  | 'bekerja'
  | 'kuliah'
  | 'wirausaha'
  | 'belum_terlacak';

function normalizeCompanyKey(name?: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/\b(pt|cv|ud|tbk|persero)\.?\s*/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function ReportsAnalyticsPage() {
  const { adapter, schoolSettings, showToast } = usePortal();
  const [stats, setStats] = useState<TracerStatistics | null>(null);
  const [alumni, setAlumni] = useState<Alumni[]>([]);
  const [tracers, setTracers] = useState<TracerStudy[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [reportTab, setReportTab] = useState<ReportTab>('angkatan');
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [printBlocked, setPrintBlocked] = useState(false);

  const [filters, setFilters] = useState<TracerFilterParams>({
    tahunLulus: 'ALL',
    jurusan: 'ALL',
    status: 'ALL',
    perusahaan: 'ALL',
    periode: 'ALL',
  });

  const [defaultStats, setDefaultStats] = useState<TracerStatistics | null>(null);

  const isDefaultFilters =
    filters.tahunLulus === 'ALL' &&
    filters.jurusan === 'ALL' &&
    filters.status === 'ALL' &&
    filters.perusahaan === 'ALL' &&
    filters.periode === 'ALL';

  useEffect(() => {
    let active = true;
    const loadSnapshot = () => {
      adapter.getDashboardSnapshot().then((snapRes) => {
        if (!active || !snapRes.success || !snapRes.data) return;
        setAlumni(snapRes.data.alumni || []);
        setCompanies(snapRes.data.companies || []);
        setTracers(snapRes.data.tracerStudies || []);
        if (snapRes.data.tracerStatistics) {
          setDefaultStats(snapRes.data.tracerStatistics);
          if (isDefaultFilters) setStats(snapRes.data.tracerStatistics);
        } else if (isDefaultFilters) {
          adapter
            .getTracerStatistics({
              tahunLulus: 'ALL',
              jurusan: 'ALL',
              status: 'ALL',
              perusahaan: 'ALL',
              periode: 'ALL',
            })
            .then((statRes) => {
              if (active && statRes.success && statRes.data) {
                setDefaultStats(statRes.data);
                setStats(statRes.data);
              }
            });
        }
      });
    };
    loadSnapshot();
    const unsub = subscribeSwrUpdates((key) => {
      if (
        key.startsWith('snapshot:') ||
        key.startsWith('alumni:') ||
        key.startsWith('companies:') ||
        key.startsWith('tracers:')
      ) {
        loadSnapshot();
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [adapter, isDefaultFilters]);

  useEffect(() => {
    if (isDefaultFilters) {
      if (defaultStats) {
        setStats(defaultStats);
      }
      return;
    }
    let active = true;
    adapter.getTracerStatistics(filters).then((res) => {
      if (active && res.success && res.data) setStats(res.data);
    });
    return () => {
      active = false;
    };
  }, [adapter, filters, isDefaultFilters, defaultStats]);

  useEffect(() => {
    document.body.classList.toggle('print-modal-active', printPreviewOpen);
    return () => {
      document.body.classList.remove('print-modal-active');
    };
  }, [printPreviewOpen]);

  const years = Array.from(new Set(alumni.map((a) => a.tahunLulus))).sort((a, b) => b - a);
  const majors = Array.from(new Set(alumni.map((a) => a.jurusan)));
  const periodeOptions = Array.from(
    new Set([
      schoolSettings.tracerActivePeriod || 'Tracer Study 2025',
      ...tracers.map((t) => t.periode).filter(Boolean),
    ])
  ).sort((a, b) => b.localeCompare(a));

  const activePeriod = schoolSettings.tracerActivePeriod || String(new Date().getFullYear());
  const hasPeriodFilter = Boolean(filters.periode && filters.periode !== 'ALL');
  const latestTracerByAlumni = new Map<string, TracerStudy>();
  const periodTracerByAlumni = new Map<string, TracerStudy>();
  tracers.forEach((t) => {
    const tTime = t.updatedAt || t.submittedAt || '';
    const prevAll = latestTracerByAlumni.get(t.alumniId);
    const prevAllTime = prevAll ? prevAll.updatedAt || prevAll.submittedAt || '' : '';
    if (!prevAll || tTime > prevAllTime) {
      latestTracerByAlumni.set(t.alumniId, t);
    }
    if (hasPeriodFilter && t.periode === filters.periode) {
      const prevP = periodTracerByAlumni.get(t.alumniId);
      const prevPTime = prevP ? prevP.updatedAt || prevP.submittedAt || '' : '';
      if (!prevP || tTime > prevPTime) {
        periodTracerByAlumni.set(t.alumniId, t);
      }
    }
  });

  const resolveEffectiveAlumniInfo = (a: Alumni): {
    status?: AlumniWorkStatus;
    instansi?: string;
    detail?: string;
    companyId?: string;
  } => {
    const matchedTracer = hasPeriodFilter
      ? periodTracerByAlumni.get(a.id)
      : latestTracerByAlumni.get(a.id);

    if (hasPeriodFilter && !matchedTracer && filters.periode !== activePeriod) {
      return { status: undefined, instansi: undefined, detail: undefined, companyId: undefined };
    }

    const status = hasPeriodFilter
      ? matchedTracer?.statusSetelahLulus || a.statusPekerjaanSaatIni
      : a.statusPekerjaanSaatIni || matchedTracer?.statusSetelahLulus;
    const instansi =
      a.perusahaanSaatIni ||
      matchedTracer?.namaPerusahaan ||
      matchedTracer?.namaPerguruanTinggi ||
      matchedTracer?.jenisUsaha;
    const detail = a.jabatanSaatIni || matchedTracer?.jabatan || matchedTracer?.programStudi;

    return {
      status,
      instansi: status === 'Melanjutkan pendidikan' ? matchedTracer?.namaPerguruanTinggi || instansi : instansi,
      detail: status === 'Melanjutkan pendidikan' ? matchedTracer?.programStudi || detail : detail,
      companyId: a.companyIdSaatIni || matchedTracer?.companyId,
    };
  };

  const companyByNorm = new Map(companies.map((c) => [normalizeCompanyKey(c.namaPerusahaan), c]));
  const companyFilterMap = new Map<string, string>();
  companies.forEach((c) => {
    const key = normalizeCompanyKey(c.namaPerusahaan);
    if (key && !companyFilterMap.has(key)) {
      companyFilterMap.set(key, c.namaPerusahaan);
    }
  });
  alumni
    .filter((a) => a.statusPekerjaanSaatIni === 'Bekerja' && a.perusahaanSaatIni && a.perusahaanSaatIni.trim() !== '-')
    .forEach((a) => {
      const name = a.perusahaanSaatIni!.trim();
      const key = normalizeCompanyKey(name);
      if (key && !companyFilterMap.has(key)) {
        companyFilterMap.set(key, name);
      }
    });
  const companyFilterOptions = Array.from(companyFilterMap.values()).sort((a, b) => a.localeCompare(b));

  const filterCompanyNorm =
    filters.perusahaan && filters.perusahaan !== 'ALL' ? normalizeCompanyKey(filters.perusahaan) : '';
  const filterCompanyObj = filterCompanyNorm ? companyByNorm.get(filterCompanyNorm) : undefined;

  const filteredAlumniRows = alumni
    .map((a) => ({ alumni: a, effective: resolveEffectiveAlumniInfo(a) }))
    .filter(({ alumni: a, effective }) => {
      if (filters.tahunLulus !== 'ALL' && a.tahunLulus !== filters.tahunLulus) return false;
      if (filters.jurusan !== 'ALL' && a.jurusan !== filters.jurusan) return false;
      if (filters.status !== 'ALL' && (effective.status || 'Belum terlacak') !== filters.status) return false;
      if (filterCompanyNorm) {
        const matchesId = Boolean(filterCompanyObj && effective.companyId === filterCompanyObj.id);
        const matchesName = normalizeCompanyKey(effective.instansi) === filterCompanyNorm;
        if (!matchesId && !matchesName) return false;
      }

      if (reportTab === 'bekerja') return effective.status === 'Bekerja';
      if (reportTab === 'kuliah') return effective.status === 'Melanjutkan pendidikan';
      if (reportTab === 'wirausaha') return effective.status === 'Berwirausaha';
      if (reportTab === 'belum_terlacak') return !effective.status;
      return true;
    })
    .map(({ alumni: a, effective }) => ({
      ...a,
      statusPekerjaanSaatIni: effective.status,
      perusahaanSaatIni: effective.instansi,
      jabatanSaatIni: effective.detail,
    }));

  const companyReportRows = (stats?.byCompany || []).map((item) => {
    const matched = companyByNorm.get(normalizeCompanyKey(item.perusahaan));
    return {
      id: matched?.id || item.perusahaan,
      namaPerusahaan: item.perusahaan,
      bidangUsaha: matched?.bidangUsaha || 'Penyaluran / Data Alumni',
      statusKemitraan: matched?.statusKemitraan || 'Terdata dari Alumni',
      jumlah: item.jumlah,
    };
  });

  const top10Companies = (stats?.byCompany || [])
    .filter((c) => c.jumlah > 0)
    .slice(0, 10);

  const handleExportExcel = () => {
    if (!stats) return;
    if (reportTab === 'angkatan') {
      exportToExcel(
        'Laporan_Tracer_Per_Angkatan',
        'Per Angkatan',
        ['Tahun Lulus', 'Bekerja', 'Kuliah', 'Wirausaha', 'Mencari/Belum', 'Total Alumni'],
        stats.byYear.map((y) => [y.tahun, y.bekerja, y.kuliah, y.wirausaha, y.mencari, y.total])
      );
    } else if (reportTab === 'jurusan') {
      exportToExcel(
        'Laporan_Tracer_Per_Jurusan',
        'Per Jurusan',
        ['Jurusan', 'Bekerja', 'Kuliah', 'Wirausaha', 'Mencari Kerja', 'Belum Terlacak'],
        stats.byMajor.map((m) => [m.jurusan, m.bekerja, m.kuliah, m.wirausaha, m.mencari, m.belumTerlacak])
      );
    } else if (reportTab === 'perusahaan') {
      exportToExcel(
        'Laporan_Perusahaan_Mitra',
        'Perusahaan Mitra',
        ['Perusahaan', 'Bidang Usaha', 'Status Kemitraan', 'Alumni Bekerja'],
        companyReportRows.map((c) => [
          c.namaPerusahaan,
          c.bidangUsaha,
          c.statusKemitraan,
          c.jumlah,
        ])
      );
    } else {
      exportToExcel(
        `Laporan_Alumni_${reportTab}`,
        'Data Alumni',
        ['ID Alumni', 'Nama Lengkap', 'NISN', 'Tahun Lulus', 'Jurusan', 'Status', 'Instansi/Kampus', 'Jabatan'],
        filteredAlumniRows.map((a) => [
          a.id,
          a.namaLengkap,
          a.nisn,
          a.tahunLulus,
          a.jurusan,
          a.statusPekerjaanSaatIni || 'Belum terlacak',
          a.perusahaanSaatIni || '-',
          a.jabatanSaatIni || '-',
        ])
      );
    }
  };

  const handleOpenPrintPreview = () => {
    setPrintBlocked(false);
    setPrintPreviewOpen(true);
  };

  const handleTriggerNativePrint = async () => {
    const ok = await attemptBrowserPrint();
    if (!ok) {
      setPrintBlocked(true);
      showToast(
        'Dialog cetak browser diblokir oleh mode preview tersemat. Gunakan tombol "Unduh Dokumen Cetak (.pdf)".',
        'info'
      );
    }
  };

  const handleDownloadPdf = async () => {
    if (!stats) return;
    const todayStr = formatTanggalId(new Date().toISOString().slice(0, 10));

    const activeSectionTitle = `Rekapitulasi Data Laporan (${reportTab.replace('_', ' ').toUpperCase()})`;
    let activeTableHeaders: string[] = [];
    let activeTableRows: Array<Array<string | number>> = [];

    if (reportTab === 'angkatan') {
      activeTableHeaders = ['Tahun Lulus', 'Bekerja', 'Kuliah', 'Wirausaha', 'Mencari Kerja', 'Total'];
      activeTableRows = stats.byYear.map((y) => [y.tahun, y.bekerja, y.kuliah, y.wirausaha, y.mencari, y.total]);
    } else if (reportTab === 'jurusan') {
      activeTableHeaders = ['Kompetensi Keahlian', 'Bekerja', 'Kuliah', 'Wirausaha', 'Mencari Kerja', 'Belum Terlacak'];
      activeTableRows = stats.byMajor.map((m) => [
        m.jurusan,
        m.bekerja,
        m.kuliah,
        m.wirausaha,
        m.mencari,
        m.belumTerlacak,
      ]);
    } else if (reportTab === 'perusahaan') {
      activeTableHeaders = ['Perusahaan Mitra', 'Bidang Usaha', 'Status Kemitraan', 'Alumni Bekerja'];
      activeTableRows = companyReportRows.map((c) => [
        c.namaPerusahaan,
        c.bidangUsaha,
        c.statusKemitraan,
        c.jumlah,
      ]);
    } else {
      activeTableHeaders = ['Nama Alumni', 'Tahun & Jurusan', 'Status', 'Instansi / Kampus / Usaha'];
      activeTableRows = filteredAlumniRows.map((a) => [
        a.namaLengkap,
        `${a.tahunLulus} · ${a.jurusan}`,
        a.statusPekerjaanSaatIni || 'Belum terlacak',
        a.perusahaanSaatIni
          ? `${a.perusahaanSaatIni}${a.jabatanSaatIni ? ` · ${a.jabatanSaatIni}` : ''}`
          : '-',
      ]);
    }

    await downloadTracerReportPdf({
      filename: `Laporan_Tracer_Study_${new Date().toISOString().slice(0, 10)}`,
      school: {
        namaSekolah: schoolSettings.namaSekolah,
        npsn: schoolSettings.npsn,
        logoUrl: schoolSettings.logoUrl,
        alamat: schoolSettings.alamat,
        email: schoolSettings.email,
        telepon: schoolSettings.telepon,
        website: schoolSettings.website,
        kepalaSekolah: schoolSettings.kepalaSekolah,
        wakaHubinmas: schoolSettings.wakaHubinmas,
        kepalaBkk: schoolSettings.kepalaBkk,
      },
      printedDate: todayStr,
      filterSummary: `Filter Tahun: ${filters.tahunLulus} · Jurusan: ${filters.jurusan} · Periode: ${filters.periode}`,
      kpis: [
        {
          label: 'Total Alumni',
          value: String(stats.totalAlumni),
          sub: `Terverifikasi: ${stats.verifiedAlumni}`,
        },
        {
          label: 'Mengisi Tracer',
          value: String(stats.filledTracerCount),
          sub: `Response: ${stats.responseRate}%`,
        },
        {
          label: 'Alumni Bekerja',
          value: String(stats.workingCount),
          sub: `Employment: ${stats.employmentRate}%`,
        },
        {
          label: 'Kuliah & Wirausaha',
          value: String(stats.studyingCount + stats.entrepreneurCount),
          sub: `Kuliah ${stats.studyingCount} · Usaha ${stats.entrepreneurCount}`,
        },
        {
          label: 'Mencari / Belum',
          value: String(stats.jobSeekingCount + stats.untrackedCount),
          sub: `Cari ${stats.jobSeekingCount} · Belum ${stats.untrackedCount}`,
        },
      ],
      linearityRows: stats.linearityByMajor.map((m) => [
        m.jurusan,
        m.sesuai,
        m.tidakSesuai,
      ]),
      companyRows: top10Companies.map((c) => [c.perusahaan, c.jumlah]),
      activeSectionTitle,
      activeTableHeaders,
      activeTableRows,
    });
    showToast('Dokumen laporan berformat PDF (.pdf) berhasil diunduh.', 'success');
  };

  if (!stats) return <div className="text-sm text-slate-500">Menghitung statistik Tracer Study...</div>;

  return (
    <div className="space-y-8">
      {/* Header & Print/Export Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">{schoolSettings.namaSekolah}</p>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Dashboard Laporan Tracer Study &amp; Penyaluran Lulusan
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Alumni yang melanjutkan pendidikan atau berwirausaha tidak dikategorikan sebagai pengangguran.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800"
          >
            <Download className="w-4 h-4" /> Ekspor Excel (.xls)
          </button>
          <button
            type="button"
            onClick={handleOpenPrintPreview}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
          >
            <Printer className="w-4 h-4" /> Cetak PDF / Print-Friendly
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 no-print">
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Tahun Kelulusan</label>
          <select
            value={filters.tahunLulus ?? 'ALL'}
            onChange={(e) =>
              setFilters({ ...filters, tahunLulus: e.target.value === 'ALL' ? 'ALL' : Number(e.target.value) })
            }
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">Semua Tahun</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Jurusan</label>
          <select
            value={filters.jurusan ?? 'ALL'}
            onChange={(e) => setFilters({ ...filters, jurusan: e.target.value })}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">Semua Jurusan</option>
            {majors.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Status Pekerjaan</label>
          <select
            value={filters.status ?? 'ALL'}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">Semua Status</option>
            <option value="Bekerja">Bekerja</option>
            <option value="Melanjutkan pendidikan">Melanjutkan Pendidikan</option>
            <option value="Berwirausaha">Berwirausaha</option>
            <option value="Mencari pekerjaan">Mencari Pekerjaan</option>
            <option value="Belum terlacak">Belum terlacak</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Perusahaan</label>
          <select
            value={filters.perusahaan ?? 'ALL'}
            onChange={(e) => setFilters({ ...filters, perusahaan: e.target.value })}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">Semua Perusahaan</option>
            {companyFilterOptions.map((compName) => (
              <option key={compName} value={compName}>{compName}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Periode Tracer</label>
          <select
            value={filters.periode ?? 'ALL'}
            onChange={(e) => setFilters({ ...filters, periode: e.target.value })}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">Semua Periode</option>
            {periodeOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 8 Stat Cards + Formula Indicators with Denominators */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-4 print-break-inside-avoid">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Alumni</p>
          <p className="font-mono text-2xl font-bold mt-1 tabular-nums">{stats.totalAlumni}</p>
          <p className="text-[11px] text-slate-400">Terverifikasi: {stats.verifiedAlumni}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Mengisi Tracer Study</p>
          <p className="font-mono text-2xl font-bold mt-1 tabular-nums">{stats.filledTracerCount}</p>
          <p className="text-[11px] text-[#2563EB] tabular-nums">
            Response Rate: {stats.responseRate}% ({stats.filledTracerCount}/{stats.totalAlumni})
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Alumni Bekerja</p>
          <p className="font-mono text-2xl font-bold mt-1 tabular-nums text-[#15803D]">{stats.workingCount}</p>
          <p className="text-[11px] text-[#15803D] tabular-nums">
            Employment Rate: {stats.employmentRate}% ({stats.workingCount}/{stats.trackedAlumniCount})
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Kuliah &amp; Wirausaha</p>
          <p className="font-mono text-2xl font-bold mt-1 tabular-nums text-[#2563EB]">
            {stats.studyingCount + stats.entrepreneurCount}
          </p>
          <p className="text-[11px] text-slate-400">
            Kuliah {stats.studyingCount} · Wirausaha {stats.entrepreneurCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Mencari / Belum Terlacak</p>
          <p className="font-mono text-2xl font-bold mt-1 tabular-nums text-[#EA580C]">
            {stats.jobSeekingCount + stats.untrackedCount}
          </p>
          <p className="text-[11px] text-slate-400">
            Mencari {stats.jobSeekingCount} · Belum terlacak {stats.untrackedCount}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 print-break-inside-avoid">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          {(() => {
            const activeStatuses = stats.byStatus.filter((s) => s.value > 0);
            const totalStatusValue = activeStatuses.reduce((sum, s) => sum + s.value, 0);
            return (
              <>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className="font-display font-semibold text-sm">Status Alumni Keseluruhan</h2>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    Total: {totalStatusValue}
                  </span>
                </div>
                {activeStatuses.length === 0 ? (
                  <div className="flex-1 min-h-56 flex items-center justify-center text-xs text-slate-400">
                    Belum ada data status alumni pada filter terpilih.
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
                            {activeStatuses.map((e) => (
                              <Cell key={e.name} fill={e.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(value, name) => {
                              const num = Number(value) || 0;
                              const pct = totalStatusValue > 0 ? ((num / totalStatusValue) * 100).toFixed(1) : '0.0';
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

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="font-display font-semibold text-sm mb-3">Penyerapan Lulusan per Tahun Kelulusan</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.byYear}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="tahun" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="bekerja" name="Bekerja" fill="#15803D" />
                <Bar dataKey="kuliah" name="Kuliah" fill="#2563EB" />
                <Bar dataKey="wirausaha" name="Wirausaha" fill="#0F294A" />
                <Bar dataKey="mencari" name="Mencari Kerja" fill="#EA580C" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="font-display font-semibold text-sm mb-3">Linieritas Jurusan dengan Pekerjaan</h2>
          <div className="h-64">
            {stats.linearityByMajor.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Belum ada data linieritas pada filter terpilih.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.linearityByMajor}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="jurusan" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="sesuai" stackId="lin" name="Sesuai" fill="#15803D" />
                  <Bar dataKey="tidakSesuai" stackId="lin" name="Tidak Sesuai" fill="#DC2626" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="font-display font-semibold text-sm mb-3">Top 10 Perusahaan / DUDI Penyerap Alumni</h2>
          <div className="max-h-80 overflow-y-auto pr-1">
            {top10Companies.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                Belum ada data perusahaan / DUDI penyerap alumni.
              </div>
            ) : (
              <div style={{ height: Math.max(256, top10Companies.length * 36) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={top10Companies} layout="vertical" margin={{ left: 8, right: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="perusahaan" width={155} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="jumlah" name="Alumni Bekerja" fill="#15803D" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Report Tables */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap gap-1.5 pb-3 border-b border-slate-100 dark:border-slate-800 no-print">
          {[
            { key: 'angkatan', label: 'Per Angkatan' },
            { key: 'jurusan', label: 'Per Jurusan' },
            { key: 'penyaluran', label: 'Penyaluran Lulusan' },
            { key: 'perusahaan', label: 'Perusahaan Mitra' },
            { key: 'bekerja', label: 'Alumni Bekerja' },
            { key: 'kuliah', label: 'Melanjutkan Pendidikan' },
            { key: 'wirausaha', label: 'Alumni Wirausaha' },
            { key: 'belum_terlacak', label: 'Belum Terlacak' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setReportTab(t.key as ReportTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                reportTab === t.key
                  ? 'bg-[#0F294A] text-white'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          {reportTab === 'angkatan' ? (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Tahun Lulus</th>
                  <th className="px-4 py-3 text-right">Bekerja</th>
                  <th className="px-4 py-3 text-right">Kuliah</th>
                  <th className="px-4 py-3 text-right">Wirausaha</th>
                  <th className="px-4 py-3 text-right">Mencari Kerja</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {stats.byYear.map((y) => (
                  <tr key={y.tahun}>
                    <td className="px-4 py-3 font-mono font-semibold">{y.tahun}</td>
                    <td className="px-4 py-3 text-right font-mono">{y.bekerja}</td>
                    <td className="px-4 py-3 text-right font-mono">{y.kuliah}</td>
                    <td className="px-4 py-3 text-right font-mono">{y.wirausaha}</td>
                    <td className="px-4 py-3 text-right font-mono">{y.mencari}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold">{y.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : reportTab === 'jurusan' ? (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Kompetensi Keahlian</th>
                  <th className="px-4 py-3 text-right">Bekerja</th>
                  <th className="px-4 py-3 text-right">Kuliah</th>
                  <th className="px-4 py-3 text-right">Wirausaha</th>
                  <th className="px-4 py-3 text-right">Mencari Kerja</th>
                  <th className="px-4 py-3 text-right">Belum Terlacak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {stats.byMajor.map((m) => (
                  <tr key={m.jurusan}>
                    <td className="px-4 py-3 font-semibold">{m.jurusan}</td>
                    <td className="px-4 py-3 text-right font-mono">{m.bekerja}</td>
                    <td className="px-4 py-3 text-right font-mono">{m.kuliah}</td>
                    <td className="px-4 py-3 text-right font-mono">{m.wirausaha}</td>
                    <td className="px-4 py-3 text-right font-mono">{m.mencari}</td>
                    <td className="px-4 py-3 text-right font-mono">{m.belumTerlacak}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : reportTab === 'perusahaan' ? (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Perusahaan Mitra</th>
                  <th className="px-4 py-3">Bidang Usaha</th>
                  <th className="px-4 py-3">Status Kemitraan</th>
                  <th className="px-4 py-3 text-right">Alumni Bekerja</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {companyReportRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                      Belum ada data perusahaan atau penyaluran kerja alumni.
                    </td>
                  </tr>
                ) : (
                  companyReportRows.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-semibold">{c.namaPerusahaan}</td>
                      <td className="px-4 py-3 text-xs">{c.bidangUsaha}</td>
                      <td className="px-4 py-3 text-xs">{c.statusKemitraan}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#15803D]">
                        {c.jumlah}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Nama Alumni</th>
                  <th className="px-4 py-3">Tahun Lulus &amp; Jurusan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Instansi / Kampus / Usaha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAlumniRows.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-semibold">{a.namaLengkap}</td>
                    <td className="px-4 py-3 text-xs">{a.tahunLulus} · {a.jurusan}</td>
                    <td className="px-4 py-3 text-xs font-semibold">{a.statusPekerjaanSaatIni || 'Belum terlacak'}</td>
                    <td className="px-4 py-3 text-xs">
                      {a.perusahaanSaatIni
                        ? `${a.perusahaanSaatIni}${a.jabatanSaatIni ? ` · ${a.jabatanSaatIni}` : ''}`
                        : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Print-Friendly Preview Modal */}
      {printPreviewOpen && (
        <div
          id="print-preview-root"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs overflow-y-auto p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-5xl mx-auto space-y-4">
            {/* Print Modal Toolbar */}
            <div className="bg-[#0F294A] text-white rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xl no-print">
              <div>
                <h2 className="font-display font-bold text-sm">Pratinjau Dokumen Cetak (Print-Friendly)</h2>
                <p className="text-xs text-slate-300">
                  Tampilan resmi siap cetak ukuran A4 untuk arsip sekolah maupun simpan PDF.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleTriggerNativePrint}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#15803D] hover:bg-emerald-700 text-white"
                >
                  <Printer className="w-4 h-4" /> Cetak / Simpan PDF
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white/15 hover:bg-white/25 text-white"
                >
                  <FileDown className="w-4 h-4" /> Unduh Dokumen Cetak (.pdf)
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewOpen(false)}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/20 text-white"
                >
                  <X className="w-4 h-4" /> Tutup
                </button>
              </div>
            </div>

            {printBlocked && (
              <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 no-print">
                <span>
                  Browser membatasi dialog cetak langsung di dalam jendela preview tersemat. Klik{' '}
                  <strong>Unduh Dokumen Cetak (.pdf)</strong> untuk mengunduh laporan resmi berformat PDF.
                </span>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-700 text-white font-semibold"
                >
                  Unduh (.pdf) Sekarang
                </button>
              </div>
            )}

            {/* Printable A4 Sheet */}
            <div
              id="printable-report-sheet"
              className="max-w-[794px] mx-auto bg-white text-slate-900 rounded-xl border border-slate-200 shadow-2xl p-6 sm:p-10 space-y-6"
            >
              {/* Kop Sekolah */}
              <div className="flex items-center gap-4 pb-4 border-b-4 border-double border-[#0F294A]">
                <SchoolLogoMark
                  logoUrl={schoolSettings.logoUrl}
                  schoolName={schoolSettings.namaSekolah}
                  accentColor={schoolSettings.warnaIdentitas}
                  size="lg"
                />
                <div className="flex-1">
                  <h3 className="font-display text-lg sm:text-xl font-bold text-[#0F294A]">
                    {schoolSettings.namaSekolah}
                  </h3>
                  <p className="text-xs text-slate-600">
                    NPSN: {schoolSettings.npsn} · {schoolSettings.alamat}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Email: {schoolSettings.email} · Telp: {schoolSettings.telepon} · Website: {schoolSettings.website}
                  </p>
                </div>
              </div>

              {/* Judul Laporan */}
              <div className="text-center space-y-1">
                <h4 className="font-display text-base sm:text-lg font-bold text-slate-900 uppercase tracking-wide">
                  Laporan Tracer Study &amp; Penyaluran Lulusan
                </h4>
                <p className="text-xs text-slate-600">
                  Dicetak pada: {formatTanggalId(new Date().toISOString().slice(0, 10))} · Filter Tahun:{' '}
                  {filters.tahunLulus} · Jurusan: {filters.jurusan} · Periode: {filters.periode}
                </p>
              </div>

              {/* Ringkasan KPI */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 print-break-inside-avoid">
                <div className="border border-slate-300 rounded-lg p-3 bg-slate-50">
                  <p className="text-[11px] text-slate-500">Total Alumni</p>
                  <p className="font-mono text-xl font-bold text-slate-900">{stats.totalAlumni}</p>
                  <p className="text-[10px] text-slate-500">Terverifikasi: {stats.verifiedAlumni}</p>
                </div>
                <div className="border border-slate-300 rounded-lg p-3 bg-slate-50">
                  <p className="text-[11px] text-slate-500">Mengisi Tracer</p>
                  <p className="font-mono text-xl font-bold text-slate-900">{stats.filledTracerCount}</p>
                  <p className="text-[10px] text-blue-700">Response: {stats.responseRate}%</p>
                </div>
                <div className="border border-slate-300 rounded-lg p-3 bg-slate-50">
                  <p className="text-[11px] text-slate-500">Alumni Bekerja</p>
                  <p className="font-mono text-xl font-bold text-[#15803D]">{stats.workingCount}</p>
                  <p className="text-[10px] text-[#15803D]">Employment: {stats.employmentRate}%</p>
                </div>
                <div className="border border-slate-300 rounded-lg p-3 bg-slate-50">
                  <p className="text-[11px] text-slate-500">Kuliah &amp; Wirausaha</p>
                  <p className="font-mono text-xl font-bold text-[#2563EB]">
                    {stats.studyingCount + stats.entrepreneurCount}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Kuliah {stats.studyingCount} · Usaha {stats.entrepreneurCount}
                  </p>
                </div>
                <div className="border border-slate-300 rounded-lg p-3 bg-slate-50">
                  <p className="text-[11px] text-slate-500">Mencari / Belum</p>
                  <p className="font-mono text-xl font-bold text-[#EA580C]">
                    {stats.jobSeekingCount + stats.untrackedCount}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Cari {stats.jobSeekingCount} · Belum {stats.untrackedCount}
                  </p>
                </div>
              </div>

              {/* Linieritas & Sebaran Perusahaan Mitra */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 print-break-inside-avoid">
                <div className="space-y-2">
                  <h5 className="font-display font-bold text-xs uppercase text-[#0F294A] border-b border-slate-200 pb-1">
                    Linieritas Jurusan dengan Pekerjaan
                  </h5>
                  <table className="w-full text-xs border border-slate-300 border-collapse">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="border border-slate-300 px-2.5 py-1.5 text-left">Jurusan</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-right">Sesuai</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-right">Tidak Sesuai</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {stats.linearityByMajor.map((m) => (
                        <tr key={m.jurusan}>
                          <td className="border border-slate-300 px-2.5 py-1.5 font-medium">{m.jurusan}</td>
                          <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{m.sesuai}</td>
                          <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{m.tidakSesuai}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-2">
                  <h5 className="font-display font-bold text-xs uppercase text-[#0F294A] border-b border-slate-200 pb-1">
                    Top 10 Perusahaan / DUDI Penyerap Alumni
                  </h5>
                  <div className="space-y-2 pt-1">
                    {top10Companies.length === 0 ? (
                      <p className="text-xs text-slate-500">Belum ada data perusahaan / DUDI penyerap alumni.</p>
                    ) : (
                      top10Companies.map((c) => {
                        const maxVal = Math.max(1, ...top10Companies.map((item) => item.jumlah));
                        const pct = Math.round((c.jumlah / maxVal) * 100);
                        return (
                          <div key={c.perusahaan} className="space-y-1 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-slate-800">{c.perusahaan}</span>
                              <span className="font-mono font-semibold text-[#15803D]">{c.jumlah} alumni</span>
                            </div>
                            <div className="h-2 w-full rounded bg-slate-200 overflow-hidden">
                              <div className="h-2 rounded bg-[#15803D]" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Tabel Rekapitulasi Aktif */}
              <div className="space-y-2 print-break-inside-avoid">
                <h5 className="font-display font-bold text-xs uppercase text-[#0F294A] border-b border-slate-200 pb-1">
                  Rekapitulasi Data Laporan ({reportTab.replace('_', ' ').toUpperCase()})
                </h5>
                {reportTab === 'angkatan' ? (
                  <table className="w-full text-xs border border-slate-300 border-collapse tabular-nums">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="border border-slate-300 px-3 py-2 text-left">Tahun Lulus</th>
                        <th className="border border-slate-300 px-3 py-2 text-right">Bekerja</th>
                        <th className="border border-slate-300 px-3 py-2 text-right">Kuliah</th>
                        <th className="border border-slate-300 px-3 py-2 text-right">Wirausaha</th>
                        <th className="border border-slate-300 px-3 py-2 text-right">Mencari Kerja</th>
                        <th className="border border-slate-300 px-3 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.byYear.map((y) => (
                        <tr key={y.tahun}>
                          <td className="border border-slate-300 px-3 py-1.5 font-mono font-semibold">{y.tahun}</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right font-mono">{y.bekerja}</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right font-mono">{y.kuliah}</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right font-mono">{y.wirausaha}</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right font-mono">{y.mencari}</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right font-mono font-bold">{y.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : reportTab === 'jurusan' ? (
                  <table className="w-full text-xs border border-slate-300 border-collapse tabular-nums">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="border border-slate-300 px-3 py-2 text-left">Kompetensi Keahlian</th>
                        <th className="border border-slate-300 px-3 py-2 text-right">Bekerja</th>
                        <th className="border border-slate-300 px-3 py-2 text-right">Kuliah</th>
                        <th className="border border-slate-300 px-3 py-2 text-right">Wirausaha</th>
                        <th className="border border-slate-300 px-3 py-2 text-right">Mencari Kerja</th>
                        <th className="border border-slate-300 px-3 py-2 text-right">Belum Terlacak</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.byMajor.map((m) => (
                        <tr key={m.jurusan}>
                          <td className="border border-slate-300 px-3 py-1.5 font-semibold">{m.jurusan}</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right font-mono">{m.bekerja}</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right font-mono">{m.kuliah}</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right font-mono">{m.wirausaha}</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right font-mono">{m.mencari}</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right font-mono">{m.belumTerlacak}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : reportTab === 'perusahaan' ? (
                  <table className="w-full text-xs border border-slate-300 border-collapse">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="border border-slate-300 px-3 py-2 text-left">Perusahaan Mitra</th>
                        <th className="border border-slate-300 px-3 py-2 text-left">Bidang Usaha</th>
                        <th className="border border-slate-300 px-3 py-2 text-left">Status Kemitraan</th>
                        <th className="border border-slate-300 px-3 py-2 text-right">Alumni Bekerja</th>
                      </tr>
                    </thead>
                    <tbody>
                      {companyReportRows.map((c) => (
                        <tr key={c.id}>
                          <td className="border border-slate-300 px-3 py-1.5 font-semibold">{c.namaPerusahaan}</td>
                          <td className="border border-slate-300 px-3 py-1.5">{c.bidangUsaha}</td>
                          <td className="border border-slate-300 px-3 py-1.5">{c.statusKemitraan}</td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right font-mono tabular-nums">
                            {c.jumlah}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-xs border border-slate-300 border-collapse">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="border border-slate-300 px-3 py-2 text-left">Nama Alumni</th>
                        <th className="border border-slate-300 px-3 py-2 text-left">Tahun &amp; Jurusan</th>
                        <th className="border border-slate-300 px-3 py-2 text-left">Status</th>
                        <th className="border border-slate-300 px-3 py-2 text-left">Instansi / Kampus / Usaha</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAlumniRows.map((a) => (
                        <tr key={a.id}>
                          <td className="border border-slate-300 px-3 py-1.5 font-semibold">{a.namaLengkap}</td>
                          <td className="border border-slate-300 px-3 py-1.5">
                            {a.tahunLulus} · {a.jurusan}
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5 font-semibold">
                            {a.statusPekerjaanSaatIni || 'Belum terlacak'}
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5">
                            {a.perusahaanSaatIni
                              ? `${a.perusahaanSaatIni}${a.jabatanSaatIni ? ` · ${a.jabatanSaatIni}` : ''}`
                              : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Tanda Tangan */}
              <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-8 pt-6 text-xs print-break-inside-avoid">
                <div>
                  <p className="text-slate-600">Mengetahui,</p>
                  <p className="font-semibold text-slate-800">Kepala Sekolah</p>
                  <div className="h-14" />
                  <p className="font-bold text-slate-900 underline">{schoolSettings.kepalaSekolah}</p>
                </div>
                <div>
                  <p className="text-slate-600">Disetujui,</p>
                  <p className="font-semibold text-slate-800">Waka Hubinmas</p>
                  <div className="h-14" />
                  <p className="font-bold text-slate-900 underline">
                    {schoolSettings.wakaHubinmas?.trim() || '.................................'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-600">Disusun oleh,</p>
                  <p className="font-semibold text-slate-800">Kepala BKK</p>
                  <div className="h-14" />
                  <p className="font-bold text-slate-900 underline">{schoolSettings.kepalaBkk}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
