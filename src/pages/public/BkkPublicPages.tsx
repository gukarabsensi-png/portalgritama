import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Award,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Lock,
  Mail,
  MapPin,
  Phone,
  Search,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { ShareButtons } from '../../components/common/ShareButtons';
import { usePortal } from '../../context/PortalContext';
import { Alumni, CareerEvent, Company, JobApplication, JobType, JobVacancy, RecruitmentSchedule } from '../../types/portal';
import { applyDefaultSchoolMeta, updateDocumentMeta } from '../../utils/seo';
import { subscribeSwrUpdates } from '../../utils/swrCache';
import {
  canViewSpecificCompanyContact,
  formatTanggalId,
  getEffectiveJobStatus,
  isJobDeadlinePassed,
  isPdfUrl,
  JobClosingSortMode,
  readFileAsDataUrl,
  sanitizeUrl,
  sortJobsByClosingDate,
} from '../../utils/security';

export function BkkPublicOverviewPage() {
  const { adapter, session, schoolSettings, showToast } = usePortal();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [events, setEvents] = useState<CareerEvent[]>([]);
  const [schedules, setSchedules] = useState<RecruitmentSchedule[]>([]);
  const [jobs, setJobs] = useState<JobVacancy[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const snapRes = await adapter.getDashboardSnapshot();
      if (!active) return;
      if (snapRes.success && snapRes.data) {
        const snap = snapRes.data;
        setCompanies(snap.companies || []);
        setEvents(snap.careerEvents || []);
        setSchedules(snap.recruitmentSchedules || []);
        setJobs(
          (snap.jobVacancies || []).filter(
            (j) => j.status === 'Active' || j.status === 'Closed' || j.status === 'Expired'
          )
        );
      }
    };
    void load();
    const unsub = subscribeSwrUpdates((key) => {
      if (
        key.startsWith('snapshot:') ||
        key.startsWith('companies:') ||
        key === 'careerEvents' ||
        key === 'recruitmentSchedules' ||
        key.startsWith('jobs:')
      ) {
        void load();
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [adapter, session?.user.id, session?.user.role]);

  const handleEventRegister = async (eventId: string) => {
    if (!session) {
      showToast('Silakan masuk sebagai Alumni atau Siswa terlebih dahulu untuk mendaftar kegiatan.', 'info');
      return;
    }
    const res = await adapter.registerForEvent(eventId);
    if (res.success) {
      showToast(res.message || 'Pendaftaran berhasil.', 'success');
    } else {
      showToast(res.error || 'Gagal mendaftar.', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-12">
      <nav className="text-xs text-slate-500 flex items-center gap-2">
        <Link to="/" className="hover:text-[#0F294A]">Beranda</Link>
        <span>/</span>
        <span className="text-slate-900 dark:text-white font-medium">Bursa Kerja Khusus (BKK)</span>
      </nav>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#15803D]">
            Unit Layanan Karir &amp; Penyaluran Lulusan
          </p>
          <h1 className="font-display text-3xl font-bold text-[#0F294A] dark:text-white">
            Bursa Kerja Khusus (BKK) {schoolSettings.namaSekolah}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Menjembatani lulusan dan alumni terverifikasi dengan perusahaan mitra terpercaya melalui rekrutmen kampus, job fair, pelatihan kerja, dan pemantauan penyaluran terpadu.
          </p>
          <p className="text-xs text-slate-500">
            Kepala BKK: <strong className="text-slate-800 dark:text-slate-200">{schoolSettings.kepalaBkk}</strong> · Email: {schoolSettings.bkkContactEmail}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 shrink-0">
          <Link
            to="/lowongan"
            className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#15803D] hover:bg-emerald-800"
          >
            Lihat {jobs.filter((j) => getEffectiveJobStatus(j) === 'Active').length} Lowongan Aktif
          </Link>
          <Link
            to="/alumni"
            className="px-5 py-2.5 rounded-lg text-sm font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Registrasi Alumni
          </Link>
        </div>
      </div>

      {/* Job Fair & Pelatihan Kerja */}
      <section className="space-y-5">
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Agenda Job Fair, Campus Hiring &amp; Pelatihan Kerja
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {events.map((evt) => (
            <div
              key={evt.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#15803D]">{evt.jenis}</span>
                  <span className="text-slate-500">{evt.status}</span>
                </div>
                <h3 className="font-display font-semibold text-lg text-slate-900 dark:text-white">{evt.judul}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">{evt.deskripsi}</p>
                <div className="text-xs text-slate-500 space-y-1 pt-2">
                  <p className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" /> {formatTanggalId(evt.tanggal)} · {evt.waktu}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" /> {evt.lokasi}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleEventRegister(evt.id)}
                className="w-full py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
              >
                Daftar Peserta Kegiatan
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Jadwal Rekrutmen */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Jadwal Seleksi &amp; Rekrutmen Terdekat
        </h2>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Perusahaan &amp; Posisi</th>
                <th className="px-4 py-3">Tahap Seleksi</th>
                <th className="px-4 py-3">Tanggal &amp; Waktu</th>
                <th className="px-4 py-3">Lokasi</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {schedules.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900 dark:text-white">{s.posisi}</p>
                    <p className="text-xs text-slate-500">{s.namaPerusahaan}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{s.tahap}</td>
                  <td className="px-4 py-3 text-xs tabular-nums">
                    {formatTanggalId(s.tanggal)} · {s.waktu}
                  </td>
                  <td className="px-4 py-3 text-xs">{s.lokasi}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-[#15803D]">{s.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Perusahaan Mitra */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Direktori Perusahaan Mitra ({companies.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {companies.map((c) => (
            <div
              key={c.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  {c.namaPerusahaan}
                </h3>
                <span className="text-xs font-medium text-[#15803D]">{c.statusKemitraan}</span>
              </div>
              <p className="text-xs text-slate-500">{c.bidangUsaha} · {c.alamat}</p>
              <p className="text-sm text-slate-600 dark:text-slate-300">{c.deskripsi}</p>
              {canViewSpecificCompanyContact(session?.user, c.id) && (c.namaHrd || c.emailHrd || c.nomorWhatsapp) && (
                <p className="text-xs text-slate-500 pt-1">
                  HRD: {c.namaHrd} {c.emailHrd ? `(${c.emailHrd})` : ''} {c.nomorWhatsapp ? `· WA ${c.nomorWhatsapp}` : ''}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function JobListingsPage({ initialJobId }: { initialJobId?: string } = {}) {
  const { adapter, session, schoolSettings, showToast } = usePortal();
  const [searchParams] = useSearchParams();
  const [jobs, setJobs] = useState<JobVacancy[]>([]);
  const [alumniProfile, setAlumniProfile] = useState<Alumni | null>(null);
  const [myApplications, setMyApplications] = useState<JobApplication[]>([]);
  const [search, setSearch] = useState('');
  const [jobType, setJobType] = useState<'ALL' | JobType>('ALL');
  const [sortBy, setSortBy] = useState<JobClosingSortMode>('soonest');
  const [selectedJob, setSelectedJob] = useState<JobVacancy | null>(null);
  const [applyProfile, setApplyProfile] = useState({
    email: '',
    nomorWhatsapp: '',
    alamat: '',
    keahlianText: '',
  });
  const [coverLetter, setCoverLetter] = useState('');
  const [cvFileName, setCvFileName] = useState('CV_Terbaru.pdf');
  const [cvUrl, setCvUrl] = useState('');
  const [selectedCertIds, setSelectedCertIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const snapRes = await adapter.getDashboardSnapshot();
      if (!active) return;
      if (snapRes.success && snapRes.data) {
        const snap = snapRes.data;
        const pubJobs = (snap.jobVacancies || []).filter(
          (j) => j.status === 'Active' || j.status === 'Closed' || j.status === 'Expired'
        );
        setJobs(pubJobs);
        const paramId = initialJobId || searchParams.get('job');
        if (paramId) {
          const found = pubJobs.find((j) => j.id === paramId);
          if (found) setSelectedJob(found);
        }
        if (session?.user.role === 'ALUMNI') {
          const me = (snap.alumni || [])[0];
          setAlumniProfile(me || null);
          if (me) {
            setApplyProfile({
              email: me.email || '',
              nomorWhatsapp: me.nomorWhatsapp || '',
              alamat: me.alamat || '',
              keahlianText: (me.keahlian || []).join(', '),
            });
            setCvFileName(me.cvFileName || 'CV_Terbaru.pdf');
            setCvUrl(me.cvUrl || '');
            setSelectedCertIds((me.sertifikatList || []).map((c) => c.id));
          }
          setMyApplications(snap.jobApplications || []);
        } else {
          setAlumniProfile(null);
          setMyApplications([]);
        }
      }
    };
    void load();
    const unsub = subscribeSwrUpdates((key) => {
      if (
        key.startsWith('snapshot:') ||
        key.startsWith('jobs:') ||
        key.startsWith('alumni:') ||
        key.startsWith('jobApps:')
      ) {
        void load();
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [adapter, initialJobId, searchParams, session?.user.id, session?.user.role]);

  useEffect(() => {
    if (!selectedJob) return;
    const jobUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}#/lowongan/${selectedJob.id}`
        : '';
    const desc = `${selectedJob.jenisPekerjaan} · ${selectedJob.lokasiKerja}. ${selectedJob.deskripsi}`.slice(0, 155);
    updateDocumentMeta({
      title: `Lowongan ${selectedJob.posisi} di ${selectedJob.namaPerusahaan} — ${schoolSettings.namaSekolah}`,
      description: desc,
      image: selectedJob.logoUrl || schoolSettings.bannerUrl,
      url: jobUrl,
      type: 'website',
      siteName: schoolSettings.namaSekolah,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'JobPosting',
        title: selectedJob.posisi,
        description: selectedJob.deskripsi,
        employmentType: selectedJob.jenisPekerjaan,
        validThrough: selectedJob.batasAkhir,
        hiringOrganization: {
          '@type': 'Organization',
          name: selectedJob.namaPerusahaan,
        },
        jobLocation: {
          '@type': 'Place',
          address: selectedJob.lokasiKerja,
        },
      },
    });
    return () => {
      applyDefaultSchoolMeta(schoolSettings);
    };
  }, [selectedJob, schoolSettings]);

  // Sinkronkan otomatis seluruh data profil & berkas alumni setiap kali memilih lowongan
  useEffect(() => {
    if (!selectedJob || !alumniProfile) return;
    setApplyProfile({
      email: alumniProfile.email || '',
      nomorWhatsapp: alumniProfile.nomorWhatsapp || '',
      alamat: alumniProfile.alamat || '',
      keahlianText: (alumniProfile.keahlian || []).join(', '),
    });
    setCvFileName(alumniProfile.cvFileName || 'CV_Terbaru.pdf');
    setCvUrl(alumniProfile.cvUrl || '');
    setSelectedCertIds((alumniProfile.sertifikatList || []).map((c) => c.id));
    const skillsSummary =
      alumniProfile.keahlian && alumniProfile.keahlian.length > 0
        ? ` dengan kompetensi ${alumniProfile.keahlian.join(', ')}`
        : '';
    setCoverLetter(
      `Saya ${alumniProfile.namaLengkap}, alumni jurusan ${alumniProfile.jurusan} lulusan tahun ${alumniProfile.tahunLulus}${skillsSummary}, berminat melamar posisi ${selectedJob.posisi} di ${selectedJob.namaPerusahaan}. Seluruh data profil dan berkas pendukung telah saya lampirkan.`
    );
  }, [selectedJob?.id, alumniProfile]);

  const filtered = sortJobsByClosingDate(
    jobs.filter((j) => {
      if (jobType !== 'ALL' && j.jenisPekerjaan !== jobType) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          j.posisi.toLowerCase().includes(q) ||
          j.namaPerusahaan.toLowerCase().includes(q) ||
          j.lokasiKerja.toLowerCase().includes(q) ||
          j.jurusanDibutuhkan.some((jur) => jur.toLowerCase().includes(q))
        );
      }
      return true;
    }),
    sortBy
  );

  const selectedJobClosed = selectedJob
    ? getEffectiveJobStatus(selectedJob) !== 'Active' || isJobDeadlinePassed(selectedJob.batasAkhir)
    : false;
  const existingApplicationForSelected = selectedJob
    ? myApplications.find((app) => app.jobId === selectedJob.id)
    : undefined;

  const toggleCertAttachment = (certId: string) => {
    setSelectedCertIds((prev) =>
      prev.includes(certId) ? prev.filter((id) => id !== certId) : [...prev, certId]
    );
  };

  const handleCvUploadForApply = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showToast('Berkas CV harus berformat PDF (.pdf).', 'error');
      input.value = '';
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      showToast('Ukuran berkas CV maksimal 6 MB.', 'error');
      input.value = '';
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setCvFileName(file.name);
      setCvUrl(dataUrl);
      showToast(`CV "${file.name}" siap dilampirkan.`, 'success');
    } catch {
      showToast('Gagal membaca berkas CV.', 'error');
    } finally {
      input.value = '';
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJob || selectedJobClosed) return;
    setSubmitting(true);
    const attachedCertificates = (alumniProfile?.sertifikatList || []).filter((c) =>
      selectedCertIds.includes(c.id)
    );
    const res = await adapter.createJobApplication({
      jobId: selectedJob.id,
      suratLamaran: coverLetter,
      cvFileName,
      cvUrl: cvUrl || `#${cvFileName}`,
      email: applyProfile.email.trim(),
      nomorWhatsapp: applyProfile.nomorWhatsapp.trim(),
      alamat: applyProfile.alamat.trim(),
      keahlian: applyProfile.keahlianText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      attachedCertificates,
    });
    setSubmitting(false);
    if (res.success) {
      if (res.data) {
        setMyApplications((prev) => [res.data!, ...prev]);
      }
      showToast(res.message || 'Lamaran berhasil diajukan.', 'success');
      setSelectedJob(null);
      setCoverLetter('');
    } else {
      showToast(res.error || 'Gagal mengajukan lamaran.', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <nav className="text-xs text-slate-500 flex items-center gap-2">
        <Link to="/" className="hover:text-[#0F294A]">Beranda</Link>
        <span>/</span>
        <Link to="/bkk" className="hover:text-[#0F294A]">BKK</Link>
        <span>/</span>
        <span className="text-slate-900 dark:text-white font-medium">Lowongan Kerja</span>
      </nav>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#0F294A] dark:text-white">Lowongan Kerja BKK</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Seluruh lowongan telah diverifikasi oleh Admin BKK sekolah sebelum ditayangkan.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search ?? ''}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari posisi, perusahaan, jurusan..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          <select
            aria-label="Urutkan berdasarkan batas waktu penutupan"
            value={sortBy || 'soonest'}
            onChange={(e) => setSortBy(e.target.value as JobClosingSortMode)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="soonest">Urutkan: Penutupan Terdekat (Aktif Dulu)</option>
            <option value="oldest_deadline">Tanggal Penutupan: Awal → Akhir</option>
            <option value="newest_deadline">Tanggal Penutupan: Terbaru → Awal</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['ALL', 'Full Time', 'Part Time', 'Freelance', 'Magang', 'Kontrak'] as const).map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => setJobType(type)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg ${
              jobType === type
                ? 'bg-[#15803D] text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {type === 'ALL' ? 'Semua Jenis' : type}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filtered.map((job) => {
          const effectiveStatus = getEffectiveJobStatus(job);
          const isClosed =
            effectiveStatus === 'Closed' ||
            effectiveStatus === 'Expired' ||
            isJobDeadlinePassed(job.batasAkhir);
          const alreadyApplied = myApplications.some((app) => app.jobId === job.id);
          return (
            <div
              key={job.id}
              className={`bg-white dark:bg-slate-900 border rounded-xl p-6 flex flex-col justify-between space-y-4 ${
                isClosed
                  ? 'border-slate-200/80 dark:border-slate-800/80 opacity-85'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#15803D]">{job.jenisPekerjaan} · {job.kategoriNama}</span>
                  {isClosed ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900 font-semibold">
                      <Lock className="w-3 h-3" /> Ditutup
                    </span>
                  ) : alreadyApplied ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-[#2563EB] border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900 font-semibold">
                      <CheckCircle2 className="w-3 h-3" /> Sudah Dilamar
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900 font-semibold">
                      Dibuka
                    </span>
                  )}
                </div>
                <Link
                  to={`/lowongan/${job.id}`}
                  className="block font-display font-bold text-lg text-slate-900 dark:text-white hover:text-[#15803D] transition-colors"
                >
                  {job.posisi}
                </Link>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-slate-400" /> {job.namaPerusahaan} · {job.lokasiKerja}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">{job.deskripsi}</p>
                <p className="text-xs text-slate-500">
                  Jurusan: {job.jurusanDibutuhkan.join(', ')}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className={`text-xs ${isClosed ? 'text-red-600 dark:text-red-400 font-medium' : 'text-slate-500'}`}>
                  Batas akhir: {formatTanggalId(job.batasAkhir)}{isClosed ? ' (Berakhir)' : ''}
                </span>
                {isClosed ? (
                  <button
                    type="button"
                    onClick={() => setSelectedJob(job)}
                    className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Ditutup · Lihat Detail
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedJob(job)}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800"
                  >
                    {alreadyApplied ? 'Lihat Status Lamaran' : 'Lihat & Lamar'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Job Detail & Application Modal */}
      {selectedJob && (() => {
        const modalShareUrl =
          typeof window !== 'undefined'
            ? `${window.location.origin}${window.location.pathname}#/lowongan/${selectedJob.id}`
            : '';
        const modalShareText = `Info Loker BKK SMK PGRI 1 Taman: ${selectedJob.posisi} di ${selectedJob.namaPerusahaan}. Cek syarat & cara melamar di: ${modalShareUrl}`;

        return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold text-[#15803D]">
                    {selectedJob.jenisPekerjaan} · {selectedJob.lokasiKerja}
                  </p>
                  {selectedJobClosed && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900 font-semibold">
                      <Lock className="w-3 h-3" /> Lowongan Ditutup
                    </span>
                  )}
                </div>
                <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white mt-0.5">
                  {selectedJob.posisi}
                </h3>
                <div className="flex flex-wrap items-center gap-3 mt-0.5">
                  <p className="text-sm text-slate-600 dark:text-slate-300">{selectedJob.namaPerusahaan}</p>
                  <Link
                    to={`/lowongan/${selectedJob.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" /> Halaman Detail
                  </Link>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJob(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
              <div>
                <h4 className="font-semibold text-slate-900 dark:text-white">Deskripsi Pekerjaan</h4>
                <p className="mt-1 leading-relaxed">{selectedJob.deskripsi}</p>
              </div>
              <div>
                <h4 className="font-semibold text-slate-900 dark:text-white">Kualifikasi</h4>
                <p className="mt-1 leading-relaxed">{selectedJob.kualifikasi}</p>
              </div>
              <div>
                <h4 className="font-semibold text-slate-900 dark:text-white">Persyaratan Dokumen</h4>
                <p className="mt-1 leading-relaxed">{selectedJob.persyaratan}</p>
              </div>
              <p className="text-xs text-slate-500">
                {canViewSpecificCompanyContact(session?.user, selectedJob.companyId) && selectedJob.kontakHrd
                  ? `Kontak HRD: ${selectedJob.kontakHrd} · `
                  : ''}
                Batas lamaran: {formatTanggalId(selectedJob.batasAkhir)}
              </p>
            </div>

            <ShareButtons
              url={modalShareUrl}
              shareText={modalShareText}
              heading="Bagikan Lowongan Ini"
            />

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              {selectedJobClosed ? (
                <div key="job-closed-notice" className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
                    <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Pendaftaran untuk lowongan ini sudah <strong>ditutup otomatis</strong> karena batas waktu ({formatTanggalId(selectedJob.batasAkhir)}) telah berakhir atau lowongan telah ditutup.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedJob(null)}
                    className="px-4 py-2 text-xs font-semibold rounded-lg border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-100/60 dark:hover:bg-red-900/30 whitespace-nowrap"
                  >
                    Tutup
                  </button>
                </div>
              ) : session?.user.role === 'ALUMNI' ? (
                existingApplicationForSelected ? (
                  <div key="job-already-applied" className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                      <p className="font-semibold text-[#2563EB] flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" /> Anda sudah melamar lowongan ini
                      </p>
                      <p>
                        Status Seleksi: <strong>{existingApplicationForSelected.statusSeleksi}</strong> · Dikirim{' '}
                        {formatTanggalId(existingApplicationForSelected.tanggalPendaftaran)}
                      </p>
                    </div>
                    <Link
                      to="/dashboard/lamaran"
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white whitespace-nowrap text-center"
                    >
                      Lihat Status Lamaran Saya
                    </Link>
                  </div>
                ) : (
                  <form key="job-apply-form" onSubmit={handleApply} className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-display font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                        <Briefcase className="w-4 h-4 text-[#15803D]" /> Form Pengajuan Lamaran Kerja
                      </h4>
                      <Link
                        to="/dashboard/alumni-portal"
                        className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                      >
                        Ubah di Portal Alumni →
                      </Link>
                    </div>

                    {/* Ringkasan Profil Pelamar (Terisi Otomatis) */}
                    {alumniProfile && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                        <div className="flex items-center gap-3">
                          {sanitizeUrl(alumniProfile.fotoProfil) ? (
                            <img
                              src={sanitizeUrl(alumniProfile.fotoProfil)}
                              alt={alumniProfile.namaLengkap}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-xl bg-[#0F294A] text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                              {alumniProfile.namaLengkap.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-[#15803D] flex items-center gap-1">
                              <UserCheck className="w-3.5 h-3.5" /> Profil Terisi Otomatis dari Akun Alumni
                            </p>
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {alumniProfile.namaLengkap}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                              NISN {alumniProfile.nisn} · {alumniProfile.jurusan} · Lulusan {alumniProfile.tahunLulus}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div>
                            <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                              <Mail className="w-3 h-3" /> Email Pelamar *
                            </label>
                            <input
                              type="email"
                              required
                              value={applyProfile.email ?? ''}
                              onChange={(e) => setApplyProfile({ ...applyProfile, email: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </div>
                          <div>
                            <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                              <Phone className="w-3 h-3" /> Nomor WhatsApp *
                            </label>
                            <input
                              type="text"
                              required
                              value={applyProfile.nomorWhatsapp ?? ''}
                              onChange={(e) => setApplyProfile({ ...applyProfile, nomorWhatsapp: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                              <MapPin className="w-3 h-3" /> Alamat Domisili *
                            </label>
                            <input
                              type="text"
                              required
                              value={applyProfile.alamat ?? ''}
                              onChange={(e) => setApplyProfile({ ...applyProfile, alamat: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                              Keahlian / Kompetensi
                            </label>
                            <input
                              type="text"
                              value={applyProfile.keahlianText ?? ''}
                              onChange={(e) => setApplyProfile({ ...applyProfile, keahlianText: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Berkas CV (Terisi Otomatis dari Profil Alumni) */}
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-[#2563EB]" /> Berkas CV (PDF)
                        </label>
                        {cvUrl && !cvUrl.startsWith('#') && isPdfUrl(cvUrl) && (
                          <a
                            href={cvUrl}
                            download={cvFileName || 'CV_Alumni.pdf'}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D] hover:underline"
                          >
                            <Download className="w-3 h-3" /> Unduh CV Tersimpan
                          </a>
                        )}
                      </div>
                      <input
                        type="text"
                        required
                        value={cvFileName ?? ''}
                        onChange={(e) => setCvFileName(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">
                          {cvUrl && !cvUrl.startsWith('#')
                            ? 'CV PDF dari profil alumni otomatis terlampir.'
                            : 'Opsional: unggah file PDF baru untuk mengganti CV.'}
                        </span>
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap self-start">
                          <Upload className="w-3 h-3 text-[#2563EB]" />
                          Ganti File PDF
                          <input
                            key="apply-cv-file-input"
                            type="file"
                            accept="application/pdf,.pdf"
                            onChange={handleCvUploadForApply}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Berkas & Sertifikat PDF dari Profil Alumni */}
                    {alumniProfile && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <Award className="w-3.5 h-3.5 text-[#15803D]" /> Berkas &amp; Sertifikat PDF ({selectedCertIds.length}/{alumniProfile.sertifikatList.length})
                          </span>
                        </div>
                        {alumniProfile.sertifikatList.length === 0 ? (
                          <p className="text-[11px] text-slate-500">
                            Belum ada berkas / sertifikat PDF pada profil alumni Anda.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {alumniProfile.sertifikatList.map((cert) => (
                              <label
                                key={cert.id}
                                className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs cursor-pointer"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(selectedCertIds.includes(cert.id))}
                                    onChange={() => toggleCertAttachment(cert.id)}
                                    className="rounded border-slate-300"
                                  />
                                  <FileCheck2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                                  <span className="truncate font-medium">{cert.nama}</span>
                                </span>
                                <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                                  {cert.penerbit} · {cert.tahun}
                                </span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium mb-1">Surat Lamaran Singkat *</label>
                      <textarea
                        rows={3}
                        required
                        value={coverLetter ?? ''}
                        onChange={(e) => setCoverLetter(e.target.value)}
                        placeholder="Jelaskan kompetensi, sertifikasi, dan kesiapan kerja Anda..."
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedJob(null)}
                        className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
                      >
                        Tutup
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        {submitting ? 'Mengirim...' : 'Kirim Lamaran'}
                      </button>
                    </div>
                  </form>
                )
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <span>Masuk menggunakan akun <strong>Alumni Terverifikasi</strong> untuk mengirim lamaran langsung melalui portal BKK.</span>
                  </div>
                  <Link
                    to="/login"
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white whitespace-nowrap text-center"
                  >
                    Masuk Sebagai Alumni
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}

export function JobDetailPage() {
  const { id } = useParams();
  const { adapter, session, schoolSettings, showToast } = usePortal();
  const [job, setJob] = useState<JobVacancy | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [alumniProfile, setAlumniProfile] = useState<Alumni | null>(null);
  const [myApplications, setMyApplications] = useState<JobApplication[]>([]);
  const [coverLetter, setCoverLetter] = useState('');
  const [cvFileName, setCvFileName] = useState('CV_Terbaru.pdf');
  const [cvUrl, setCvUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const snapRes = await adapter.getDashboardSnapshot();
      if (!active) return;
      if (snapRes.success && snapRes.data) {
        const snap = snapRes.data;
        const pubJobs = (snap.jobVacancies || []).filter(
          (j) => j.status === 'Active' || j.status === 'Closed' || j.status === 'Expired'
        );
        const found = pubJobs.find((j) => j.id === id);
        if (!found) {
          setNotFound(true);
        } else {
          setJob(found);
          setNotFound(false);
        }
        if (session?.user.role === 'ALUMNI') {
          const me = (snap.alumni || [])[0];
          setAlumniProfile(me || null);
          if (me) {
            setCvFileName(me.cvFileName || 'CV_Terbaru.pdf');
            setCvUrl(me.cvUrl || '');
          }
          setMyApplications(snap.jobApplications || []);
        }
      } else {
        setNotFound(true);
      }
    };
    void load();
    const unsub = subscribeSwrUpdates((key) => {
      if (
        key.startsWith('snapshot:') ||
        key.startsWith('jobs:') ||
        key.startsWith('alumni:') ||
        key.startsWith('jobApps:')
      ) {
        void load();
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [adapter, id, session?.user.id, session?.user.role]);

  useEffect(() => {
    if (!job || !alumniProfile) return;
    setCoverLetter(
      `Saya ${alumniProfile.namaLengkap}, alumni jurusan ${alumniProfile.jurusan} lulusan tahun ${alumniProfile.tahunLulus}, berminat melamar posisi ${job.posisi} di ${job.namaPerusahaan}.`
    );
  }, [job?.id, alumniProfile]);

  const shareUrl =
    typeof window !== 'undefined' && job
      ? `${window.location.origin}${window.location.pathname}#/lowongan/${job.id}`
      : '';

  useEffect(() => {
    if (!job) return;
    const desc = `${job.jenisPekerjaan} · ${job.lokasiKerja}. ${job.deskripsi}`.slice(0, 155);
    updateDocumentMeta({
      title: `Lowongan ${job.posisi} di ${job.namaPerusahaan} — ${schoolSettings.namaSekolah}`,
      description: desc,
      image: job.logoUrl || schoolSettings.bannerUrl,
      url: shareUrl,
      type: 'website',
      siteName: schoolSettings.namaSekolah,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'JobPosting',
        title: job.posisi,
        description: job.deskripsi,
        employmentType: job.jenisPekerjaan,
        validThrough: job.batasAkhir,
        hiringOrganization: {
          '@type': 'Organization',
          name: job.namaPerusahaan,
        },
        jobLocation: {
          '@type': 'Place',
          address: job.lokasiKerja,
        },
      },
    });
    return () => {
      applyDefaultSchoolMeta(schoolSettings);
    };
  }, [job, schoolSettings, shareUrl]);

  if (notFound) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold">Lowongan Tidak Ditemukan</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Lowongan kerja mungkin sudah diarsipkan atau belum diverifikasi Admin BKK.
        </p>
        <Link to="/lowongan" className="inline-block px-4 py-2 rounded-lg bg-[#15803D] text-white text-sm font-semibold">
          Lihat Semua Lowongan
        </Link>
      </div>
    );
  }

  if (!job) {
    return <div className="max-w-3xl mx-auto px-4 py-16 text-sm text-slate-500">Memuat detail lowongan...</div>;
  }

  const effectiveStatus = getEffectiveJobStatus(job);
  const isClosed =
    effectiveStatus === 'Closed' ||
    effectiveStatus === 'Expired' ||
    isJobDeadlinePassed(job.batasAkhir);
  const existingApp = myApplications.find((app) => app.jobId === job.id);
  const shareText = `Info Loker BKK SMK PGRI 1 Taman: ${job.posisi} di ${job.namaPerusahaan}. Cek syarat & cara melamar di: ${shareUrl}`;

  const handleQuickApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isClosed) return;
    setSubmitting(true);
    const res = await adapter.createJobApplication({
      jobId: job.id,
      suratLamaran: coverLetter,
      cvFileName,
      cvUrl: cvUrl || `#${cvFileName}`,
      email: alumniProfile?.email || '',
      nomorWhatsapp: alumniProfile?.nomorWhatsapp || '',
      alamat: alumniProfile?.alamat || '',
      keahlian: alumniProfile?.keahlian || [],
      attachedCertificates: alumniProfile?.sertifikatList || [],
    });
    setSubmitting(false);
    if (res.success) {
      if (res.data) setMyApplications((prev) => [res.data!, ...prev]);
      showToast(res.message || 'Lamaran berhasil diajukan.', 'success');
    } else {
      showToast(res.error || 'Gagal mengajukan lamaran.', 'error');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <nav className="text-xs text-slate-500 flex items-center gap-2">
        <Link to="/" className="hover:text-[#0F294A]">Beranda</Link>
        <span>/</span>
        <Link to="/bkk" className="hover:text-[#0F294A]">BKK</Link>
        <span>/</span>
        <Link to="/lowongan" className="hover:text-[#0F294A]">Lowongan Kerja</Link>
        <span>/</span>
        <span className="truncate max-w-[240px] text-slate-900 dark:text-white font-medium">{job.posisi}</span>
      </nav>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
        <header className="space-y-3 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#15803D]">
              {job.jenisPekerjaan} · {job.kategoriNama}
            </span>
            {isClosed ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900 font-semibold">
                <Lock className="w-3 h-3" /> Lowongan Ditutup
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900 font-semibold">
                Dibuka
              </span>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {job.posisi}
          </h1>
          <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Building2 className="w-4 h-4 text-slate-400" /> {job.namaPerusahaan}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-slate-400" /> {job.lokasiKerja}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Calendar className="w-4 h-4 text-slate-400" /> Batas akhir: {formatTanggalId(job.batasAkhir)}
            </span>
          </div>
        </header>

        <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white mb-1">
              Deskripsi Pekerjaan
            </h2>
            <p>{job.deskripsi}</p>
          </div>
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white mb-1">
              Kualifikasi
            </h2>
            <p>{job.kualifikasi}</p>
          </div>
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white mb-1">
              Persyaratan Dokumen
            </h2>
            <p>{job.persyaratan}</p>
          </div>
          <p className="text-xs text-slate-500">
            Jurusan yang dibutuhkan: <strong className="text-slate-800 dark:text-slate-200">{job.jurusanDibutuhkan.join(', ')}</strong>
            {job.gajiOpsional ? ` · Kisaran Gaji: ${job.gajiOpsional}` : ''}
          </p>
        </div>

        <ShareButtons
          url={shareUrl}
          shareText={shareText}
          heading="Bagikan Info Lowongan Kerja Ini"
        />

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          {isClosed ? (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex items-center gap-2 text-xs text-red-700 dark:text-red-300">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Pendaftaran lowongan kerja ini telah ditutup ({formatTanggalId(job.batasAkhir)}).</span>
            </div>
          ) : session?.user.role === 'ALUMNI' ? (
            existingApp ? (
              <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-700 dark:text-slate-200">
                  Anda sudah melamar lowongan ini · Status: <strong>{existingApp.statusSeleksi}</strong>
                </p>
                <Link
                  to="/dashboard/lamaran"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white text-center"
                >
                  Lihat Status Lamaran
                </Link>
              </div>
            ) : (
              <form onSubmit={handleQuickApply} className="space-y-3">
                <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                  Lamar Cepat dengan Profil Alumni
                </h3>
                <textarea
                  rows={3}
                  required
                  value={coverLetter}
                  onChange={(e) => setCoverLetter(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Link
                    to={`/lowongan?job=${job.id}`}
                    className="text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    Atau sesuaikan berkas PDF lengkap →
                  </Link>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {submitting ? 'Mengirim...' : 'Kirim Lamaran Sekarang'}
                  </button>
                </div>
              </form>
            )
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                Masuk menggunakan akun <strong>Alumni Terverifikasi</strong> untuk melamar lowongan ini secara langsung.
              </span>
              <Link
                to="/login"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white whitespace-nowrap text-center"
              >
                Masuk Sebagai Alumni
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
