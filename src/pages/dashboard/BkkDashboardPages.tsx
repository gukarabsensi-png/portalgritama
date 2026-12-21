import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  Check,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import {
  ApplicationStatus,
  CareerEvent,
  Company,
  JobApplication,
  JobCategory,
  JobStatus,
  JobType,
  JobVacancy,
  RecruitmentSchedule,
} from '../../types/portal';
import {
  canViewSpecificCompanyContact,
  formatTanggalId,
  getEffectiveJobStatus,
  isJobDeadlinePassed,
} from '../../utils/security';
import { subscribeSwrUpdates } from '../../utils/swrCache';

export function BkkOverviewPage() {
  const { adapter, session, showToast, askConfirm } = usePortal();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [jobs, setJobs] = useState<JobVacancy[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [events, setEvents] = useState<CareerEvent[]>([]);
  const [schedules, setSchedules] = useState<RecruitmentSchedule[]>([]);

  // Search & filter states
  const [eventSearch, setEventSearch] = useState('');
  const [eventStatusFilter, setEventStatusFilter] = useState<'ALL' | CareerEvent['status']>('ALL');
  const [scheduleSearch, setScheduleSearch] = useState('');
  const [scheduleStatusFilter, setScheduleStatusFilter] = useState<'ALL' | RecruitmentSchedule['status']>('ALL');

  // CareerEvent Create/Edit Modal
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [savingEvent, setSavingEvent] = useState(false);
  const [eventForm, setEventForm] = useState<{
    judul: string;
    jenis: CareerEvent['jenis'];
    tanggal: string;
    waktu: string;
    lokasi: string;
    perusahaanPesertaIds: string[];
    deskripsi: string;
    laporanRingkas: string;
    status: CareerEvent['status'];
  }>({
    judul: '',
    jenis: 'Job Fair',
    tanggal: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    waktu: '08:00 - 15:00 WIB',
    lokasi: 'Aula Utama Sekolah',
    perusahaanPesertaIds: [],
    deskripsi: '',
    laporanRingkas: '',
    status: 'Akan Datang',
  });

  // RecruitmentSchedule Create/Edit Modal
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleForm, setScheduleForm] = useState<{
    companyId: string;
    jobId: string;
    posisi: string;
    tahap: string;
    tanggal: string;
    waktu: string;
    lokasi: string;
    pic: string;
    status: RecruitmentSchedule['status'];
  }>({
    companyId: '',
    jobId: '',
    posisi: '',
    tahap: 'Seleksi Administrasi & Wawancara HRD',
    tanggal: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    waktu: '09:00 - 14:00 WIB',
    lokasi: 'Ruang BKK Sekolah',
    pic: '',
    status: 'Terjadwal',
  });

  const load = async () => {
    const snapRes = await adapter.getDashboardSnapshot();
    if (snapRes.success && snapRes.data) {
      setCompanies(snapRes.data.companies || []);
      setJobs(snapRes.data.jobVacancies || []);
      setApplications(snapRes.data.jobApplications || []);
      setEvents(snapRes.data.careerEvents || []);
      setSchedules(snapRes.data.recruitmentSchedules || []);
    }
  };

  useEffect(() => {
    load();
    const unsub = subscribeSwrUpdates((key) => {
      if (
        key.startsWith('snapshot:') ||
        key.startsWith('companies:') ||
        key.startsWith('jobs:') ||
        key.startsWith('jobApps:') ||
        key === 'careerEvents' ||
        key === 'recruitmentSchedules'
      ) {
        load();
      }
    });
    return unsub;
  }, [adapter]);

  const role = session?.user.role;
  const canManageBkk = role === 'SUPER_ADMIN' || role === 'ADMIN_UTAMA' || role === 'ADMIN_BKK';
  const canManageSchedule = canManageBkk || role === 'PERUSAHAAN';

  const openCreateEventModal = () => {
    setEditingEventId(null);
    setEventForm({
      judul: '',
      jenis: 'Job Fair',
      tanggal: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      waktu: '08:00 - 15:00 WIB',
      lokasi: 'Aula Utama Sekolah',
      perusahaanPesertaIds: companies.slice(0, 2).map((c) => c.id),
      deskripsi: '',
      laporanRingkas: '',
      status: 'Akan Datang',
    });
    setEventModalOpen(true);
  };

  const openEditEventModal = (evt: CareerEvent) => {
    setEditingEventId(evt.id);
    setEventForm({
      judul: evt.judul || '',
      jenis: evt.jenis || 'Job Fair',
      tanggal: evt.tanggal || new Date().toISOString().slice(0, 10),
      waktu: evt.waktu || '',
      lokasi: evt.lokasi || '',
      perusahaanPesertaIds: evt.perusahaanPesertaIds || [],
      deskripsi: evt.deskripsi || '',
      laporanRingkas: evt.laporanRingkas || '',
      status: evt.status || 'Akan Datang',
    });
    setEventModalOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEvent(true);
    try {
      const payload = {
        judul: eventForm.judul.trim(),
        jenis: eventForm.jenis,
        tanggal: eventForm.tanggal,
        waktu: eventForm.waktu.trim(),
        lokasi: eventForm.lokasi.trim(),
        perusahaanPesertaIds: eventForm.perusahaanPesertaIds,
        deskripsi: eventForm.deskripsi.trim(),
        laporanRingkas: eventForm.laporanRingkas.trim() || undefined,
        status: eventForm.status,
      };
      const res = editingEventId
        ? await adapter.updateCareerEvent(editingEventId, payload)
        : await adapter.createCareerEvent(payload);

      if (res.success) {
        showToast(
          res.message || (editingEventId ? 'Agenda karir diperbarui.' : 'Agenda karir ditambahkan.'),
          'success'
        );
        setEventModalOpen(false);
        setEditingEventId(null);
        await load();
      } else {
        showToast(res.error || 'Gagal menyimpan agenda karir.', 'error');
      }
    } finally {
      setSavingEvent(false);
    }
  };

  const handleDeleteEvent = (evt: CareerEvent) => {
    askConfirm({
      title: 'Hapus Agenda Karir',
      message: `Hapus agenda "${evt.judul}" (${evt.jenis})? Data pendaftaran peserta pada agenda ini juga akan terhapus.`,
      confirmLabel: 'Hapus',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.deleteCareerEvent(evt.id);
        if (res.success) {
          showToast(res.message || 'Agenda karir dihapus.', 'info');
          await load();
        } else {
          showToast(res.error || 'Gagal menghapus agenda karir.', 'error');
        }
      },
    });
  };

  const toggleParticipantCompany = (companyId: string) => {
    setEventForm((prev) => {
      const exists = prev.perusahaanPesertaIds.includes(companyId);
      return {
        ...prev,
        perusahaanPesertaIds: exists
          ? prev.perusahaanPesertaIds.filter((id) => id !== companyId)
          : [...prev.perusahaanPesertaIds, companyId],
      };
    });
  };

  const openCreateScheduleModal = () => {
    const defaultCompanyId =
      role === 'PERUSAHAAN' ? session?.user.companyId || '' : companies[0]?.id || '';
    const defaultCompanyJobs = jobs.filter((j) => j.companyId === defaultCompanyId);
    const defaultJob = defaultCompanyJobs[0];
    setEditingScheduleId(null);
    setScheduleForm({
      companyId: defaultCompanyId,
      jobId: defaultJob?.id || '',
      posisi: defaultJob?.posisi || '',
      tahap: 'Tes Tulis & Wawancara HRD',
      tanggal: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      waktu: '09:00 - 14:00 WIB',
      lokasi: 'Ruang BKK Sekolah',
      pic: '',
      status: 'Terjadwal',
    });
    setScheduleModalOpen(true);
  };

  const openEditScheduleModal = (sch: RecruitmentSchedule) => {
    setEditingScheduleId(sch.id);
    setScheduleForm({
      companyId: sch.companyId || '',
      jobId: sch.jobId || '',
      posisi: sch.posisi || '',
      tahap: sch.tahap || '',
      tanggal: sch.tanggal || new Date().toISOString().slice(0, 10),
      waktu: sch.waktu || '',
      lokasi: sch.lokasi || '',
      pic: sch.pic || '',
      status: sch.status || 'Terjadwal',
    });
    setScheduleModalOpen(true);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSchedule(true);
    try {
      const comp = companies.find((c) => c.id === scheduleForm.companyId);
      const payload = {
        companyId: scheduleForm.companyId,
        namaPerusahaan: comp?.namaPerusahaan || 'Mitra Industri',
        jobId: scheduleForm.jobId,
        posisi: scheduleForm.posisi.trim(),
        tahap: scheduleForm.tahap.trim(),
        tanggal: scheduleForm.tanggal,
        waktu: scheduleForm.waktu.trim(),
        lokasi: scheduleForm.lokasi.trim(),
        pic: scheduleForm.pic.trim(),
        status: scheduleForm.status,
      };
      const res = editingScheduleId
        ? await adapter.updateRecruitmentSchedule(editingScheduleId, payload)
        : await adapter.createRecruitmentSchedule(payload);

      if (res.success) {
        showToast(
          res.message ||
            (editingScheduleId ? 'Jadwal rekrutmen diperbarui.' : 'Jadwal rekrutmen ditambahkan.'),
          'success'
        );
        setScheduleModalOpen(false);
        setEditingScheduleId(null);
        await load();
      } else {
        showToast(res.error || 'Gagal menyimpan jadwal rekrutmen.', 'error');
      }
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleDeleteSchedule = (sch: RecruitmentSchedule) => {
    askConfirm({
      title: 'Hapus Jadwal Rekrutmen',
      message: `Hapus jadwal rekrutmen ${sch.namaPerusahaan} untuk posisi "${sch.posisi}"?`,
      confirmLabel: 'Hapus',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.deleteRecruitmentSchedule(sch.id);
        if (res.success) {
          showToast(res.message || 'Jadwal rekrutmen dihapus.', 'info');
          await load();
        } else {
          showToast(res.error || 'Gagal menghapus jadwal rekrutmen.', 'error');
        }
      },
    });
  };

  const visibleEvents = events.filter((evt) => {
    if (eventStatusFilter !== 'ALL' && evt.status !== eventStatusFilter) return false;
    if (eventSearch.trim()) {
      const q = eventSearch.trim().toLowerCase();
      return (
        evt.judul.toLowerCase().includes(q) ||
        evt.jenis.toLowerCase().includes(q) ||
        evt.lokasi.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const visibleSchedules = schedules
    .filter((s) => (role === 'PERUSAHAAN' ? s.companyId === session?.user.companyId : true))
    .filter((s) => {
      if (scheduleStatusFilter !== 'ALL' && s.status !== scheduleStatusFilter) return false;
      if (scheduleSearch.trim()) {
        const q = scheduleSearch.trim().toLowerCase();
        return (
          s.namaPerusahaan.toLowerCase().includes(q) ||
          s.posisi.toLowerCase().includes(q) ||
          s.tahap.toLowerCase().includes(q) ||
          s.lokasi.toLowerCase().includes(q)
        );
      }
      return true;
    });

  const companyJobsForForm = jobs.filter((j) =>
    scheduleForm.companyId ? j.companyId === scheduleForm.companyId : true
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Dashboard Bursa Kerja Khusus (BKK)
          </h1>
          <p className="text-xs text-slate-500">
            Kelola perusahaan mitra, lowongan kerja, lamaran pelamar, agenda job fair, serta jadwal rekrutmen perusahaan.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/dashboard/perusahaan"
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Kelola Perusahaan
          </Link>
          <Link
            to="/dashboard/lowongan"
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800"
          >
            Kelola Lowongan
          </Link>
          <Link
            to="/dashboard/lamaran"
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Seleksi Lamaran
          </Link>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/dashboard/perusahaan"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-[#0F294A] transition-colors"
        >
          <p className="text-xs text-slate-500">Perusahaan Mitra</p>
          <p className="font-mono text-2xl font-bold mt-1 tabular-nums">{companies.length}</p>
        </Link>
        <Link
          to="/dashboard/lowongan"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-[#15803D] transition-colors"
        >
          <p className="text-xs text-slate-500">Lowongan Aktif</p>
          <p className="font-mono text-2xl font-bold mt-1 tabular-nums text-[#15803D]">
            {jobs.filter((j) => j.status === 'Active').length}
          </p>
        </Link>
        <Link
          to="/dashboard/lamaran"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-[#2563EB] transition-colors"
        >
          <p className="text-xs text-slate-500">Total Lamaran Masuk</p>
          <p className="font-mono text-2xl font-bold mt-1 tabular-nums">{applications.length}</p>
        </Link>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500">Agenda &amp; Jadwal Rekrutmen</p>
          <p className="font-mono text-2xl font-bold mt-1 tabular-nums">{events.length + schedules.length}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Career Events CRUD Panel */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="font-semibold text-base flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#15803D]" /> Agenda Job Fair &amp; Pelatihan Kerja
              </h2>
              <p className="text-[11px] text-slate-500">Kelola kegiatan bursa kerja, campus hiring, dan pembekalan.</p>
            </div>
            {canManageBkk && (
              <button
                type="button"
                onClick={openCreateEventModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Agenda
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={eventSearch ?? ''}
                onChange={(e) => setEventSearch(e.target.value)}
                placeholder="Cari judul atau lokasi agenda..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <select
              value={eventStatusFilter || 'ALL'}
              onChange={(e) => setEventStatusFilter(e.target.value as 'ALL' | CareerEvent['status'])}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="ALL">Semua Status</option>
              <option value="Akan Datang">Akan Datang</option>
              <option value="Berlangsung">Berlangsung</option>
              <option value="Selesai">Selesai</option>
            </select>
          </div>

          <div className="space-y-3">
            {visibleEvents.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Belum ada agenda job fair atau pelatihan kerja yang sesuai.
              </p>
            ) : (
              visibleEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="p-3.5 rounded-lg border border-slate-100 dark:border-slate-800 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-semibold text-[#15803D]">{evt.jenis}</span>
                        <span>·</span>
                        <span className="text-slate-500">
                          {formatTanggalId(evt.tanggal)} {evt.waktu ? `(${evt.waktu})` : ''}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-semibold ${
                            evt.status === 'Selesai'
                              ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                              : evt.status === 'Berlangsung'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/50 dark:text-blue-300'
                          }`}
                        >
                          {evt.status}
                        </span>
                      </div>
                      <p className="font-semibold text-sm text-slate-900 dark:text-white">{evt.judul}</p>
                      <p className="text-xs text-slate-500">{evt.lokasi}</p>
                      {evt.deskripsi && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{evt.deskripsi}</p>
                      )}
                      {evt.perusahaanPesertaIds && evt.perusahaanPesertaIds.length > 0 && (
                        <p className="text-[11px] text-slate-500">
                          Mitra terlibat: {evt.perusahaanPesertaIds.length} perusahaan
                        </p>
                      )}
                    </div>
                    {canManageBkk && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditEventModal(evt)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                          title="Edit agenda"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[#2563EB]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(evt)}
                          className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                          title="Hapus agenda"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recruitment Schedule CRUD Panel */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="font-semibold text-base flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#2563EB]" /> Jadwal Rekrutmen Perusahaan
              </h2>
              <p className="text-[11px] text-slate-500">Atur jadwal psikotes, tes teknis, dan wawancara HRD.</p>
            </div>
            {canManageSchedule && (
              <button
                type="button"
                onClick={openCreateScheduleModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69]"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Jadwal
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={scheduleSearch ?? ''}
                onChange={(e) => setScheduleSearch(e.target.value)}
                placeholder="Cari perusahaan, posisi, atau tahap..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <select
              value={scheduleStatusFilter || 'ALL'}
              onChange={(e) =>
                setScheduleStatusFilter(e.target.value as 'ALL' | RecruitmentSchedule['status'])
              }
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="ALL">Semua Status</option>
              <option value="Terjadwal">Terjadwal</option>
              <option value="Selesai">Selesai</option>
              <option value="Ditunda">Ditunda</option>
            </select>
          </div>

          <div className="space-y-3">
            {visibleSchedules.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Belum ada jadwal rekrutmen perusahaan yang tercatat.
              </p>
            ) : (
              visibleSchedules.map((s) => {
                const canEditThis =
                  canManageBkk || (role === 'PERUSAHAAN' && s.companyId === session?.user.companyId);
                return (
                  <div
                    key={s.id}
                    className="p-3.5 rounded-lg border border-slate-100 dark:border-slate-800 text-xs space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-sm text-slate-900 dark:text-white">
                            {s.namaPerusahaan} — {s.posisi}
                          </p>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              s.status === 'Selesai'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : s.status === 'Ditunda'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                                : 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/50 dark:text-blue-300'
                            }`}
                          >
                            {s.status}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">
                          {s.tahap} · {formatTanggalId(s.tanggal)} {s.waktu ? `(${s.waktu})` : ''}
                        </p>
                        <p className="text-slate-500">
                          Lokasi: {s.lokasi} {s.pic ? `· PIC: ${s.pic}` : ''}
                        </p>
                      </div>
                      {canEditThis && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditScheduleModal(s)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                            title="Edit jadwal"
                          >
                            <Pencil className="w-3.5 h-3.5 text-[#2563EB]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSchedule(s)}
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                            title="Hapus jadwal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Modal Tambah / Edit Agenda Karir */}
      {eventModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#15803D]" />
                {editingEventId ? 'Edit Agenda Karir / Job Fair' : 'Tambah Agenda Karir / Job Fair'}
              </h2>
              <button type="button" onClick={() => setEventModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Judul Kegiatan *</label>
                <input
                  type="text"
                  required
                  value={eventForm.judul ?? ''}
                  onChange={(e) => setEventForm({ ...eventForm, judul: e.target.value })}
                  placeholder="Contoh: Bursa Kerja & Campus Hiring 2026"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Jenis Kegiatan</label>
                  <select
                    value={eventForm.jenis || 'Job Fair'}
                    onChange={(e) =>
                      setEventForm({ ...eventForm, jenis: e.target.value as CareerEvent['jenis'] })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Job Fair">Job Fair</option>
                    <option value="Campus Hiring">Campus Hiring</option>
                    <option value="Pelatihan Kerja">Pelatihan Kerja</option>
                    <option value="Seminar Karir">Seminar Karir</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tanggal *</label>
                  <input
                    type="date"
                    required
                    value={eventForm.tanggal ?? ''}
                    onChange={(e) => setEventForm({ ...eventForm, tanggal: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Status</label>
                  <select
                    value={eventForm.status || 'Akan Datang'}
                    onChange={(e) =>
                      setEventForm({ ...eventForm, status: e.target.value as CareerEvent['status'] })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Akan Datang">Akan Datang</option>
                    <option value="Berlangsung">Berlangsung</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Waktu</label>
                  <input
                    type="text"
                    value={eventForm.waktu ?? ''}
                    onChange={(e) => setEventForm({ ...eventForm, waktu: e.target.value })}
                    placeholder="08:00 - 15:00 WIB"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Lokasi *</label>
                  <input
                    type="text"
                    required
                    value={eventForm.lokasi ?? ''}
                    onChange={(e) => setEventForm({ ...eventForm, lokasi: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              {companies.length > 0 && (
                <div>
                  <label className="block text-xs font-medium mb-1.5">Perusahaan Mitra Peserta</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-32 overflow-y-auto p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                    {companies.map((c) => (
                      <label key={c.id} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean((eventForm.perusahaanPesertaIds || []).includes(c.id))}
                          onChange={() => toggleParticipantCompany(c.id)}
                        />
                        <span className="truncate">{c.namaPerusahaan}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium mb-1">Deskripsi Kegiatan *</label>
                <textarea
                  rows={2}
                  required
                  value={eventForm.deskripsi ?? ''}
                  onChange={(e) => setEventForm({ ...eventForm, deskripsi: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Ringkasan / Laporan Pelaksanaan (Opsional)</label>
                <textarea
                  rows={2}
                  value={eventForm.laporanRingkas ?? ''}
                  onChange={(e) => setEventForm({ ...eventForm, laporanRingkas: e.target.value })}
                  placeholder="Catatan hasil kegiatan setelah selesai dilaksanakan"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEventModalOpen(false)}
                  className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEvent}
                  className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white disabled:opacity-50"
                >
                  {savingEvent ? 'Menyimpan...' : editingEventId ? 'Simpan Perubahan' : 'Simpan Agenda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Jadwal Rekrutmen */}
      {scheduleModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-[#2563EB]" />
                {editingScheduleId ? 'Edit Jadwal Rekrutmen' : 'Tambah Jadwal Rekrutmen'}
              </h2>
              <button type="button" onClick={() => setScheduleModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSchedule} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Perusahaan *</label>
                  <select
                    required
                    disabled={role === 'PERUSAHAAN'}
                    value={scheduleForm.companyId ?? ''}
                    onChange={(e) => {
                      const nextCid = e.target.value;
                      const firstJob = jobs.find((j) => j.companyId === nextCid);
                      setScheduleForm({
                        ...scheduleForm,
                        companyId: nextCid,
                        jobId: firstJob?.id || '',
                        posisi: firstJob?.posisi || scheduleForm.posisi,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-70"
                  >
                    <option value="">-- Pilih Perusahaan --</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.namaPerusahaan}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Lowongan Terkait (Opsional)</label>
                  <select
                    value={scheduleForm.jobId ?? ''}
                    onChange={(e) => {
                      const jid = e.target.value;
                      const matched = jobs.find((j) => j.id === jid);
                      setScheduleForm({
                        ...scheduleForm,
                        jobId: jid,
                        posisi: matched ? matched.posisi : scheduleForm.posisi,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="">-- Ketik posisi manual --</option>
                    {companyJobsForForm.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.posisi} ({j.status})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Posisi yang Direkrut *</label>
                  <input
                    type="text"
                    required
                    value={scheduleForm.posisi ?? ''}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, posisi: e.target.value })}
                    placeholder="Contoh: Teknisi Otomasi PLC"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tahap Seleksi *</label>
                  <input
                    type="text"
                    required
                    value={scheduleForm.tahap ?? ''}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, tahap: e.target.value })}
                    placeholder="Contoh: Psikotes & Wawancara HRD"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Tanggal *</label>
                  <input
                    type="date"
                    required
                    value={scheduleForm.tanggal ?? ''}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, tanggal: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Waktu *</label>
                  <input
                    type="text"
                    required
                    value={scheduleForm.waktu ?? ''}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, waktu: e.target.value })}
                    placeholder="09:00 - 14:00 WIB"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Status</label>
                  <select
                    value={scheduleForm.status || 'Terjadwal'}
                    onChange={(e) =>
                      setScheduleForm({
                        ...scheduleForm,
                        status: e.target.value as RecruitmentSchedule['status'],
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Terjadwal">Terjadwal</option>
                    <option value="Selesai">Selesai</option>
                    <option value="Ditunda">Ditunda</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Lokasi Seleksi *</label>
                  <input
                    type="text"
                    required
                    value={scheduleForm.lokasi ?? ''}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, lokasi: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Penanggung Jawab (PIC) *</label>
                  <input
                    type="text"
                    required
                    value={scheduleForm.pic ?? ''}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, pic: e.target.value })}
                    placeholder="Nama PIC BKK / HRD"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(false)}
                  className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingSchedule}
                  className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white disabled:opacity-50"
                >
                  {savingSchedule ? 'Menyimpan...' : editingScheduleId ? 'Simpan Perubahan' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function CompaniesManagerPage() {
  const { adapter, session, showToast, askConfirm } = usePortal();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | Company['statusKemitraan']>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    namaPerusahaan: '',
    bidangUsaha: '',
    alamat: '',
    website: 'https://',
    logoUrl: '',
    namaHrd: '',
    emailHrd: '',
    nomorWhatsapp: '',
    statusKemitraan: 'Mitra Aktif' as Company['statusKemitraan'],
    deskripsi: '',
  });

  const load = async () => {
    const res = await adapter.getCompanies();
    if (res.success && res.data) {
      if (session?.user.role === 'PERUSAHAAN') {
        setCompanies(res.data.filter((c) => c.id === session.user.companyId));
      } else {
        setCompanies(res.data);
      }
    }
  };

  useEffect(() => {
    load();
  }, [adapter, session?.user.companyId]);

  const canCreate =
    session?.user.role === 'SUPER_ADMIN' ||
    session?.user.role === 'ADMIN_UTAMA' ||
    session?.user.role === 'ADMIN_BKK';
  const canEditCompany = canCreate || session?.user.role === 'PERUSAHAAN';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = editingId
      ? await adapter.updateCompany(editingId, form)
      : await adapter.createCompany(form);
    if (res.success) {
      showToast(res.message || 'Data perusahaan disimpan.', 'success');
      setModalOpen(false);
      await load();
    } else {
      showToast(res.error || 'Gagal menyimpan.', 'error');
    }
  };

  const filtered = companies.filter((c) => {
    if (statusFilter !== 'ALL' && c.statusKemitraan !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        c.namaPerusahaan.toLowerCase().includes(q) ||
        c.bidangUsaha.toLowerCase().includes(q) ||
        c.alamat.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Data Perusahaan Mitra</h1>
          <p className="text-xs text-slate-500">Kelola profil industri, kontak HRD, dan status kemitraan BKK.</p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm({
                namaPerusahaan: '',
                bidangUsaha: '',
                alamat: '',
                website: 'https://',
                logoUrl: '',
                namaHrd: '',
                emailHrd: '',
                nomorWhatsapp: '',
                statusKemitraan: 'Mitra Aktif',
                deskripsi: '',
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800"
          >
            <Plus className="w-4 h-4" /> Tambah Perusahaan
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search ?? ''}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama perusahaan atau bidang usaha..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <select
          value={statusFilter || 'ALL'}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | Company['statusKemitraan'])}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="ALL">Semua Status Kemitraan</option>
          <option value="Mitra Strategis">Mitra Strategis</option>
          <option value="Mitra Aktif">Mitra Aktif</option>
          <option value="Calon Mitra">Calon Mitra</option>
          <option value="Nonaktif">Nonaktif</option>
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
            Tidak ada perusahaan mitra yang sesuai dengan filter.
          </div>
        ) : (
          filtered.map((c) => (
            <div
              key={c.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[#0F294A] text-white font-bold text-xs flex items-center justify-center">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-base text-slate-900 dark:text-white">{c.namaPerusahaan}</h2>
                    <p className="text-xs text-slate-500">{c.bidangUsaha}</p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#15803D]">{c.statusKemitraan}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{c.deskripsi}</p>
              {canViewSpecificCompanyContact(session?.user, c.id) && (
                <p className="text-xs text-slate-500">
                  HRD: {c.namaHrd} · {c.emailHrd} · WA {c.nomorWhatsapp}
                </p>
              )}
              {canEditCompany && (
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(c.id);
                      setForm({
                        namaPerusahaan: c.namaPerusahaan || '',
                        bidangUsaha: c.bidangUsaha || '',
                        alamat: c.alamat || '',
                        website: c.website || '',
                        logoUrl: c.logoUrl || '',
                        namaHrd: c.namaHrd || '',
                        emailHrd: c.emailHrd || '',
                        nomorWhatsapp: c.nomorWhatsapp || '',
                        statusKemitraan: c.statusKemitraan || 'Mitra Aktif',
                        deskripsi: c.deskripsi || '',
                      });
                      setModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#2563EB]" /> Edit
                  </button>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() =>
                        askConfirm({
                          title: 'Hapus Perusahaan Mitra',
                          message: `Hapus ${c.namaPerusahaan} dari daftar mitra BKK?`,
                          danger: true,
                          onConfirm: async () => {
                            await adapter.deleteCompany(c.id);
                            showToast('Perusahaan dihapus.', 'info');
                            await load();
                          },
                        })
                      }
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                      title="Hapus perusahaan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-lg">{editingId ? 'Edit Perusahaan' : 'Tambah Perusahaan Mitra'}</h2>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Nama Perusahaan *</label>
                <input type="text" required value={form.namaPerusahaan ?? ''} onChange={(e) => setForm({ ...form, namaPerusahaan: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Bidang Usaha *</label>
                <input type="text" required value={form.bidangUsaha ?? ''} onChange={(e) => setForm({ ...form, bidangUsaha: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Status Kemitraan</label>
                <select value={form.statusKemitraan || 'Mitra Aktif'} onChange={(e) => setForm({ ...form, statusKemitraan: e.target.value as Company['statusKemitraan'] })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="Mitra Strategis">Mitra Strategis</option>
                  <option value="Mitra Aktif">Mitra Aktif</option>
                  <option value="Calon Mitra">Calon Mitra</option>
                  <option value="Nonaktif">Nonaktif</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Nama HRD *</label>
                <input type="text" required value={form.namaHrd ?? ''} onChange={(e) => setForm({ ...form, namaHrd: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Email HRD *</label>
                <input type="email" required value={form.emailHrd ?? ''} onChange={(e) => setForm({ ...form, emailHrd: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">WhatsApp HRD</label>
                <input type="text" value={form.nomorWhatsapp ?? ''} onChange={(e) => setForm({ ...form, nomorWhatsapp: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Website</label>
                <input type="url" value={form.website ?? ''} onChange={(e) => setForm({ ...form, website: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Alamat *</label>
                <input type="text" required value={form.alamat ?? ''} onChange={(e) => setForm({ ...form, alamat: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Deskripsi</label>
                <textarea rows={2} value={form.deskripsi ?? ''} onChange={(e) => setForm({ ...form, deskripsi: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700">Batal</button>
                <button type="submit" className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function JobsManagerPage() {
  const { adapter, session, schoolSettings, showToast, askConfirm } = usePortal();
  const [jobs, setJobs] = useState<JobVacancy[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [categories, setCategories] = useState<JobCategory[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | JobStatus>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const defaultMajorsText = (schoolSettings.kompetensiJurusan || []).slice(0, 2).join(', ');

  const [form, setForm] = useState({
    companyId: '',
    posisi: '',
    categoryId: 'JCAT-01',
    deskripsi: '',
    kualifikasi: '',
    persyaratan: 'CV terbaru, ijazah/SKL, sertifikat kompetensi.',
    jurusanText: defaultMajorsText || 'Rekayasa Perangkat Lunak, Teknik Komputer dan Jaringan',
    lokasiKerja: 'Bandung',
    jenisPekerjaan: 'Full Time' as JobType,
    tanggalPublikasi: new Date().toISOString().slice(0, 10),
    batasAkhir: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    linkPendaftaran: '',
    kontakHrd: '',
    status: 'Active' as JobStatus,
  });

  const load = async () => {
    const snapRes = await adapter.getDashboardSnapshot();
    if (snapRes.success && snapRes.data) {
      const allJobs = snapRes.data.jobVacancies || [];
      if (session?.user.role === 'PERUSAHAAN') {
        setJobs(allJobs.filter((j) => j.companyId === session.user.companyId));
      } else {
        setJobs(allJobs);
      }
      const compList = snapRes.data.companies || [];
      setCompanies(compList);
      setForm((prev) => ({
        ...prev,
        companyId: prev.companyId || session?.user.companyId || compList[0]?.id || '',
        kontakHrd: prev.kontakHrd || compList[0]?.emailHrd || '',
      }));
      setCategories(snapRes.data.jobCategories || []);
    }
  };

  useEffect(() => {
    load();
    const unsub = subscribeSwrUpdates((key) => {
      if (
        key.startsWith('snapshot:') ||
        key.startsWith('jobs:') ||
        key.startsWith('companies:') ||
        key === 'jobCategories'
      ) {
        load();
      }
    });
    return unsub;
  }, [adapter, session?.user.companyId]);

  const role = session?.user.role;
  const canCreate = ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN'].includes(role || '');
  const canVerify = role === 'SUPER_ADMIN' || role === 'ADMIN_UTAMA' || role === 'ADMIN_BKK';
  const isAlumniViewer = role === 'ALUMNI';

  const openCreateModal = () => {
    const defaultCompId = role === 'PERUSAHAAN' ? session?.user.companyId || '' : companies[0]?.id || '';
    const defaultComp = companies.find((c) => c.id === defaultCompId);
    setEditingJobId(null);
    setForm({
      companyId: defaultCompId,
      posisi: '',
      categoryId: categories[0]?.id || 'JCAT-01',
      deskripsi: '',
      kualifikasi: '',
      persyaratan: 'CV terbaru, ijazah/SKL, sertifikat kompetensi.',
      jurusanText: defaultMajorsText || 'Rekayasa Perangkat Lunak, Teknik Komputer dan Jaringan',
      lokasiKerja: 'Bandung',
      jenisPekerjaan: 'Full Time',
      tanggalPublikasi: new Date().toISOString().slice(0, 10),
      batasAkhir: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      linkPendaftaran: '',
      kontakHrd: defaultComp?.emailHrd || '',
      status: role === 'PERUSAHAAN' ? 'Pending' : 'Active',
    });
    setModalOpen(true);
  };

  const openEditModal = (job: JobVacancy) => {
    setEditingJobId(job.id);
    setForm({
      companyId: job.companyId || '',
      posisi: job.posisi || '',
      categoryId: job.categoryId || categories[0]?.id || 'CAT-01',
      deskripsi: job.deskripsi || '',
      kualifikasi: job.kualifikasi || '',
      persyaratan: job.persyaratan || '',
      jurusanText: (job.jurusanDibutuhkan || []).join(', '),
      lokasiKerja: job.lokasiKerja || '',
      jenisPekerjaan: job.jenisPekerjaan || 'Full Time',
      tanggalPublikasi: job.tanggalPublikasi || new Date().toISOString().slice(0, 10),
      batasAkhir: job.batasAkhir || new Date().toISOString().slice(0, 10),
      linkPendaftaran: job.linkPendaftaran || '',
      kontakHrd: job.kontakHrd || '',
      status: job.status || 'Active',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const company = companies.find((c) => c.id === form.companyId);
      const cat = categories.find((c) => c.id === form.categoryId);
      const payload = {
        companyId: form.companyId,
        namaPerusahaan: company?.namaPerusahaan || 'Mitra Industri',
        logoUrl: company?.logoUrl || '',
        posisi: form.posisi.trim(),
        categoryId: form.categoryId,
        kategoriNama: cat?.nama || 'Umum',
        deskripsi: form.deskripsi.trim(),
        kualifikasi: form.kualifikasi.trim(),
        persyaratan: form.persyaratan.trim(),
        jurusanDibutuhkan: form.jurusanText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        lokasiKerja: form.lokasiKerja.trim(),
        jenisPekerjaan: form.jenisPekerjaan,
        tanggalPublikasi: form.tanggalPublikasi,
        batasAkhir: form.batasAkhir,
        linkPendaftaran: form.linkPendaftaran.trim() || undefined,
        kontakHrd: form.kontakHrd.trim() || company?.emailHrd || '',
        status: form.status,
      };

      const res = editingJobId
        ? await adapter.updateJobVacancy(editingJobId, payload)
        : await adapter.createJobVacancy(payload);

      if (res.success) {
        showToast(
          res.message || (editingJobId ? 'Lowongan kerja diperbarui.' : 'Lowongan disimpan.'),
          'success'
        );
        setModalOpen(false);
        setEditingJobId(null);
        await load();
      } else {
        showToast(res.error || 'Gagal menyimpan lowongan.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteJob = (job: JobVacancy) => {
    askConfirm({
      title: 'Hapus Lowongan Kerja',
      message: `Hapus lowongan "${job.posisi}" dari ${job.namaPerusahaan}?`,
      confirmLabel: 'Hapus',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.deleteJobVacancy(job.id);
        if (res.success) {
          showToast(res.message || 'Lowongan dihapus.', 'info');
          await load();
        } else {
          showToast(res.error || 'Gagal menghapus lowongan.', 'error');
        }
      },
    });
  };

  const filtered = jobs.filter((j) => {
    const effectiveStatus = getEffectiveJobStatus(j);
    if (statusFilter !== 'ALL' && effectiveStatus !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        j.posisi.toLowerCase().includes(q) ||
        j.namaPerusahaan.toLowerCase().includes(q) ||
        j.lokasiKerja.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Manajemen Lowongan Kerja</h1>
          <p className="text-xs text-slate-500">
            Kelola, edit, verifikasi, dan hapus lowongan kerja industri mitra BKK.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800"
          >
            <Plus className="w-4 h-4" /> Tambah Lowongan
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search ?? ''}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari posisi, perusahaan, atau lokasi..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <select
          value={statusFilter || 'ALL'}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | JobStatus)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="ALL">Semua Status</option>
          <option value="Active">Active</option>
          <option value="Pending">Pending</option>
          <option value="Closed">Closed</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Posisi &amp; Perusahaan</th>
              <th className="px-4 py-3">Jenis &amp; Lokasi</th>
              <th className="px-4 py-3">Batas Lamaran</th>
              <th className="px-4 py-3">Status</th>
              {(canCreate || isAlumniViewer) && <th className="px-4 py-3 text-right">Aksi</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={canCreate || isAlumniViewer ? 5 : 4} className="px-4 py-8 text-center text-xs text-slate-500">
                  Tidak ada lowongan kerja yang sesuai dengan filter.
                </td>
              </tr>
            ) : (
              filtered.map((job) => {
                const effectiveStatus = getEffectiveJobStatus(job);
                const deadlinePassed = isJobDeadlinePassed(job.batasAkhir);
                const canModifyRow =
                  canVerify || (role === 'PERUSAHAAN' && job.companyId === session?.user.companyId);
                return (
                  <tr key={job.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{job.posisi}</p>
                      <p className="text-xs text-slate-500">{job.namaPerusahaan}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">{job.jenisPekerjaan} · {job.lokasiKerja}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      <span>{formatTanggalId(job.batasAkhir)}</span>
                      {deadlinePassed && (
                        <p className="text-[11px] text-red-600 dark:text-red-400">Lewat batas waktu</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      <span
                        className={
                          effectiveStatus === 'Active'
                            ? 'text-emerald-700'
                            : effectiveStatus === 'Pending'
                            ? 'text-amber-600'
                            : 'text-slate-500'
                        }
                      >
                        {effectiveStatus === 'Closed' ? 'Closed (Ditutup)' : effectiveStatus}
                      </span>
                    </td>
                    {(canCreate || isAlumniViewer) && (
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {isAlumniViewer && (
                            effectiveStatus === 'Active' && !deadlinePassed ? (
                              <Link
                                to={`/lowongan?job=${job.id}`}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800 whitespace-nowrap"
                              >
                                Lihat &amp; Lamar
                              </Link>
                            ) : (
                              <span className="text-xs text-slate-400">Ditutup</span>
                            )
                          )}
                          {canVerify && job.status === 'Pending' && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  await adapter.verifyJobVacancy(job.id, true);
                                  showToast('Lowongan disetujui dan tayang di publik.', 'success');
                                  await load();
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-emerald-600 text-white"
                              >
                                <Check className="w-3.5 h-3.5" /> Setujui
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await adapter.verifyJobVacancy(job.id, false);
                                  showToast('Lowongan ditolak.', 'info');
                                  await load();
                                }}
                                className="px-2.5 py-1 text-xs font-semibold rounded border border-red-200 text-red-600"
                              >
                                Tolak
                              </button>
                            </>
                          )}
                          {canModifyRow && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(job)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                                title="Edit lowongan"
                              >
                                <Pencil className="w-3.5 h-3.5 text-[#2563EB]" /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteJob(job)}
                                className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded"
                                title="Hapus lowongan"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-[#15803D]" />
                {editingJobId ? 'Edit Lowongan Kerja' : 'Tambah Lowongan Kerja'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>

            <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Perusahaan *</label>
                <select
                  value={form.companyId ?? ''}
                  disabled={role === 'PERUSAHAAN'}
                  onChange={(e) => {
                    const cid = e.target.value;
                    const comp = companies.find((c) => c.id === cid);
                    setForm({
                      ...form,
                      companyId: cid,
                      kontakHrd: comp?.emailHrd || form.kontakHrd,
                    });
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-70"
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>{c.namaPerusahaan}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Posisi Pekerjaan *</label>
                <input type="text" required value={form.posisi ?? ''} onChange={(e) => setForm({ ...form, posisi: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Kategori</label>
                <select value={form.categoryId || 'JCAT-01'} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.nama}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Jenis Pekerjaan</label>
                <select value={form.jenisPekerjaan || 'Full Time'} onChange={(e) => setForm({ ...form, jenisPekerjaan: e.target.value as JobType })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="Full Time">Full Time</option>
                  <option value="Part Time">Part Time</option>
                  <option value="Freelance">Freelance</option>
                  <option value="Magang">Magang</option>
                  <option value="Kontrak">Kontrak</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Lokasi Kerja *</label>
                <input type="text" required value={form.lokasiKerja ?? ''} onChange={(e) => setForm({ ...form, lokasiKerja: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Batas Akhir Lamaran *</label>
                <input type="date" required value={form.batasAkhir ?? ''} onChange={(e) => setForm({ ...form, batasAkhir: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              {canVerify && (
                <div>
                  <label className="block text-xs font-medium mb-1">Status Lowongan</label>
                  <select
                    value={form.status || 'Active'}
                    onChange={(e) => setForm({ ...form, status: e.target.value as JobStatus })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Active">Active (Tayang Publik)</option>
                    <option value="Pending">Pending (Menunggu Verifikasi)</option>
                    <option value="Closed">Closed (Ditutup)</option>
                    <option value="Rejected">Rejected (Ditolak)</option>
                  </select>
                </div>
              )}
              {canViewSpecificCompanyContact(session?.user, form.companyId) && (
                <div>
                  <label className="block text-xs font-medium mb-1">Kontak HRD</label>
                  <input
                    type="text"
                    value={form.kontakHrd ?? ''}
                    onChange={(e) => setForm({ ...form, kontakHrd: e.target.value })}
                    placeholder="Email / WhatsApp HRD"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Jurusan yang Dibutuhkan (pisahkan dengan koma)</label>
                <input type="text" value={form.jurusanText ?? ''} onChange={(e) => setForm({ ...form, jurusanText: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Deskripsi Pekerjaan *</label>
                <textarea rows={2} required value={form.deskripsi ?? ''} onChange={(e) => setForm({ ...form, deskripsi: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Kualifikasi *</label>
                <textarea rows={2} required value={form.kualifikasi ?? ''} onChange={(e) => setForm({ ...form, kualifikasi: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Persyaratan Berkas</label>
                <input type="text" value={form.persyaratan ?? ''} onChange={(e) => setForm({ ...form, persyaratan: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700">Batal</button>
                <button type="submit" disabled={saving} className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white disabled:opacity-50">
                  {saving ? 'Menyimpan...' : editingJobId ? 'Simpan Perubahan' : 'Simpan Lowongan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function ApplicationsManagerPage() {
  const { adapter, session, showToast, askConfirm } = usePortal();
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ApplicationStatus>('ALL');
  const [activeApp, setActiveApp] = useState<JobApplication | null>(null);
  const [statusSeleksi, setStatusSeleksi] = useState<ApplicationStatus>('Diajukan');
  const [catatanAdmin, setCatatanAdmin] = useState('');
  const [verifikasiPenyaluran, setVerifikasiPenyaluran] = useState(false);
  const [buktiPenyaluran, setBuktiPenyaluran] = useState('');

  const load = async () => {
    const res = await adapter.getJobApplications();
    if (res.success && res.data) {
      setApplications(res.data);
    } else {
      setApplications([]);
    }
  };

  useEffect(() => {
    load();
  }, [adapter, session?.user.id, session?.user.role, session?.user.alumniId]);

  const role = session?.user.role || '';
  const isAlumni = role === 'ALUMNI';
  const canManage = ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN'].includes(role);
  const isBkkAdmin = role === 'SUPER_ADMIN' || role === 'ADMIN_UTAMA' || role === 'ADMIN_BKK';

  const openManage = (app: JobApplication) => {
    setActiveApp(app);
    setStatusSeleksi(app.statusSeleksi || 'Diajukan');
    setCatatanAdmin(app.catatanAdmin || '');
    setVerifikasiPenyaluran(Boolean(app.penyaluranTerverifikasi));
    setBuktiPenyaluran(app.buktiPenyaluran || '');
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeApp || !canManage) return;
    const res = await adapter.updateApplicationStatus(
      activeApp.id,
      statusSeleksi,
      catatanAdmin,
      verifikasiPenyaluran,
      buktiPenyaluran
    );
    if (res.success) {
      showToast(res.message || 'Status lamaran diperbarui.', 'success');
      setActiveApp(null);
      await load();
    } else {
      showToast(res.error || 'Gagal memperbarui status.', 'error');
    }
  };

  const handleDeleteApp = (app: JobApplication) => {
    askConfirm({
      title: 'Hapus Data Lamaran',
      message: `Hapus data lamaran ${app.alumniNama} untuk posisi "${app.posisiDilamar}" di ${app.namaPerusahaan}?`,
      confirmLabel: 'Hapus',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.deleteJobApplication(app.id);
        if (res.success) {
          showToast(res.message || 'Data lamaran dihapus.', 'info');
          await load();
        } else {
          showToast(res.error || 'Gagal menghapus data lamaran.', 'error');
        }
      },
    });
  };

  // Defense-in-depth: akun ALUMNI hanya boleh melihat lamarannya sendiri
  const scopedApplications = isAlumni
    ? applications.filter((app) => Boolean(session?.user.alumniId) && app.alumniId === session?.user.alumniId)
    : canManage
    ? applications
    : [];

  const filtered = scopedApplications.filter((app) => {
    if (statusFilter !== 'ALL' && app.statusSeleksi !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (isAlumni) {
        return (
          app.posisiDilamar.toLowerCase().includes(q) ||
          app.namaPerusahaan.toLowerCase().includes(q) ||
          (app.catatanAdmin || '').toLowerCase().includes(q)
        );
      }
      return (
        app.alumniNama.toLowerCase().includes(q) ||
        app.posisiDilamar.toLowerCase().includes(q) ||
        app.namaPerusahaan.toLowerCase().includes(q) ||
        app.alumniJurusan.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {isAlumni ? 'Status Lamaran & Penyaluran Kerja Saya' : 'Manajemen Lamaran & Penyaluran Kerja'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAlumni
              ? 'Anda hanya dapat melihat riwayat dan status lamaran milik akun Anda sendiri. Lamaran akun alumni lain tidak ditampilkan.'
              : 'Status alumni hanya berubah menjadi Bekerja apabila berstatus Diterima dan diverifikasi penyalurannya oleh Admin BKK.'}
          </p>
        </div>
        {isAlumni && (
          <Link
            to="/lowongan"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 self-start"
          >
            <Briefcase className="w-3.5 h-3.5" /> Cari Lowongan BKK
          </Link>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search ?? ''}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isAlumni ? 'Cari posisi atau perusahaan...' : 'Cari pelamar, posisi, atau perusahaan...'}
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <select
          value={statusFilter || 'ALL'}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ApplicationStatus)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="ALL">Semua Status Seleksi</option>
          <option value="Diajukan">Diajukan</option>
          <option value="Seleksi administrasi">Seleksi administrasi</option>
          <option value="Tes">Tes</option>
          <option value="Wawancara">Wawancara</option>
          <option value="Diterima">Diterima</option>
          <option value="Ditolak">Ditolak</option>
          <option value="Mengundurkan diri">Mengundurkan diri</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
            <tr>
              {!isAlumni && <th className="px-4 py-3">Pelamar (ID Alumni)</th>}
              <th className="px-4 py-3">Lowongan &amp; Perusahaan</th>
              <th className="px-4 py-3">Berkas &amp; Tanggal</th>
              <th className="px-4 py-3">Status Seleksi</th>
              <th className="px-4 py-3">Penyaluran</th>
              {isAlumni && <th className="px-4 py-3">Catatan BKK / HRD</th>}
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={isAlumni ? 6 : 6} className="px-4 py-8 text-center text-xs text-slate-500">
                  {isAlumni
                    ? 'Anda belum memiliki lamaran kerja yang sesuai dengan filter.'
                    : 'Tidak ada data lamaran yang sesuai dengan filter.'}
                </td>
              </tr>
            ) : (
              filtered.map((app) => (
                <tr key={app.id}>
                  {!isAlumni && (
                    <td className="px-4 py-3">
                      <p className="font-semibold">{app.alumniNama}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {app.alumniId} · {app.alumniJurusan} ({app.alumniTahunLulus})
                      </p>
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900 dark:text-white">{app.posisiDilamar}</p>
                    <p className="text-xs text-slate-500">{app.namaPerusahaan}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {app.cvUrl && !app.cvUrl.startsWith('#') ? (
                      <a
                        href={app.cvUrl}
                        download={app.cvFileName || 'CV_Alumni.pdf'}
                        className="font-mono text-[#2563EB] hover:underline"
                      >
                        {app.cvFileName}
                      </a>
                    ) : (
                      <p className="font-mono text-[#2563EB]">{app.cvFileName}</p>
                    )}
                    <p className="text-slate-500 tabular-nums">
                      {formatTanggalId(app.tanggalPendaftaran)}
                      {app.attachedCertificates && app.attachedCertificates.length > 0
                        ? ` · ${app.attachedCertificates.length} lampiran PDF`
                        : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-[#2563EB]">{app.statusSeleksi}</td>
                  <td className="px-4 py-3 text-xs">
                    {app.penyaluranTerverifikasi ? (
                      <span className="font-semibold text-[#15803D]">Terverifikasi ({app.buktiPenyaluran || 'BKK'})</span>
                    ) : (
                      <span className="text-slate-400">Belum disalurkan</span>
                    )}
                  </td>
                  {isAlumni && (
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {app.catatanAdmin || '-'}
                    </td>
                  )}
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {isAlumni ? (
                        <button
                          type="button"
                          onClick={() => openManage(app)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#2563EB]" /> Detail
                        </button>
                      ) : (
                        canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openManage(app)}
                              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                            >
                              Proses Seleksi
                            </button>
                            {isBkkAdmin && (
                              <button
                                type="button"
                                onClick={() => handleDeleteApp(app)}
                                className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg"
                                title="Hapus lamaran"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {activeApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-[#2563EB]" />{' '}
                {isAlumni ? 'Detail Lamaran Kerja Saya' : 'Tindak Lanjut Lamaran'}
              </h2>
              <button type="button" onClick={() => setActiveApp(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="text-xs space-y-1.5 bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-lg">
              <p><strong>Pelamar:</strong> {activeApp.alumniNama} ({activeApp.alumniId})</p>
              <p><strong>Jurusan &amp; Angkatan:</strong> {activeApp.alumniJurusan} ({activeApp.alumniTahunLulus})</p>
              {(activeApp.alumniEmail || activeApp.alumniWhatsapp) && (
                <p>
                  <strong>Kontak:</strong> {activeApp.alumniEmail || '-'} · {activeApp.alumniWhatsapp || '-'}
                </p>
              )}
              {activeApp.alumniAlamat && (
                <p><strong>Alamat:</strong> {activeApp.alumniAlamat}</p>
              )}
              {activeApp.alumniKeahlian && activeApp.alumniKeahlian.length > 0 && (
                <p><strong>Keahlian:</strong> {activeApp.alumniKeahlian.join(', ')}</p>
              )}
              <p><strong>Posisi:</strong> {activeApp.posisiDilamar} — {activeApp.namaPerusahaan}</p>
              <p><strong>Surat Lamaran:</strong> {activeApp.suratLamaran}</p>
              <div className="pt-1.5 border-t border-slate-200 dark:border-slate-700 space-y-1">
                <p className="font-semibold">Berkas Terlampir:</p>
                <div className="flex flex-wrap items-center gap-2">
                  {activeApp.cvUrl && !activeApp.cvUrl.startsWith('#') ? (
                    <a
                      href={activeApp.cvUrl}
                      download={activeApp.cvFileName || 'CV_Alumni.pdf'}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#2563EB] hover:underline"
                    >
                      <Download className="w-3 h-3" /> {activeApp.cvFileName}
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                      <FileText className="w-3 h-3" /> {activeApp.cvFileName}
                    </span>
                  )}
                  {(activeApp.attachedCertificates || []).map((cert) =>
                    cert.fileUrl && !cert.fileUrl.startsWith('#') ? (
                      <a
                        key={cert.id}
                        href={cert.fileUrl}
                        download={cert.fileName || `${cert.nama}.pdf`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#15803D] hover:underline"
                      >
                        <Download className="w-3 h-3" /> {cert.nama}
                      </a>
                    ) : (
                      <span key={cert.id} className="text-slate-500">
                        · {cert.nama} ({cert.tahun})
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>

            {isAlumni ? (
              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                  <p><strong>Status Seleksi:</strong> <span className="text-[#2563EB] font-semibold">{activeApp.statusSeleksi}</span></p>
                  <p><strong>Status Penyaluran:</strong> {activeApp.penyaluranTerverifikasi ? `Terverifikasi (${activeApp.buktiPenyaluran || 'BKK'})` : 'Belum disalurkan'}</p>
                  <p><strong>Catatan BKK / HRD:</strong> {activeApp.catatanAdmin || 'Belum ada catatan.'}</p>
                </div>
                <div className="flex justify-end">
                  <button type="button" onClick={() => setActiveApp(null)} className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white">
                    Tutup
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleUpdate} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Status Seleksi</label>
                  <select
                    value={statusSeleksi || 'Diajukan'}
                    onChange={(e) => setStatusSeleksi(e.target.value as ApplicationStatus)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Diajukan">Diajukan</option>
                    <option value="Seleksi administrasi">Seleksi administrasi</option>
                    <option value="Tes">Tes</option>
                    <option value="Wawancara">Wawancara</option>
                    <option value="Diterima">Diterima</option>
                    <option value="Ditolak">Ditolak</option>
                    <option value="Mengundurkan diri">Mengundurkan diri</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Catatan Admin / HRD</label>
                  <textarea
                    rows={2}
                    value={catatanAdmin ?? ''}
                    onChange={(e) => setCatatanAdmin(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                {isBkkAdmin && statusSeleksi === 'Diterima' && (
                  <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 space-y-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      <input
                        type="checkbox"
                        checked={Boolean(verifikasiPenyaluran)}
                        onChange={(e) => setVerifikasiPenyaluran(e.target.checked)}
                      />
                      Verifikasi Penyaluran BKK &amp; Sinkronkan ke Tabel Alumni
                    </label>
                    {verifikasiPenyaluran && (
                      <input
                        type="text"
                        placeholder="Nomor SK / Bukti Penerimaan Kerja"
                        value={buktiPenyaluran ?? ''}
                        onChange={(e) => setBuktiPenyaluran(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    )}
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setActiveApp(null)} className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700">Batal</button>
                  <button type="submit" className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white">Simpan Status</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
