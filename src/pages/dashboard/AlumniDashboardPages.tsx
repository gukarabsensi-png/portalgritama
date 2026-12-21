import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Briefcase,
  Camera,
  Check,
  ClipboardCheck,
  Download,
  Eye,
  FileCheck2,
  FileDown,
  FileText,
  GraduationCap,
  History,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { SchoolLogoMark } from '../../components/common/SchoolLogoMark';
import { APP_CONFIG } from '../../config/appConfig';
import { usePortal } from '../../context/PortalContext';
import {
  AdminAlumniUpsertPayload,
  BulkAlumniImportRow,
  BulkTracerImportRow,
} from '../../services/dataAdapter';
import {
  Alumni,
  AlumniEducation,
  AlumniEmployment,
  AlumniVerificationStatus,
  AlumniWorkStatus,
  Company,
  JobApplication,
  JobVacancy,
  TracerStudy,
} from '../../types/portal';
import {
  attemptBrowserPrint,
  downloadAlumniListPdf,
  downloadTracerListPdf,
  exportToCsv,
  parseCsvFile,
  parseCsvText,
} from '../../utils/exportUtils';
import {
  estimateDataUrlBytes,
  formatFileSize,
  formatTanggalId,
  getEffectiveJobStatus,
  isPdfUrl,
  MAX_IMAGE_FILE_BYTES,
  OPTIMIZED_IMAGE_TARGET_BYTES,
  OPTIMIZED_IMAGE_TARGET_MB,
  readFileAsDataUrl,
  resizeImageToDataUrl,
  sanitizeUrl,
} from '../../utils/security';
import { subscribeSwrUpdates } from '../../utils/swrCache';

export function AlumniSelfPortalPage() {
  const { adapter, session, schoolSettings, showToast, askConfirm, refreshSession } = usePortal();
  const [alumni, setAlumni] = useState<Alumni | null>(null);
  const [educations, setEducations] = useState<AlumniEducation[]>([]);
  const [employments, setEmployments] = useState<AlumniEmployment[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [tracers, setTracers] = useState<TracerStudy[]>([]);
  const [tab, setTab] = useState<'profil' | 'riwayat' | 'tracer' | 'lamaran'>('profil');

  const photoInputRef = useRef<HTMLInputElement>(null);
  const cvInputRef = useRef<HTMLInputElement>(null);
  const certFileInputRef = useRef<HTMLInputElement>(null);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingCv, setUploadingCv] = useState(false);
  const [uploadingCert, setUploadingCert] = useState(false);
  const [previewPdf, setPreviewPdf] = useState<{ title: string; subtitle: string; url: string; fileName: string } | null>(null);

  const [profileForm, setProfileForm] = useState({
    email: '',
    nomorWhatsapp: '',
    alamat: '',
    keahlianText: '',
    sedangMencariKerja: false,
  });

  const [eduForm, setEduForm] = useState({
    jenjang: 'S1 / D4',
    institusi: '',
    programStudi: '',
    tahunMasuk: new Date().getFullYear(),
    masihAktif: true,
  });

  const [empForm, setEmpForm] = useState({
    namaPerusahaan: '',
    jabatan: '',
    bidangPekerjaan: '',
    lokasiKerja: '',
    tahunMulai: new Date().getFullYear(),
    masihBekerja: true,
  });

  const [certForm, setCertForm] = useState({
    nama: '',
    penerbit: '',
    tahun: new Date().getFullYear(),
    fileName: '',
    fileUrl: '',
  });

  const [tracerForm, setTracerForm] = useState({
    statusSetelahLulus: 'Bekerja' as AlumniWorkStatus,
    tahunMulaiBekerja: new Date().getFullYear(),
    namaPerusahaan: '',
    jabatan: '',
    bidangPekerjaan: '',
    lokasiKerja: '',
    kesesuaianJurusan: 'Sesuai' as NonNullable<TracerStudy['kesesuaianJurusan']>,
    namaPerguruanTinggi: '',
    programStudi: '',
    jenisUsaha: '',
    pengalamanPelatihan: '',
    sertifikasiKompetensi: '',
    saranUntukSekolah: '',
  });

  const loadData = async () => {
    const snapRes = await adapter.getDashboardSnapshot();
    const snap = snapRes.success ? snapRes.data : undefined;

    let alumniList = snap?.alumni;
    let appList = snap?.jobApplications;
    let tracerList = snap?.tracerStudies;

    if (!snap || !Array.isArray(alumniList) || alumniList.length === 0) {
      const [alRes, appRes, trRes] = await Promise.all([
        adapter.getAlumni(),
        adapter.getJobApplications(),
        adapter.getTracerStudies(),
      ]);
      if (alRes.success && alRes.data) alumniList = alRes.data;
      if (appRes.success && appRes.data) appList = appRes.data;
      if (trRes.success && trRes.data) tracerList = trRes.data;
    }

    if (alumniList && alumniList[0]) {
      const me = alumniList[0];
      setAlumni(me);
      setProfileForm({
        email: me.email || '',
        nomorWhatsapp: me.nomorWhatsapp || '',
        alamat: me.alamat || '',
        keahlianText: (me.keahlian || []).join(', '),
        sedangMencariKerja: Boolean(me.sedangMencariKerja),
      });
      if (snap) {
        setEducations((snap.alumniEducation || []).filter((e) => e.alumniId === me.id));
        setEmployments((snap.alumniEmployment || []).filter((e) => e.alumniId === me.id));
      }
    }
    if (Array.isArray(appList)) setApplications(appList);
    if (Array.isArray(tracerList)) {
      setTracers(tracerList);
      const latest = tracerList[0];
      if (latest) {
        setTracerForm({
          statusSetelahLulus: coerceSelectableWorkStatus(latest.statusSetelahLulus),
          tahunMulaiBekerja: latest.tahunMulaiBekerja || new Date().getFullYear(),
          namaPerusahaan: latest.namaPerusahaan || '',
          jabatan: latest.jabatan || '',
          bidangPekerjaan: latest.bidangPekerjaan || '',
          lokasiKerja: latest.lokasiKerja || '',
          kesesuaianJurusan:
            (latest.kesesuaianJurusan as string) === 'Kurang Sesuai' ||
            latest.kesesuaianJurusan === 'Tidak Sesuai'
              ? 'Tidak Sesuai'
              : 'Sesuai',
          namaPerguruanTinggi: latest.namaPerguruanTinggi || '',
          programStudi: latest.programStudi || '',
          jenisUsaha: latest.jenisUsaha || '',
          pengalamanPelatihan: latest.pengalamanPelatihan || '',
          sertifikasiKompetensi: latest.sertifikasiKompetensi || '',
          saranUntukSekolah: latest.saranUntukSekolah || '',
        });
      }
    }
  };

  useEffect(() => {
    void loadData();
    return subscribeSwrUpdates((key) => {
      if (
        key.startsWith('snapshot:') ||
        key.startsWith('alumni:') ||
        key.startsWith('jobApps:') ||
        key.startsWith('tracers:')
      ) {
        void loadData();
      }
    });
  }, [adapter, session?.user.id]);

  if (!alumni) {
    return (
      <div className="space-y-6">
        <div className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 h-80 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="lg:col-span-6 h-80 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        </div>
      </div>
    );
  }

  const safePhotoUrl = sanitizeUrl(alumni.fotoProfil);
  const hasRealCvPdf = Boolean(alumni.cvUrl && !alumni.cvUrl.startsWith('#') && isPdfUrl(alumni.cvUrl));
  const skillTags = (alumni.keahlian || []).filter(Boolean);
  const maxPdfBytes = Math.max(APP_CONFIG.MAX_UPLOAD_SIZE_MB, 6) * 1024 * 1024;

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const wasLarge = file.size > OPTIMIZED_IMAGE_TARGET_BYTES || file.type !== 'image/webp';
      const optimized = await resizeImageToDataUrl(file, 512, false, OPTIMIZED_IMAGE_TARGET_MB, false);
      const outBytes = estimateDataUrlBytes(optimized);
      const res = await adapter.updateAlumniProfile(alumni.id, { fotoProfil: optimized });
      if (res.success) {
        await Promise.all([loadData(), refreshSession()]);
        showToast(
          wasLarge && outBytes < file.size
            ? `Foto profil otomatis dikompres dari ${formatFileSize(file.size)} menjadi ${formatFileSize(
                outBytes
              )} (WebP).`
            : 'Foto profil alumni berhasil diperbarui.',
          'success'
        );
      } else {
        showToast(res.error || 'Gagal menyimpan foto profil.', 'error');
      }
    } catch (err) {
      showToast((err as Error).message || 'Gagal memproses foto profil.', 'error');
    } finally {
      setUploadingPhoto(false);
      input.value = '';
    }
  };

  const handleRemovePhoto = () => {
    askConfirm({
      title: 'Hapus Foto Profil',
      message: 'Foto profil Anda akan dihapus dan kembali menggunakan inisial nama. Lanjutkan?',
      confirmLabel: 'Ya, Hapus Foto',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.updateAlumniProfile(alumni.id, { fotoProfil: '' });
        if (res.success) {
          await Promise.all([loadData(), refreshSession()]);
          showToast('Foto profil dihapus.', 'success');
        } else {
          showToast(res.error || 'Gagal menghapus foto profil.', 'error');
        }
      },
    });
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await adapter.updateAlumniProfile(alumni.id, {
        email: profileForm.email.trim(),
        nomorWhatsapp: profileForm.nomorWhatsapp.trim(),
        alamat: profileForm.alamat.trim(),
        keahlian: profileForm.keahlianText.split(',').map((s) => s.trim()).filter(Boolean),
        sedangMencariKerja: profileForm.sedangMencariKerja,
      });
      if (res.success) {
        showToast('Profil alumni diperbarui.', 'success');
        await loadData();
      } else {
        showToast(res.error || 'Gagal memperbarui profil.', 'error');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showToast('Hanya file PDF (.pdf) yang diizinkan untuk CV alumni.', 'error');
      input.value = '';
      return;
    }
    if (file.size > maxPdfBytes) {
      showToast(`Ukuran file PDF maksimal ${Math.round(maxPdfBytes / (1024 * 1024))} MB.`, 'error');
      input.value = '';
      return;
    }
    setUploadingCv(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await adapter.updateAlumniProfile(alumni.id, {
        cvFileName: file.name,
        cvUrl: dataUrl,
      });
      if (res.success) {
        showToast(`CV "${file.name}" berhasil diunggah dan tersimpan.`, 'success');
        await loadData();
      } else {
        showToast(res.error || 'Gagal mengunggah CV PDF.', 'error');
      }
    } catch {
      showToast('Gagal membaca berkas PDF CV.', 'error');
    } finally {
      setUploadingCv(false);
      input.value = '';
    }
  };

  const handleRemoveCv = () => {
    askConfirm({
      title: 'Hapus Berkas CV',
      message: `Berkas CV "${alumni.cvFileName || 'CV.pdf'}" akan dihapus dari profil Anda. Lanjutkan?`,
      confirmLabel: 'Ya, Hapus CV',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.updateAlumniProfile(alumni.id, {
          cvFileName: '',
          cvUrl: '',
        });
        if (res.success) {
          showToast('Berkas CV berhasil dihapus.', 'success');
          await loadData();
        } else {
          showToast(res.error || 'Gagal menghapus berkas CV.', 'error');
        }
      },
    });
  };

  const handleCertPdfPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showToast('Berkas sertifikat / dokumen pendukung harus berformat PDF (.pdf).', 'error');
      input.value = '';
      return;
    }
    if (file.size > maxPdfBytes) {
      showToast(`Ukuran berkas PDF maksimal ${Math.round(maxPdfBytes / (1024 * 1024))} MB.`, 'error');
      input.value = '';
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setCertForm((prev) => ({
        ...prev,
        nama: prev.nama.trim() ? prev.nama : file.name.replace(/\.pdf$/i, ''),
        fileName: file.name,
        fileUrl: dataUrl,
      }));
    } catch {
      showToast('Gagal membaca berkas PDF sertifikat.', 'error');
    } finally {
      input.value = '';
    }
  };

  const handleAddCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!certForm.nama.trim()) {
      showToast('Nama berkas / sertifikat wajib diisi.', 'error');
      return;
    }
    if (!certForm.fileUrl) {
      showToast('Silakan pilih file PDF berkas / sertifikat terlebih dahulu.', 'error');
      return;
    }
    setUploadingCert(true);
    try {
      const updated = [
        ...alumni.sertifikatList,
        {
          id: `CRT-${Date.now()}`,
          nama: certForm.nama.trim(),
          penerbit: certForm.penerbit.trim() || 'Dokumen Pendukung',
          tahun: Number(certForm.tahun) || new Date().getFullYear(),
          fileUrl: certForm.fileUrl,
          fileName: certForm.fileName || `${certForm.nama.trim()}.pdf`,
          uploadedAt: new Date().toISOString().slice(0, 10),
        },
      ];
      const res = await adapter.updateAlumniProfile(alumni.id, { sertifikatList: updated });
      if (res.success) {
        setCertForm({
          nama: '',
          penerbit: '',
          tahun: new Date().getFullYear(),
          fileName: '',
          fileUrl: '',
        });
        showToast('Berkas / sertifikat PDF berhasil diunggah.', 'success');
        await loadData();
      } else {
        showToast(res.error || 'Gagal menyimpan berkas PDF.', 'error');
      }
    } finally {
      setUploadingCert(false);
    }
  };

  const handleRemoveCertificate = (cert: Alumni['sertifikatList'][number]) => {
    askConfirm({
      title: 'Hapus Berkas / Sertifikat',
      message: `Apakah Anda yakin ingin menghapus "${cert.nama}"?`,
      confirmLabel: 'Ya, Hapus',
      danger: true,
      onConfirm: async () => {
        const updated = alumni.sertifikatList.filter((item) => item.id !== cert.id);
        const res = await adapter.updateAlumniProfile(alumni.id, { sertifikatList: updated });
        if (res.success) {
          showToast('Berkas / sertifikat dihapus.', 'success');
          await loadData();
        } else {
          showToast(res.error || 'Gagal menghapus berkas.', 'error');
        }
      },
    });
  };

  const handleTracerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adapter.submitTracerStudy({
      alumniId: alumni.id,
      alumniNama: alumni.namaLengkap,
      tahunLulus: alumni.tahunLulus,
      kompetensiKeahlian: alumni.jurusan,
      ...tracerForm,
      statusSetelahLulus: coerceSelectableWorkStatus(tracerForm.statusSetelahLulus),
      periode: schoolSettings.tracerActivePeriod,
    });
    if (res.success) {
      showToast(res.message || 'Tracer study berhasil dikirim.', 'success');
      await loadData();
    } else {
      showToast(res.error || 'Gagal mengirim tracer study.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Hidden File Input for Profile Photo */}
      <input
        key="alumni-photo-file-input"
        ref={photoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handlePhotoFileChange}
        className="hidden"
      />

      {/* Profile Header Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="h-20 sm:h-24 bg-gradient-to-r from-[#0F294A] via-[#173B69] to-[#1E40AF] relative px-6 flex items-center justify-end">
          <p className="text-[11px] font-medium text-blue-100/90 hidden sm:block">
            Portal Akun Terintegrasi BKK &amp; Tracer Study
          </p>
        </div>

        <div className="px-5 sm:px-6 pb-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 -mt-10 sm:-mt-12">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4 min-w-0">
              <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0">
                <div className="w-full h-full rounded-2xl border-4 border-white dark:border-slate-900 bg-[#0F294A] text-white font-display font-bold text-2xl flex items-center justify-center overflow-hidden shadow-sm">
                  {safePhotoUrl ? (
                    <img
                      src={safePhotoUrl}
                      alt={alumni.namaLengkap}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{alumni.namaLengkap.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  title="Upload / Ganti Foto Profil"
                  aria-label="Upload atau ganti foto profil"
                  className="absolute -bottom-1 -right-1 w-8 h-8 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-sm transition-colors disabled:opacity-60"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="min-w-0 pt-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">{alumni.id}</span>
                  <span>·</span>
                  <span className="tabular-nums">Lulusan {alumni.tahunLulus}</span>
                  <span>·</span>
                  <span
                    className={`font-semibold inline-flex items-center gap-1 ${
                      alumni.verifikasiStatus === 'Terverifikasi'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : alumni.verifikasiStatus === 'Menunggu'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {alumni.verifikasiStatus}
                  </span>
                </div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white truncate mt-0.5">
                  {alumni.namaLengkap}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                  {alumni.jurusan} · Status:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {alumni.statusPekerjaanSaatIni || 'Belum mengisi tracer study'}
                  </strong>
                  {alumni.perusahaanSaatIni
                    ? ` (${alumni.perusahaanSaatIni}${alumni.jabatanSaatIni ? ` · ${alumni.jabatanSaatIni}` : ''})`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Camera className="w-3.5 h-3.5 text-[#2563EB]" />
                {uploadingPhoto ? 'Mengunggah...' : safePhotoUrl ? 'Ganti Foto' : 'Upload Foto'}
              </button>
              <Link
                to="/lowongan"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
              >
                <Briefcase className="w-3.5 h-3.5" />
                Cari Lowongan BKK
              </Link>
            </div>
          </div>

          {skillTags.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-slate-800 dark:text-slate-200">Keahlian:</span>
              <span>{skillTags.join(' · ')}</span>
            </div>
          )}
        </div>

        {/* Account Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 divide-y lg:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Foto Profil</p>
            <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
              {safePhotoUrl ? 'Sudah Terpasang' : 'Belum Diunggah'}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Berkas CV (PDF)</p>
            <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
              {hasRealCvPdf ? alumni.cvFileName || 'CV Tersedia' : 'Perlu Unggah PDF'}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Sertifikat &amp; Berkas PDF</p>
            <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
              {alumni.sertifikatList.length} Dokumen
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Aktivitas BKK &amp; Tracer</p>
            <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
              {applications.length} Lamaran · {tracers.length} Tracer
            </p>
          </div>
        </div>
      </div>

      {/* Responsive Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800">
        {[
          { key: 'profil', label: 'Profil, Foto & Berkas PDF', icon: FileCheck2 },
          { key: 'riwayat', label: 'Riwayat Pendidikan & Kerja', icon: GraduationCap },
          { key: 'tracer', label: `Tracer Study (${tracers.length})`, icon: ClipboardCheck },
          { key: 'lamaran', label: `Lamaran Saya (${applications.length})`, icon: Briefcase },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                tab === t.key
                  ? 'bg-[#0F294A] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'profil' && (
        <div key="alumni-tab-profil" className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Kolom Kiri: Foto Profil + Data Kontak */}
          <div className="xl:col-span-6 space-y-6">
            {/* Pengaturan Foto Profil */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <Camera className="w-4 h-4 text-[#2563EB]" /> Foto Profil Alumni
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Gunakan foto formal atau semi-formal agar mudah dikenali Admin BKK dan HRD perusahaan mitra.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="w-20 h-20 rounded-2xl bg-[#0F294A] text-white font-display font-bold text-2xl flex items-center justify-center overflow-hidden shrink-0">
                  {safePhotoUrl ? (
                    <img
                      src={safePhotoUrl}
                      alt={alumni.namaLengkap}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{alumni.namaLengkap.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-2.5">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Format PNG, JPG, WEBP, atau GIF · Maksimal 4 MB (otomatis dioptimalkan untuk portal).
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69] disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingPhoto ? 'Mengunggah...' : safePhotoUrl ? 'Ganti Foto Profil' : 'Upload Foto Profil'}
                    </button>
                    {safePhotoUrl && (
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Form Data Kontak & Kompetensi */}
            <form
              onSubmit={handleProfileSave}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  Data Kontak &amp; Kompetensi
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <Lock className="w-3.5 h-3.5" /> NISN {alumni.nisn} · Terkunci
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    <Mail className="w-3.5 h-3.5 text-slate-400" /> Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={profileForm.email ?? ''}
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    <Phone className="w-3.5 h-3.5 text-slate-400" /> Nomor WhatsApp *
                  </label>
                  <input
                    type="text"
                    required
                    value={profileForm.nomorWhatsapp ?? ''}
                    onChange={(e) => setProfileForm({ ...profileForm, nomorWhatsapp: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" /> Alamat Domisili *
                  </label>
                  <input
                    type="text"
                    required
                    value={profileForm.alamat ?? ''}
                    onChange={(e) => setProfileForm({ ...profileForm, alamat: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Keahlian / Kompetensi Utama (pisahkan dengan koma)
                  </label>
                  <input
                    type="text"
                    value={profileForm.keahlianText ?? ''}
                    onChange={(e) => setProfileForm({ ...profileForm, keahlianText: e.target.value })}
                    placeholder="Contoh: AutoCAD, CNC Milling, Quality Control"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(profileForm.sedangMencariKerja)}
                      onChange={(e) => setProfileForm({ ...profileForm, sedangMencariKerja: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    Tandai saya terbuka untuk rekomendasi lowongan kerja dari BKK
                  </label>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69] disabled:opacity-60 whitespace-nowrap"
                >
                  {savingProfile ? 'Menyimpan...' : 'Simpan Perubahan Profil'}
                </button>
              </div>
            </form>
          </div>

          {/* Kolom Kanan: Berkas CV PDF & Upload Berkas / Sertifikat PDF */}
          <div className="xl:col-span-6 space-y-6">
            {/* Berkas CV Pribadi (PDF) */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#2563EB]" /> Berkas CV Pribadi (PDF)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    CV bersifat privat dan otomatis dilampirkan saat Anda melamar lowongan melalui BKK.
                  </p>
                </div>
              </div>

              <input
                key="alumni-cv-file-input"
                ref={cvInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handleCvFileChange}
                className="hidden"
              />

              {alumni.cvFileName ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 text-[#2563EB] flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {alumni.cvFileName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {hasRealCvPdf
                          ? 'Dokumen PDF tersimpan dan siap dipratinjau / diunduh'
                          : 'Nama berkas tercatat — unggah ulang PDF asli agar bisa dipratinjau'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {hasRealCvPdf && alumni.cvUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewPdf({
                              title: 'Pratinjau CV Pribadi',
                              subtitle: alumni.namaLengkap,
                              url: alumni.cvUrl!,
                              fileName: alumni.cvFileName || 'CV_Alumni.pdf',
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
                          Pratinjau
                        </button>
                        <a
                          href={alumni.cvUrl}
                          download={alumni.cvFileName || 'CV_Alumni.pdf'}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5 text-[#15803D]" />
                          Unduh
                        </a>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={uploadingCv}
                      onClick={() => cvInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69] disabled:opacity-60 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingCv ? 'Mengunggah...' : 'Ganti PDF'}
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveCv}
                      aria-label="Hapus CV"
                      className="p-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-center space-y-2.5">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Belum ada berkas CV PDF yang diunggah.
                  </p>
                  <button
                    type="button"
                    disabled={uploadingCv}
                    onClick={() => cvInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69] disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingCv ? 'Mengunggah...' : 'Upload Berkas CV (PDF)'}
                  </button>
                  <p className="text-[11px] text-slate-500">Format PDF (.pdf) · Maksimal 6 MB</p>
                </div>
              )}
            </div>

            {/* Berkas & Sertifikat Kompetensi (PDF) */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#15803D]" /> Berkas &amp; Sertifikat PDF ({alumni.sertifikatList.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Unggah sertifikat kompetensi, SKL, transkrip, atau dokumen pendukung lain dalam format PDF.
                  </p>
                </div>
              </div>

              {alumni.sertifikatList.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-center">
                  Belum ada berkas atau sertifikat PDF yang diunggah. Gunakan formulir di bawah untuk menambahkan.
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {alumni.sertifikatList.map((c) => {
                    const hasRealFile = Boolean(c.fileUrl && !c.fileUrl.startsWith('#') && isPdfUrl(c.fileUrl));
                    const downloadName = c.fileName || `${c.nama.replace(/\s+/g, '_')}.pdf`;
                    return (
                      <li
                        key={c.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-[#15803D] flex items-center justify-center shrink-0">
                            <FileCheck2 className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{c.nama}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              {c.penerbit} · {c.tahun}
                              {c.fileName ? ` · ${c.fileName}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {hasRealFile ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewPdf({
                                    title: c.nama,
                                    subtitle: `${c.penerbit} · ${c.tahun}`,
                                    url: c.fileUrl,
                                    fileName: downloadName,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
                                Lihat
                              </button>
                              <a
                                href={c.fileUrl}
                                download={downloadName}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                              >
                                <Download className="w-3.5 h-3.5 text-[#15803D]" />
                                Unduh
                              </a>
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-400 px-2">Metadata tersimpan</span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveCertificate(c)}
                            aria-label={`Hapus ${c.nama}`}
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Form Upload Sertifikat / Berkas PDF Baru */}
              <form
                onSubmit={handleAddCertificate}
                className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800"
              >
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Tambah Berkas / Sertifikat Baru (PDF)
                </p>

                <input
                  key="alumni-cert-file-input"
                  ref={certFileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleCertPdfPick}
                  className="hidden"
                />

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Nama Sertifikat / Berkas *
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Sertifikat Uji Kompetensi BNSP / SKL"
                    required
                    value={certForm.nama ?? ''}
                    onChange={(e) => setCertForm({ ...certForm, nama: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Lembaga Penerbit / Kategori *
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: LSP / Sekolah / Kemdikbud"
                      required
                      value={certForm.penerbit ?? ''}
                      onChange={(e) => setCertForm({ ...certForm, penerbit: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Tahun *
                    </label>
                    <input
                      type="number"
                      min={1990}
                      max={new Date().getFullYear() + 1}
                      required
                      value={Number.isFinite(certForm.tahun) ? certForm.tahun : ''}
                      onChange={(e) => setCertForm({ ...certForm, tahun: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-xs tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {certForm.fileName ? certForm.fileName : 'Belum ada file PDF dipilih *'}
                    </p>
                    <p className="text-[11px] text-slate-500">Format PDF (.pdf) · Maksimal 6 MB</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => certFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#15803D]" />
                      {certForm.fileName ? 'Ganti File PDF' : 'Pilih File PDF'}
                    </button>
                    {certForm.fileName && (
                      <button
                        type="button"
                        onClick={() => setCertForm((prev) => ({ ...prev, fileName: '', fileUrl: '' }))}
                        aria-label="Hapus pilihan file"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={uploadingCert}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-lg bg-[#15803D] hover:bg-emerald-800 text-white disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  {uploadingCert ? 'Menyimpan Berkas...' : 'Upload & Simpan Berkas PDF'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {tab === 'riwayat' && (
        <div key="alumni-tab-riwayat" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="font-display font-bold text-base">Riwayat Pendidikan Lanjutan</h2>
            <div className="space-y-2">
              {educations.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada catatan pendidikan lanjutan.</p>
              ) : (
                educations.map((ed) => (
                  <div key={ed.id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-xs">
                    <p className="font-semibold text-slate-900 dark:text-white">{ed.jenjang} — {ed.institusi}</p>
                    <p className="text-slate-500 tabular-nums">{ed.programStudi} · Masuk {ed.tahunMasuk}</p>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await adapter.addAlumniEducation({ ...eduForm, alumniId: alumni.id });
                if (res.success) {
                  setEduForm({ ...eduForm, institusi: '', programStudi: '' });
                  showToast(res.message || 'Riwayat pendidikan ditambahkan.', 'success');
                  await loadData();
                } else {
                  showToast(res.error || 'Gagal menambahkan riwayat pendidikan.', 'error');
                }
              }}
              className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Jenjang Pendidikan
                  </label>
                  <select
                    value={eduForm.jenjang || 'S1 / D4'}
                    onChange={(e) => setEduForm({ ...eduForm, jenjang: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="S1 / D4">S1 / D4</option>
                    <option value="D3">D3</option>
                    <option value="D1 / D2">D1 / D2</option>
                    <option value="Kursus / Pelatihan Vokasi">Kursus / Pelatihan Vokasi</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Nama Perguruan Tinggi / Institusi *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Politeknik Negeri Bandung"
                    value={eduForm.institusi ?? ''}
                    onChange={(e) => setEduForm({ ...eduForm, institusi: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Program Studi"
                  value={eduForm.programStudi ?? ''}
                  onChange={(e) => setEduForm({ ...eduForm, programStudi: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  value={Number.isFinite(eduForm.tahunMasuk) ? eduForm.tahunMasuk : ''}
                  onChange={(e) => setEduForm({ ...eduForm, tahunMasuk: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(eduForm.masihAktif)}
                  onChange={(e) => setEduForm({ ...eduForm, masihAktif: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span>
                  Saat ini masih aktif menempuh pendidikan (otomatis sinkron ke status{' '}
                  <strong>Melanjutkan pendidikan</strong> di Data Alumni &amp; Tracer Study)
                </span>
              </label>
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69]">
                Tambah Pendidikan
              </button>
            </form>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="font-display font-bold text-base">Riwayat Pekerjaan</h2>
            <div className="space-y-2">
              {employments.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada catatan riwayat pekerjaan.</p>
              ) : (
                employments.map((em) => (
                  <div key={em.id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-xs">
                    <p className="font-semibold text-slate-900 dark:text-white">{em.jabatan} — {em.namaPerusahaan}</p>
                    <p className="text-slate-500 tabular-nums">
                      {em.lokasiKerja || 'Indonesia'} · Mulai {em.tahunMulai} · Sumber: {em.sumberData}
                    </p>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await adapter.addAlumniEmployment({
                  ...empForm,
                  alumniId: alumni.id,
                  sumberData: 'Update Profil',
                });
                setEmpForm({ ...empForm, namaPerusahaan: '', jabatan: '', bidangPekerjaan: '', lokasiKerja: '' });
                showToast('Riwayat pekerjaan ditambahkan.', 'success');
                await loadData();
              }}
              className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Nama Perusahaan"
                  value={empForm.namaPerusahaan ?? ''}
                  onChange={(e) => setEmpForm({ ...empForm, namaPerusahaan: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  required
                  placeholder="Jabatan"
                  value={empForm.jabatan ?? ''}
                  onChange={(e) => setEmpForm({ ...empForm, jabatan: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Lokasi"
                  value={empForm.lokasiKerja ?? ''}
                  onChange={(e) => setEmpForm({ ...empForm, lokasiKerja: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  value={Number.isFinite(empForm.tahunMulai) ? empForm.tahunMulai : ''}
                  onChange={(e) => setEmpForm({ ...empForm, tahunMulai: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69]">
                Tambah Riwayat Kerja
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === 'tracer' && (
        <div key="alumni-tab-tracer" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleTracerSubmit}
            className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div>
              <p className="text-xs font-semibold text-[#2563EB]">{schoolSettings.tracerActivePeriod}</p>
              <h2 className="font-display font-bold text-lg">Formulir Tracer Study Alumni</h2>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Periode Tracer</label>
              <div className="relative">
                <input
                  type="text"
                  readOnly
                  disabled
                  value={schoolSettings.tracerActivePeriod || ''}
                  aria-label="Periode Tracer (terkunci oleh Super Admin dan Admin BKK)"
                  className="w-full pl-3 pr-9 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 cursor-not-allowed"
                />
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Terkunci &amp; tersinkronisasi otomatis ke periode aktif yang ditetapkan oleh Super Admin / Admin BKK (tidak dapat diisi manual).
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Status Setelah Lulus *</label>
              <select
                value={coerceSelectableWorkStatus(tracerForm.statusSetelahLulus)}
                onChange={(e) => setTracerForm({ ...tracerForm, statusSetelahLulus: e.target.value as AlumniWorkStatus })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="Bekerja">Bekerja</option>
                <option value="Melanjutkan pendidikan">Melanjutkan Pendidikan</option>
                <option value="Berwirausaha">Berwirausaha</option>
                <option value="Mencari pekerjaan">Mencari Pekerjaan</option>
              </select>
            </div>

            {tracerForm.statusSetelahLulus === 'Bekerja' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <div>
                  <label className="block text-xs font-medium mb-1">Nama Perusahaan *</label>
                  <input type="text" required value={tracerForm.namaPerusahaan ?? ''} onChange={(e) => setTracerForm({ ...tracerForm, namaPerusahaan: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Jabatan *</label>
                  <input type="text" required value={tracerForm.jabatan ?? ''} onChange={(e) => setTracerForm({ ...tracerForm, jabatan: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Kesesuaian dengan Jurusan</label>
                  <select
                    value={tracerForm.kesesuaianJurusan || 'Sesuai'}
                    onChange={(e) =>
                      setTracerForm({
                        ...tracerForm,
                        kesesuaianJurusan: e.target.value as NonNullable<TracerStudy['kesesuaianJurusan']>,
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Sesuai">Sesuai</option>
                    <option value="Tidak Sesuai">Tidak Sesuai</option>
                  </select>
                </div>
              </div>
            )}

            {tracerForm.statusSetelahLulus === 'Melanjutkan pendidikan' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <div>
                  <label className="block text-xs font-medium mb-1">Nama Perguruan Tinggi *</label>
                  <input type="text" required value={tracerForm.namaPerguruanTinggi ?? ''} onChange={(e) => setTracerForm({ ...tracerForm, namaPerguruanTinggi: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Program Studi *</label>
                  <input type="text" required value={tracerForm.programStudi ?? ''} onChange={(e) => setTracerForm({ ...tracerForm, programStudi: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
              </div>
            )}

            {tracerForm.statusSetelahLulus === 'Berwirausaha' && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <label className="block text-xs font-medium mb-1">Jenis / Nama Usaha *</label>
                <input type="text" required value={tracerForm.jenisUsaha ?? ''} onChange={(e) => setTracerForm({ ...tracerForm, jenisUsaha: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Saran untuk Sekolah &amp; Kurikulum</label>
              <textarea rows={2} value={tracerForm.saranUntukSekolah ?? ''} onChange={(e) => setTracerForm({ ...tracerForm, saranUntukSekolah: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>

            <button type="submit" className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69]">
              Kirim &amp; Sinkronkan Tracer Study
            </button>
          </form>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="font-display font-bold text-base">Riwayat Pengisian Tracer</h3>
            {tracers.length === 0 ? (
              <p className="text-xs text-slate-500">Anda belum mengisi tracer study.</p>
            ) : (
              tracers.map((t) => (
                <div key={t.id} className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 text-xs space-y-1">
                  <p className="font-semibold text-[#2563EB]">{t.periode} · {t.statusPengisian}</p>
                  <p>Status: <strong>{t.statusSetelahLulus}</strong></p>
                  {t.namaPerusahaan && (
                    <p>Instansi: {t.namaPerusahaan}{t.jabatan ? ` (${t.jabatan})` : ''}</p>
                  )}
                  {t.namaPerguruanTinggi && (
                    <p>Perguruan Tinggi: {t.namaPerguruanTinggi}{t.programStudi ? ` · ${t.programStudi}` : ''}</p>
                  )}
                  {t.jenisUsaha && <p>Usaha: {t.jenisUsaha}</p>}
                  <p className="text-slate-500 tabular-nums">Dikirim: {formatTanggalId(t.submittedAt)}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'lamaran' && (
        <div key="alumni-tab-lamaran" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          {applications.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-slate-500">Anda belum mengirimkan lamaran kerja melalui BKK.</p>
              <Link
                to="/lowongan"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800"
              >
                Lihat Lowongan BKK
              </Link>
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Posisi &amp; Perusahaan</th>
                      <th className="px-4 py-3">Tanggal Lamar</th>
                      <th className="px-4 py-3">Status Seleksi</th>
                      <th className="px-4 py-3">Catatan BKK / HRD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {applications.map((app) => (
                      <tr key={app.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold">{app.posisiDilamar}</p>
                          <p className="text-xs text-slate-500">{app.namaPerusahaan}</p>
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums">{formatTanggalId(app.tanggalPendaftaran)}</td>
                        <td className="px-4 py-3 text-xs font-semibold text-[#2563EB]">{app.statusSeleksi}</td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{app.catatanAdmin || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {applications.map((app) => (
                  <div key={app.id} className="p-4 space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm text-slate-900 dark:text-white">{app.posisiDilamar}</p>
                        <p className="text-slate-500">{app.namaPerusahaan}</p>
                      </div>
                      <span className="font-semibold text-[#2563EB] shrink-0">{app.statusSeleksi}</span>
                    </div>
                    <p className="text-slate-500 tabular-nums">Dilamar: {formatTanggalId(app.tanggalPendaftaran)}</p>
                    {app.catatanAdmin && (
                      <p className="text-slate-600 dark:text-slate-300">Catatan: {app.catatanAdmin}</p>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Modal Pratinjau Dokumen PDF */}
      {previewPdf && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={previewPdf.title}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full p-4 sm:p-5 space-y-4 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {previewPdf.subtitle} · {previewPdf.fileName}
                </p>
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                  {previewPdf.title}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewPdf.url}
                  download={previewPdf.fileName}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh PDF
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPdf(null)}
                  aria-label="Tutup pratinjau PDF"
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="h-[65vh] sm:h-[75vh] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
              <iframe title={previewPdf.title} src={previewPdf.url} className="w-full h-full bg-white" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface ParsedCsvPreviewItem {
  rowNumber: number;
  row: BulkAlumniImportRow;
  error?: string;
}

interface ParsedTracerCsvPreviewItem {
  rowNumber: number;
  row: BulkTracerImportRow;
  matchedAlumniName?: string;
  matchedAlumniId?: string;
  baseError?: string;
}

const VALID_WORK_STATUSES: AlumniWorkStatus[] = [
  'Bekerja',
  'Melanjutkan pendidikan',
  'Berwirausaha',
  'Mencari pekerjaan',
];

const VALID_VERIFY_STATUSES: AlumniVerificationStatus[] = ['Menunggu', 'Terverifikasi', 'Ditolak'];

function asStr(val: unknown): string {
  return val === null || val === undefined ? '' : String(val);
}

function normalizeCsvKey(raw: string): string {
  return asStr(raw).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeWorkStatus(raw?: string): AlumniWorkStatus | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().toLowerCase();
  const direct = VALID_WORK_STATUSES.find((s) => s.toLowerCase() === cleaned);
  if (direct) return direct;
  if (cleaned === 'kuliah' || cleaned.includes('kuliah') || cleaned.includes('studi') || cleaned.includes('pendidikan')) {
    return 'Melanjutkan pendidikan';
  }
  if (cleaned === 'wirausaha' || cleaned.includes('usaha')) return 'Berwirausaha';
  if (cleaned.includes('cari') || cleaned.includes('belum') || cleaned.includes('lain')) {
    return 'Mencari pekerjaan';
  }
  if (cleaned.includes('kerja')) return 'Bekerja';
  return undefined;
}

function coerceSelectableWorkStatus(raw?: string, fallback: AlumniWorkStatus = 'Bekerja'): AlumniWorkStatus {
  const normalized = normalizeWorkStatus(raw);
  return normalized && VALID_WORK_STATUSES.includes(normalized) ? normalized : fallback;
}

function normalizeKesesuaianChoice(raw?: string): TracerStudy['kesesuaianJurusan'] | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'sangat sesuai' || cleaned === 'sesuai') return 'Sesuai';
  if (cleaned === 'kurang sesuai' || cleaned === 'tidak sesuai') return 'Tidak Sesuai';
  return undefined;
}

function normalizeVerifyStatus(raw?: string): AlumniVerificationStatus | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().toLowerCase();
  return VALID_VERIFY_STATUSES.find((s) => s.toLowerCase() === cleaned);
}

function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file CSV.'));
    reader.readAsText(file, 'UTF-8');
  });
}

export function AlumniAdminDataPage() {
  const { adapter, session, schoolSettings, showToast, askConfirm } = usePortal();
  const jurusanOptions = schoolSettings.kompetensiJurusan || [];
  const [alumniList, setAlumniList] = useState<Alumni[]>([]);
  const [tracers, setTracers] = useState<TracerStudy[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [jobs, setJobs] = useState<JobVacancy[]>([]);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<
    'ALL' | 'PENDING' | 'SEEKING' | 'WORKING' | 'STUDYING' | 'ENTREPRENEUR'
  >('ALL');
  const [selectedAlumni, setSelectedAlumni] = useState<Alumni | null>(null);
  const [historyModal, setHistoryModal] = useState<Alumni | null>(null);

  // CRUD Modal state (Tambah / Edit Alumni)
  const [crudOpen, setCrudOpen] = useState(false);
  const [editingAlumni, setEditingAlumni] = useState<Alumni | null>(null);
  const [savingCrud, setSavingCrud] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  const [crudForm, setCrudForm] = useState<{
    namaLengkap: string;
    nisn: string;
    nis: string;
    tahunLulus: number;
    jurusan: string;
    jenisKelamin: 'Laki-laki' | 'Perempuan';
    tempatLahir: string;
    tanggalLahir: string;
    email: string;
    nomorWhatsapp: string;
    alamat: string;
    verifikasiStatus: AlumniVerificationStatus;
    statusPekerjaanSaatIni: '' | AlumniWorkStatus;
    companyIdSaatIni: string;
    perusahaanSaatIni: string;
    jabatanSaatIni: string;
    kesesuaianJurusan: NonNullable<TracerStudy['kesesuaianJurusan']>;
    password: string;
  }>({
    namaLengkap: '',
    nisn: '',
    nis: '',
    tahunLulus: new Date().getFullYear(),
    jurusan: jurusanOptions[0] || '',
    jenisKelamin: 'Laki-laki',
    tempatLahir: '',
    tanggalLahir: '',
    email: '',
    nomorWhatsapp: '',
    alamat: '',
    verifikasiStatus: 'Terverifikasi',
    statusPekerjaanSaatIni: '',
    companyIdSaatIni: '',
    perusahaanSaatIni: '',
    jabatanSaatIni: '',
    kesesuaianJurusan: 'Sesuai',
    password: '',
  });

  // Bulk Upload CSV state
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadFileName, setUploadFileName] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pasteCsvOpen, setPasteCsvOpen] = useState(false);
  const [pasteCsvText, setPasteCsvText] = useState('');
  const [uploadPreview, setUploadPreview] = useState<ParsedCsvPreviewItem[]>([]);
  const [autoVerifyImport, setAutoVerifyImport] = useState(true);
  const [defaultImportPassword, setDefaultImportPassword] = useState('Alumni123!');
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    processed: number;
    total: number;
    currentBatch: number;
    totalBatches: number;
    inserted: number;
    skipped: number;
  } | null>(null);

  // Print / PDF Preview state
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [printBlocked, setPrintBlocked] = useState(false);

  const [bkkUpdate, setBkkUpdate] = useState({
    statusBaru: 'Bekerja' as AlumniWorkStatus,
    perusahaan: '',
    companyId: '',
    jabatan: '',
    catatan: '',
  });

  const load = async () => {
    const snapRes = await adapter.getDashboardSnapshot();
    if (snapRes.success && snapRes.data) {
      setAlumniList(snapRes.data.alumni || []);
      setCompanies(snapRes.data.companies || []);
      const pubJobs = (snapRes.data.jobVacancies || []).filter(
        (j) => j.status === 'Active' || j.status === 'Closed' || j.status === 'Expired'
      );
      setJobs(pubJobs);
      setTracers(snapRes.data.tracerStudies || []);
    }
  };

  useEffect(() => {
    load();
    const unsub = subscribeSwrUpdates((key) => {
      if (
        key.startsWith('snapshot:') ||
        key.startsWith('alumni:') ||
        key.startsWith('companies:') ||
        key.startsWith('jobs:') ||
        key.startsWith('tracers:')
      ) {
        load();
      }
    });
    return unsub;
  }, [adapter]);

  useEffect(() => {
    document.body.classList.toggle('print-modal-active', printPreviewOpen);
    return () => {
      document.body.classList.remove('print-modal-active');
    };
  }, [printPreviewOpen]);

  const canVerifyAccount =
    session?.user.role === 'SUPER_ADMIN' ||
    session?.user.role === 'ADMIN_UTAMA' ||
    session?.user.role === 'ADMIN_BKK';
  const canUpdateBkk =
    session?.user.role === 'SUPER_ADMIN' ||
    session?.user.role === 'ADMIN_UTAMA' ||
    session?.user.role === 'ADMIN_BKK';

  const filtered = alumniList.filter((a) => {
    if (filterMode === 'PENDING' && a.verifikasiStatus !== 'Menunggu') return false;
    if (filterMode === 'SEEKING' && !a.sedangMencariKerja) return false;
    if (filterMode === 'WORKING' && a.statusPekerjaanSaatIni !== 'Bekerja') return false;
    if (filterMode === 'STUDYING' && a.statusPekerjaanSaatIni !== 'Melanjutkan pendidikan') return false;
    if (filterMode === 'ENTREPRENEUR' && a.statusPekerjaanSaatIni !== 'Berwirausaha') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        asStr(a.namaLengkap).toLowerCase().includes(q) ||
        asStr(a.nisn).toLowerCase().includes(q) ||
        asStr(a.nis).toLowerCase().includes(q) ||
        asStr(a.jurusan).toLowerCase().includes(q) ||
        asStr(a.perusahaanSaatIni).toLowerCase().includes(q) ||
        asStr(a.jabatanSaatIni).toLowerCase().includes(q) ||
        asStr(a.statusPekerjaanSaatIni).toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleBkkSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAlumni) return;
    const matchedComp = companies.find((c) => c.id === bkkUpdate.companyId);
    const res = await adapter.updateAlumniEmploymentStatusByBkk(selectedAlumni.id, {
      statusBaru: bkkUpdate.statusBaru,
      perusahaan: matchedComp?.namaPerusahaan || bkkUpdate.perusahaan,
      companyId: bkkUpdate.companyId || undefined,
      jabatan: bkkUpdate.jabatan,
      catatan: bkkUpdate.catatan,
    });
    if (res.success) {
      showToast(res.message || 'Status alumni diperbarui.', 'success');
      setSelectedAlumni(null);
      await load();
    } else {
      showToast(res.error || 'Gagal memperbarui.', 'error');
    }
  };

  const openCreateModal = () => {
    setEditingAlumni(null);
    setCrudForm({
      namaLengkap: '',
      nisn: '',
      nis: '',
      tahunLulus: new Date().getFullYear(),
      jurusan: jurusanOptions[0] || '',
      jenisKelamin: 'Laki-laki',
      tempatLahir: '',
      tanggalLahir: '',
      email: '',
      nomorWhatsapp: '',
      alamat: '',
      verifikasiStatus: 'Terverifikasi',
      statusPekerjaanSaatIni: '',
      companyIdSaatIni: '',
      perusahaanSaatIni: '',
      jabatanSaatIni: '',
      kesesuaianJurusan: 'Sesuai',
      password: '',
    });
    setCrudOpen(true);
  };

  const openEditModal = (a: Alumni) => {
    const matchedTracer =
      tracers.find((t) => t.alumniId === a.id && t.periode === schoolSettings.tracerActivePeriod) ||
      tracers.find((t) => t.alumniId === a.id);

    setEditingAlumni(a);
    setCrudForm({
      namaLengkap: asStr(a.namaLengkap),
      nisn: asStr(a.nisn),
      nis: !asStr(a.nis) || asStr(a.nis) === '-' ? '' : asStr(a.nis),
      tahunLulus: Number(a.tahunLulus) || new Date().getFullYear(),
      jurusan: asStr(a.jurusan) || jurusanOptions[0] || '',
      jenisKelamin: a.jenisKelamin || 'Laki-laki',
      tempatLahir: asStr(a.tempatLahir),
      tanggalLahir: asStr(a.tanggalLahir),
      email: asStr(a.email),
      nomorWhatsapp: !asStr(a.nomorWhatsapp) || asStr(a.nomorWhatsapp) === '-' ? '' : asStr(a.nomorWhatsapp),
      alamat: !asStr(a.alamat) || asStr(a.alamat) === '-' ? '' : asStr(a.alamat),
      verifikasiStatus: a.verifikasiStatus || 'Menunggu',
      statusPekerjaanSaatIni: a.statusPekerjaanSaatIni
        ? coerceSelectableWorkStatus(a.statusPekerjaanSaatIni, 'Mencari pekerjaan')
        : '',
      companyIdSaatIni: asStr(a.companyIdSaatIni),
      perusahaanSaatIni: asStr(a.perusahaanSaatIni),
      jabatanSaatIni: asStr(a.jabatanSaatIni),
      kesesuaianJurusan:
        (matchedTracer?.kesesuaianJurusan as string) === 'Kurang Sesuai' ||
        matchedTracer?.kesesuaianJurusan === 'Tidak Sesuai'
          ? 'Tidak Sesuai'
          : 'Sesuai',
      password: '',
    });
    setCrudOpen(true);
  };

  const handleSaveCrud = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCrud(true);
    try {
      const matchedComp = crudForm.companyIdSaatIni
        ? companies.find((c) => c.id === crudForm.companyIdSaatIni)
        : undefined;

      const supportsKesesuaian =
        crudForm.statusPekerjaanSaatIni === 'Bekerja' ||
        crudForm.statusPekerjaanSaatIni === 'Berwirausaha';

      const payload: AdminAlumniUpsertPayload = {
        namaLengkap: asStr(crudForm.namaLengkap).trim(),
        nisn: asStr(crudForm.nisn).trim(),
        nis: asStr(crudForm.nis).trim(),
        tahunLulus: Number(crudForm.tahunLulus),
        jurusan: asStr(crudForm.jurusan).trim(),
        jenisKelamin: crudForm.jenisKelamin,
        tempatLahir: asStr(crudForm.tempatLahir).trim() || undefined,
        tanggalLahir: asStr(crudForm.tanggalLahir).trim() || undefined,
        email: asStr(crudForm.email).trim() || undefined,
        nomorWhatsapp: asStr(crudForm.nomorWhatsapp).trim() || undefined,
        alamat: asStr(crudForm.alamat).trim() || undefined,
        verifikasiStatus: crudForm.verifikasiStatus,
        statusPekerjaanSaatIni: crudForm.statusPekerjaanSaatIni || undefined,
        companyIdSaatIni:
          crudForm.statusPekerjaanSaatIni === 'Bekerja' ? crudForm.companyIdSaatIni || undefined : undefined,
        perusahaanSaatIni: crudForm.statusPekerjaanSaatIni
          ? matchedComp?.namaPerusahaan || asStr(crudForm.perusahaanSaatIni).trim() || undefined
          : undefined,
        jabatanSaatIni: crudForm.statusPekerjaanSaatIni
          ? asStr(crudForm.jabatanSaatIni).trim() || undefined
          : undefined,
        kesesuaianJurusan: supportsKesesuaian ? crudForm.kesesuaianJurusan : undefined,
        password: !editingAlumni && asStr(crudForm.password).trim() ? asStr(crudForm.password).trim() : undefined,
      };

      const res = editingAlumni
        ? await adapter.updateAlumni(editingAlumni.id, payload)
        : await adapter.createAlumni(payload);

      if (res.success) {
        showToast(
          res.message ||
            (editingAlumni
              ? 'Data alumni berhasil diperbarui.'
              : 'Data alumni berhasil ditambahkan.'),
          'success'
        );
        setCrudOpen(false);
        setEditingAlumni(null);
        await load();
      } else {
        showToast(res.error || 'Gagal menyimpan data alumni.', 'error');
      }
    } finally {
      setSavingCrud(false);
    }
  };

  const handleDeleteOne = (a: Alumni) => {
    askConfirm({
      title: 'Hapus Data Alumni?',
      message: `Data alumni "${a.namaLengkap}" (NISN: ${a.nisn}) beserta akun login alumni dan catatan Tracer Study terkait akan dihapus permanen. Lanjutkan?`,
      confirmLabel: 'Hapus Permanen',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.deleteAlumni(a.id);
        if (res.success) {
          showToast(res.message || `Data alumni ${a.namaLengkap} dihapus.`, 'success');
          await load();
        } else {
          showToast(res.error || 'Gagal menghapus data alumni.', 'error');
        }
      },
    });
  };

  const handleDeleteAll = () => {
    if (alumniList.length === 0) return;
    askConfirm({
      title: 'DELETE ALL — Hapus Seluruh Data Alumni?',
      message: `Tindakan ini akan menghapus seluruh ${alumniList.length} data alumni beserta akun login alumni, Tracer Study, riwayat pendidikan/pekerjaan, lamaran kerja, dan pendaftaran event BKK. Akun Admin & data lowongan tetap aman. Lanjutkan?`,
      confirmLabel: 'Ya, Hapus Semua Alumni',
      danger: true,
      onConfirm: async () => {
        setDeletingAll(true);
        try {
          const res = await adapter.deleteAllAlumni();
          if (res.success) {
            showToast(res.message || 'Seluruh data alumni berhasil dihapus.', 'success');
            await load();
          } else {
            showToast(res.error || 'Gagal menghapus seluruh data alumni.', 'error');
          }
        } finally {
          setDeletingAll(false);
        }
      },
    });
  };

  const filterLabelMap: Record<typeof filterMode, string> = {
    ALL: 'Semua Alumni',
    PENDING: 'Menunggu Verifikasi',
    SEEKING: 'Sedang Mencari Kerja',
    WORKING: 'Sudah Bekerja',
    STUDYING: 'Melanjutkan Pendidikan',
    ENTREPRENEUR: 'Berwirausaha',
  };

  const handleDownloadCsv = () => {
    exportToCsv(
      `Data_Alumni_Terpadu_${new Date().toISOString().slice(0, 10)}`,
      [
        'No',
        'NISN',
        'NIS',
        'Nama Lengkap',
        'Tahun Lulus',
        'Jurusan',
        'Jenis Kelamin',
        'Tempat Lahir',
        'Tanggal Lahir',
        'Email',
        'No. WhatsApp',
        'Alamat',
        'Verifikasi Akun',
        'Status Pekerjaan',
        'Perusahaan / Instansi / Kampus',
        'Jabatan / Prodi',
        'Sumber Verifikasi',
      ],
      filtered.map((a, idx) => [
        idx + 1,
        a.nisn,
        a.nis,
        a.namaLengkap,
        a.tahunLulus,
        a.jurusan,
        a.jenisKelamin,
        a.tempatLahir || '',
        a.tanggalLahir || '',
        a.email,
        a.nomorWhatsapp,
        a.alamat,
        a.verifikasiStatus,
        a.statusPekerjaanSaatIni || 'Belum terlacak',
        a.perusahaanSaatIni || '',
        a.jabatanSaatIni || '',
        a.sumberVerifikasi || '',
      ])
    );
    showToast(`File CSV (${filtered.length} data alumni) berhasil diunduh.`, 'success');
  };

  const handleDownloadPdf = () => {
    const todayStr = formatTanggalId(new Date().toISOString().slice(0, 10));
    downloadAlumniListPdf({
      filename: `Data_Alumni_Terpadu_${new Date().toISOString().slice(0, 10)}`,
      school: {
        namaSekolah: schoolSettings.namaSekolah,
        npsn: schoolSettings.npsn,
        alamat: schoolSettings.alamat,
        email: schoolSettings.email,
        telepon: schoolSettings.telepon,
        website: schoolSettings.website,
        kepalaSekolah: schoolSettings.kepalaSekolah,
        wakaHubinmas: schoolSettings.wakaHubinmas,
        kepalaBkk: schoolSettings.kepalaBkk,
      },
      printedDate: todayStr,
      filterSummary: `Kategori: ${filterLabelMap[filterMode]}${search.trim() ? ` · Pencarian: "${search.trim()}"` : ''}`,
      rows: filtered.map((a, idx) => [
        idx + 1,
        `${a.nisn} / ${a.nis}`,
        a.namaLengkap,
        `${a.tahunLulus} · ${a.jurusan}`,
        a.verifikasiStatus,
        a.statusPekerjaanSaatIni || 'Belum terlacak',
        a.perusahaanSaatIni
          ? `${a.perusahaanSaatIni}${a.jabatanSaatIni ? ` · ${a.jabatanSaatIni}` : ''}`
          : '-',
      ]),
    });
    showToast('Dokumen Data Alumni berformat PDF (.pdf) berhasil diunduh.', 'success');
  };

  const handleTriggerNativePrint = async () => {
    const ok = await attemptBrowserPrint();
    if (!ok) {
      setPrintBlocked(true);
      showToast(
        'Dialog cetak browser diblokir oleh mode preview tersemat. Gunakan tombol "Unduh PDF (.pdf)".',
        'info'
      );
    }
  };

  const handleDownloadCsvTemplate = () => {
    const sampleMajor =
      schoolSettings.kompetensiJurusan?.[0] || 'Rekayasa Perangkat Lunak';
    const sampleMajor2 =
      schoolSettings.kompetensiJurusan?.[1] || sampleMajor;
    exportToCsv(
      'Template_Upload_Data_Alumni',
      [
        'namaLengkap',
        'nisn',
        'nis',
        'tahunLulus',
        'jurusan',
        'jenisKelamin',
        'email',
        'nomorWhatsapp',
        'alamat',
        'tempatLahir',
        'tanggalLahir',
        'statusPekerjaanSaatIni',
        'perusahaanSaatIni',
        'jabatanSaatIni',
        'verifikasiStatus',
      ],
      [
        [
          'Rina Oktaviani',
          '0065432198',
          '210045',
          2025,
          sampleMajor,
          'Perempuan',
          'rina.oktaviani@alumni.sch.id',
          '081234567801',
          'Jl. Merdeka No. 10',
          'Bandung',
          '2007-10-14',
          'Bekerja',
          'PT Teknologi Nusantara',
          'Junior Web Developer',
          'Terverifikasi',
        ],
        [
          'Bagus Pratama',
          '0065432199',
          '210046',
          2025,
          sampleMajor2,
          'Laki-laki',
          'bagus.pratama@alumni.sch.id',
          '081234567802',
          'Jl. Ahmad Yani No. 22',
          'Cimahi',
          '2007-05-02',
          'Melanjutkan pendidikan',
          'Politeknik Negeri Bandung',
          'D4 Teknik Informatika',
          'Terverifikasi',
        ],
        [
          'Dewi Lestari',
          '0065432200',
          '210047',
          2025,
          sampleMajor,
          'Perempuan',
          'dewi.lestari@alumni.sch.id',
          '081234567803',
          'Jl. Asia Afrika No. 8',
          'Bandung',
          '2007-08-19',
          'Mencari pekerjaan',
          '',
          '',
          'Terverifikasi',
        ],
      ]
    );
    showToast('Template CSV impor alumni berhasil diunduh.', 'info');
  };

  const processParsedAlumniCsv = (headers: string[], rows: string[][], sourceLabel: string) => {
    setUploadError(null);
    if (headers.length === 0 || rows.length === 0) {
      const msg = 'File/teks CSV kosong atau belum memiliki baris data di bawah header.';
      setUploadError(msg);
      setUploadPreview([]);
      showToast(msg, 'error');
      return;
    }

    const normHeaders = headers.map(normalizeCsvKey);
    const colIndex = (aliases: string[]): number =>
      normHeaders.findIndex((h) => aliases.includes(h));

    const idxNama = colIndex(['namalengkap', 'nama', 'namalulusan', 'namaalumni']);
    const idxNisn = colIndex(['nisn', 'nomorinduksiswanasional']);
    const idxNis = colIndex(['nis', 'nomorinduk']);
    const idxTahun = colIndex(['tahunlulus', 'angkatan', 'tahun']);
    const idxJurusan = colIndex(['jurusan', 'kompetensikeahlian', 'programkeahlian', 'keahlian']);
    const idxJk = colIndex(['jeniskelamin', 'jk', 'gender', 'kelamin']);
    const idxEmail = colIndex(['email', 'alamatemailsiswa', 'surel']);
    const idxWa = colIndex(['nomorwhatsapp', 'nowhatsapp', 'whatsapp', 'nohp', 'telepon', 'hp', 'nowa']);
    const idxAlamat = colIndex(['alamat', 'alamatlengkap']);
    const idxTempat = colIndex(['tempatlahir']);
    const idxTgl = colIndex(['tanggallahir', 'tgllahir']);
    const idxStatus = colIndex(['statuspekerjaansaatini', 'statuspekerjaan', 'statuslulus', 'status']);
    const idxPerusahaan = colIndex([
      'perusahaansaatini',
      'perusahaan',
      'perusahaaninstansikampus',
      'instansi',
      'namaperusahaan',
    ]);
    const idxKampus = colIndex(['namaperguruantinggi', 'perguruantinggi', 'kampus', 'universitas']);
    const idxJabatan = colIndex(['jabatansaatini', 'jabatan', 'jabatanprodi', 'posisi']);
    const idxProdi = colIndex(['programstudi', 'prodi']);
    const idxVerifikasi = colIndex(['verifikasistatus', 'verifikasiakun', 'verifikasi']);

    if (idxNama === -1 || idxNisn === -1) {
      const msg = `Header CSV tidak dikenali (${headers.join(', ')}). Wajib memiliki minimal kolom "namaLengkap" dan "nisn". Gunakan tombol "Unduh Template CSV".`;
      setUploadError(msg);
      setUploadPreview([]);
      showToast(msg, 'error');
      return;
    }

    const existingNisn = new Set(alumniList.map((a) => asStr(a.nisn).trim()).filter(Boolean));
    const existingNis = new Set(
      alumniList.map((a) => asStr(a.nis).trim()).filter((v) => v && v !== '-')
    );
    const existingEmail = new Set(
      alumniList.map((a) => asStr(a.email).trim().toLowerCase()).filter(Boolean)
    );
    const batchNisn = new Set<string>();
    const batchEmail = new Set<string>();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    const stripFormulaPrefix = (val: string) => val.replace(/^'(?=[=+\-@\t\r])/, '').trim();
    const getVal = (cells: string[], idx: number) =>
      idx >= 0 && idx < cells.length ? stripFormulaPrefix(cells[idx] || '') : '';

    const preview: ParsedCsvPreviewItem[] = rows.map((cells, rIdx) => {
      const namaLengkap = getVal(cells, idxNama);
      const nisn = getVal(cells, idxNisn);
      const nis = getVal(cells, idxNis) || nisn;
      const tahunRaw = Number(getVal(cells, idxTahun)) || new Date().getFullYear();
      const jurusan =
        getVal(cells, idxJurusan) ||
        schoolSettings.kompetensiJurusan?.[0] ||
        'Rekayasa Perangkat Lunak';
      const jkRaw = getVal(cells, idxJk).toLowerCase();
      const jenisKelamin: 'Laki-laki' | 'Perempuan' =
        jkRaw.startsWith('p') || jkRaw.includes('wanita') ? 'Perempuan' : 'Laki-laki';
      const rawEmail = getVal(cells, idxEmail).toLowerCase();
      const email =
        rawEmail ||
        (nisn
          ? `${nisn.replace(/[^a-zA-Z0-9]/g, '') || `alumni${rIdx + 1}`}@alumni.sekolah.local`
          : '');
      const nomorWhatsapp = getVal(cells, idxWa) || '-';
      const alamat = getVal(cells, idxAlamat) || '-';
      const tempatLahir = getVal(cells, idxTempat) || undefined;
      const tanggalLahir = getVal(cells, idxTgl) || undefined;
      const statusPekerjaanSaatIni = normalizeWorkStatus(getVal(cells, idxStatus));
      const rawPerusahaan = getVal(cells, idxPerusahaan);
      const rawKampus = getVal(cells, idxKampus);
      const rawJabatan = getVal(cells, idxJabatan);
      const rawProdi = getVal(cells, idxProdi);
      const perusahaanSaatIni =
        (statusPekerjaanSaatIni === 'Melanjutkan pendidikan'
          ? rawKampus || rawPerusahaan
          : rawPerusahaan || rawKampus) || undefined;
      const jabatanSaatIni =
        (statusPekerjaanSaatIni === 'Melanjutkan pendidikan'
          ? rawProdi || rawJabatan
          : rawJabatan || rawProdi) || undefined;
      const verifikasiStatus = normalizeVerifyStatus(getVal(cells, idxVerifikasi));

      let error: string | undefined;
      if (!namaLengkap || !nisn) {
        error = 'Nama Lengkap & NISN wajib diisi.';
      } else if (!emailRegex.test(email)) {
        error = 'Format email tidak valid.';
      } else if (
        existingNisn.has(nisn) ||
        (nis !== '-' && existingNis.has(nis)) ||
        existingEmail.has(email)
      ) {
        error = 'NISN, NIS, atau Email sudah ada di database.';
      } else if (batchNisn.has(nisn) || batchEmail.has(email)) {
        error = 'Duplikat NISN atau Email di dalam file CSV.';
      }

      if (!error) {
        batchNisn.add(nisn);
        batchEmail.add(email);
      }

      return {
        rowNumber: rIdx + 1,
        row: {
          namaLengkap,
          nisn,
          nis,
          tahunLulus: tahunRaw,
          jurusan,
          jenisKelamin,
          tempatLahir,
          tanggalLahir,
          email,
          nomorWhatsapp,
          alamat,
          statusPekerjaanSaatIni,
          perusahaanSaatIni,
          jabatanSaatIni,
          verifikasiStatus,
        },
        error,
      };
    });

    setUploadFileName(sourceLabel);
    setUploadPreview(preview);
  };

  const processCsvRawText = (text: string, sourceLabel: string) => {
    const { headers, rows } = parseCsvText(text);
    processParsedAlumniCsv(headers, rows, sourceLabel);
  };

  const handleCsvFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      const msg = 'Ukuran file CSV maksimal 15 MB.';
      setUploadError(msg);
      showToast(msg, 'error');
      inputEl.value = '';
      return;
    }

    let parsed: { headers: string[]; rows: string[][] };
    try {
      parsed = await parseCsvFile(file);
    } catch (err) {
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      const msg = `Gagal membaca file CSV${detail}. Pastikan file berformat .csv atau gunakan fitur Tempel CSV.`;
      setUploadError(msg);
      showToast(msg, 'error');
      inputEl.value = '';
      return;
    } finally {
      inputEl.value = '';
    }

    try {
      processParsedAlumniCsv(parsed.headers, parsed.rows, file.name);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses pratinjau data CSV.';
      setUploadError(msg);
      showToast(msg, 'error');
    }
  };

  const handleConfirmBulkImport = async () => {
    const validRows = uploadPreview.filter((p) => !p.error).map((p) => p.row);
    if (validRows.length === 0) {
      showToast('Tidak ada baris data yang valid untuk diimpor.', 'error');
      return;
    }
    if (defaultImportPassword.trim().length < 8) {
      showToast('Kata sandi default minimal 8 karakter.', 'error');
      return;
    }

    const CHUNK_SIZE = 500;
    const totalRows = validRows.length;
    const totalBatches = Math.ceil(totalRows / CHUNK_SIZE);
    let totalInserted = 0;
    let totalSkipped = 0;

    setUploadError(null);
    setIsImporting(true);
    setImportProgress({
      processed: 0,
      total: totalRows,
      currentBatch: 1,
      totalBatches,
      inserted: 0,
      skipped: 0,
    });

    try {
      for (let batchIdx = 0; batchIdx < totalBatches; batchIdx += 1) {
        const start = batchIdx * CHUNK_SIZE;
        const chunk = validRows.slice(start, start + CHUNK_SIZE);
        setImportProgress({
          processed: start,
          total: totalRows,
          currentBatch: batchIdx + 1,
          totalBatches,
          inserted: totalInserted,
          skipped: totalSkipped,
        });

        const res = await adapter.bulkImportAlumni(chunk, {
          autoVerify: autoVerifyImport,
          defaultPassword: defaultImportPassword.trim(),
        });

        if (!res.success || !res.data) {
          const errMsg = `Batch ${batchIdx + 1}/${totalBatches} gagal: ${res.error || 'Gagal mengimpor data alumni.'}${
            totalInserted > 0 ? ` (${totalInserted} data pada batch sebelumnya sudah tersimpan.)` : ''
          }`;
          setUploadError(errMsg);
          showToast(errMsg, 'error');
          if (totalInserted > 0) await load();
          return;
        }

        totalInserted += res.data.insertedCount;
        totalSkipped += res.data.skippedCount;
        setImportProgress({
          processed: Math.min(start + chunk.length, totalRows),
          total: totalRows,
          currentBatch: batchIdx + 1,
          totalBatches,
          inserted: totalInserted,
          skipped: totalSkipped,
        });
      }

      showToast(
        `Berhasil mengimpor ${totalInserted} data alumni${totalSkipped > 0 ? ` (${totalSkipped} dilewati)` : ''} dalam ${totalBatches} batch.`,
        'success'
      );
      setUploadModalOpen(false);
      setUploadPreview([]);
      setUploadFileName('');
      await load();
    } finally {
      setIsImporting(false);
      setImportProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Data Alumni Terpadu (Integrasi BKK &amp; Tracer)
          </h1>
          <p className="text-xs text-slate-500">
            Satu tabel ALUMNI sebagai sumber kebenaran tunggal untuk verifikasi akun, penyaluran kerja BKK, dan Tracer Study.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canUpdateBkk && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Alumni
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setUploadPreview([]);
              setUploadFileName('');
              setUploadError(null);
              setPasteCsvOpen(false);
              setPasteCsvText('');
              setUploadModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Data
          </button>
          <button
            type="button"
            onClick={() => {
              setPrintBlocked(false);
              setPrintPreviewOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Printer className="w-3.5 h-3.5 text-[#2563EB]" />
            Cetak/Pdf
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800"
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV
          </button>
          {canUpdateBkk && (
            <button
              type="button"
              disabled={alumniList.length === 0 || deletingAll}
              onClick={handleDeleteAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deletingAll ? 'Menghapus...' : 'DELETE ALL'}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-3 justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search ?? ''}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, NISN, jurusan, kampus/perusahaan, prodi..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'ALL', label: 'Semua Alumni' },
            { key: 'PENDING', label: 'Menunggu Verifikasi' },
            { key: 'SEEKING', label: 'Sedang Mencari Kerja' },
            { key: 'WORKING', label: 'Sudah Bekerja' },
            { key: 'STUDYING', label: 'Melanjutkan Pendidikan' },
            { key: 'ENTREPRENEUR', label: 'Berwirausaha' },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilterMode(f.key as typeof filterMode)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                filterMode === f.key
                  ? 'bg-[#0F294A] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Alumni &amp; Kelulusan</th>
              <th className="px-4 py-3">Verifikasi Akun</th>
              <th className="px-4 py-3">Status Pekerjaan &amp; Instansi</th>
              <th className="px-4 py-3">Sumber Verifikasi</th>
              <th className="px-4 py-3 text-right">Aksi Terpadu</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-xs text-slate-500">
                  {alumniList.length === 0
                    ? 'Belum ada data alumni. Klik "Tambah Alumni" atau "Upload Data" untuk menambahkan data.'
                    : 'Tidak ada data alumni yang sesuai dengan filter atau pencarian.'}
                </td>
              </tr>
            ) : (
              filtered.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900 dark:text-white">{a.namaLengkap}</p>
                    <p className="text-xs text-slate-500 font-mono">
                      {a.nisn} · {a.jurusan} ({a.tahunLulus})
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    <span
                      className={
                        a.verifikasiStatus === 'Terverifikasi'
                          ? 'text-emerald-700'
                          : a.verifikasiStatus === 'Menunggu'
                          ? 'text-amber-600'
                          : 'text-red-600'
                      }
                    >
                      {a.verifikasiStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p
                      className={`font-semibold ${
                        a.statusPekerjaanSaatIni === 'Melanjutkan pendidikan'
                          ? 'text-[#2563EB]'
                          : a.statusPekerjaanSaatIni === 'Bekerja'
                          ? 'text-[#15803D]'
                          : a.statusPekerjaanSaatIni === 'Berwirausaha'
                          ? 'text-[#0F294A] dark:text-sky-300'
                          : ''
                      }`}
                    >
                      {a.statusPekerjaanSaatIni || 'Belum terlacak'}
                    </p>
                    <p className="text-slate-500">
                      {a.perusahaanSaatIni
                        ? `${a.perusahaanSaatIni}${a.jabatanSaatIni ? ` · ${a.jabatanSaatIni}` : ''}`
                        : a.sedangMencariKerja
                        ? 'Butuh penyaluran BKK'
                        : '-'}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{a.sumberVerifikasi || '-'}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5 flex-wrap">
                      {canVerifyAccount && a.verifikasiStatus === 'Menunggu' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adapter.verifyAlumni(a.id, 'Terverifikasi');
                            showToast(`Alumni ${a.namaLengkap} diverifikasi.`, 'success');
                            await load();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-emerald-600 text-white"
                        >
                          <Check className="w-3.5 h-3.5" /> Verifikasi
                        </button>
                      )}
                      {canUpdateBkk && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAlumni(a);
                            setBkkUpdate({
                              statusBaru: a.statusPekerjaanSaatIni
                                ? coerceSelectableWorkStatus(a.statusPekerjaanSaatIni, 'Mencari pekerjaan')
                                : 'Bekerja',
                              perusahaan: a.perusahaanSaatIni || '',
                              companyId: a.companyIdSaatIni || '',
                              jabatan: a.jabatanSaatIni || '',
                              catatan: '',
                            });
                          }}
                          className="px-2.5 py-1 text-xs font-semibold rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          Update Penyaluran
                        </button>
                      )}
                      {canUpdateBkk && (
                        <button
                          type="button"
                          onClick={() => openEditModal(a)}
                          title="Edit Data Alumni"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-blue-200 dark:border-blue-800 text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      )}
                      {canUpdateBkk && (
                        <button
                          type="button"
                          onClick={() => handleDeleteOne(a)}
                          title="Hapus Data Alumni"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setHistoryModal(a)}
                        title="Histori Status"
                        className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                      >
                        <History className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Update Penyaluran BKK */}
      {selectedAlumni && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-[#15803D]" /> Pembaruan Status Alumni oleh BKK
              </h2>
              <button type="button" onClick={() => setSelectedAlumni(null)}><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs text-slate-500">
              Alumni: <strong>{selectedAlumni.namaLengkap}</strong> ({selectedAlumni.jurusan} · {selectedAlumni.tahunLulus})
            </p>
            <form onSubmit={handleBkkSync} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Status Terbaru</label>
                <select
                  value={bkkUpdate.statusBaru || 'Bekerja'}
                  onChange={(e) => {
                    const nextStatus = e.target.value as AlumniWorkStatus;
                    setBkkUpdate({
                      ...bkkUpdate,
                      statusBaru: nextStatus,
                      companyId: nextStatus === 'Bekerja' ? bkkUpdate.companyId : '',
                    });
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Bekerja">Bekerja</option>
                  <option value="Melanjutkan pendidikan">Melanjutkan Pendidikan</option>
                  <option value="Berwirausaha">Berwirausaha</option>
                  <option value="Mencari pekerjaan">Mencari Pekerjaan</option>
                </select>
              </div>
              {bkkUpdate.statusBaru === 'Bekerja' && (
                <div>
                  <label className="block text-xs font-medium mb-1">Hubungkan Perusahaan Mitra (Opsional)</label>
                  <select
                    value={bkkUpdate.companyId ?? ''}
                    onChange={(e) => setBkkUpdate({ ...bkkUpdate, companyId: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="">-- Pilih Perusahaan Mitra / Isi Manual --</option>
                    {companies.map((c) => <option key={c.id} value={c.id}>{c.namaPerusahaan}</option>)}
                  </select>
                </div>
              )}
              {(bkkUpdate.statusBaru === 'Melanjutkan pendidikan' ||
                bkkUpdate.statusBaru === 'Berwirausaha' ||
                (bkkUpdate.statusBaru === 'Bekerja' && !bkkUpdate.companyId)) && (
                <div>
                  <label className="block text-xs font-medium mb-1">
                    {bkkUpdate.statusBaru === 'Melanjutkan pendidikan'
                      ? 'Nama Perguruan Tinggi / Kampus'
                      : bkkUpdate.statusBaru === 'Berwirausaha'
                      ? 'Nama / Jenis Usaha'
                      : 'Nama Perusahaan / Instansi'}
                  </label>
                  <input
                    type="text"
                    value={bkkUpdate.perusahaan ?? ''}
                    onChange={(e) => setBkkUpdate({ ...bkkUpdate, perusahaan: e.target.value })}
                    placeholder={
                      bkkUpdate.statusBaru === 'Melanjutkan pendidikan'
                        ? 'Contoh: Politeknik Negeri Bandung'
                        : bkkUpdate.statusBaru === 'Berwirausaha'
                        ? 'Contoh: Jasa Desain & Percetakan Digital'
                        : 'Nama perusahaan tempat bekerja'
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              )}
              {(bkkUpdate.statusBaru === 'Bekerja' ||
                bkkUpdate.statusBaru === 'Melanjutkan pendidikan') && (
                <div>
                  <label className="block text-xs font-medium mb-1">
                    {bkkUpdate.statusBaru === 'Melanjutkan pendidikan'
                      ? 'Program Studi'
                      : 'Jabatan / Posisi'}
                  </label>
                  <input
                    type="text"
                    value={bkkUpdate.jabatan ?? ''}
                    onChange={(e) => setBkkUpdate({ ...bkkUpdate, jabatan: e.target.value })}
                    placeholder={
                      bkkUpdate.statusBaru === 'Melanjutkan pendidikan'
                        ? 'Contoh: D4 Teknik Informatika'
                        : 'Contoh: Operator Produksi / Junior Developer'
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium mb-1">Bukti / Catatan Verifikasi *</label>
                <textarea rows={2} required value={bkkUpdate.catatan ?? ''} onChange={(e) => setBkkUpdate({ ...bkkUpdate, catatan: e.target.value })} placeholder="Contoh: Verifikasi surat penerimaan kerja atau konfirmasi HRD." className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              {jobs.some((j) => getEffectiveJobStatus(j) === 'Active') && selectedAlumni.sedangMencariKerja && (
                <p className="text-[11px] text-[#15803D]">
                  Rekomendasi lowongan cocok:{' '}
                  {jobs
                    .filter((j) => getEffectiveJobStatus(j) === 'Active' && j.jurusanDibutuhkan.includes(selectedAlumni.jurusan))
                    .map((j) => j.posisi)
                    .join(', ') ||
                    jobs.find((j) => getEffectiveJobStatus(j) === 'Active')?.posisi}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSelectedAlumni(null)} className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700">Batal</button>
                <button type="submit" className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white">Simpan &amp; Catat Histori</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Audit Histori Status Alumni */}
      {historyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-lg">Histori Status: {historyModal.namaLengkap}</h2>
              <button type="button" onClick={() => setHistoryModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {historyModal.statusRiwayat.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada catatan perubahan status.</p>
              ) : (
                historyModal.statusRiwayat.map((h, i) => (
                  <div key={i} className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 text-xs space-y-1">
                    <div className="flex justify-between text-slate-500">
                      <span>{h.sumber}</span>
                      <span>{formatTanggalId(h.tanggal)}</span>
                    </div>
                    <p className="font-semibold">
                      {h.statusLama} → {h.statusBaru}
                    </p>
                    {h.catatan && <p className="text-slate-600 dark:text-slate-300">{h.catatan}</p>}
                    <p className="text-slate-400">Oleh: {h.oleh}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Data Alumni (Sinkron Tracer Study) */}
      {crudOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="font-display font-bold text-lg flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-[#2563EB]" />
                  {editingAlumni ? `Edit Data Alumni: ${editingAlumni.namaLengkap}` : 'Tambah Data Alumni Baru'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perubahan status setelah lulus otomatis tersinkronisasi dengan Tracer Study periode {schoolSettings.tracerActivePeriod}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCrudOpen(false);
                  setEditingAlumni(null);
                }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCrud} className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    value={crudForm.namaLengkap ?? ''}
                    onChange={(e) => setCrudForm({ ...crudForm, namaLengkap: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">NISN *</label>
                  <input
                    type="text"
                    required
                    value={crudForm.nisn ?? ''}
                    onChange={(e) => setCrudForm({ ...crudForm, nisn: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">NIS</label>
                  <input
                    type="text"
                    value={crudForm.nis ?? ''}
                    onChange={(e) => setCrudForm({ ...crudForm, nis: e.target.value })}
                    placeholder="Opsional (default sama dengan NISN)"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tahun Lulus *</label>
                  <input
                    type="number"
                    required
                    min={1990}
                    max={2100}
                    value={Number.isFinite(crudForm.tahunLulus) ? crudForm.tahunLulus : ''}
                    onChange={(e) => setCrudForm({ ...crudForm, tahunLulus: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Kompetensi Keahlian / Jurusan *</label>
                  {jurusanOptions.length > 0 ? (
                    <select
                      key="crud-jurusan-select"
                      required
                      value={crudForm.jurusan ?? ''}
                      onChange={(e) => setCrudForm({ ...crudForm, jurusan: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {!jurusanOptions.includes(crudForm.jurusan) && crudForm.jurusan && (
                        <option value={crudForm.jurusan}>{crudForm.jurusan}</option>
                      )}
                      {jurusanOptions.map((j) => (
                        <option key={j} value={j}>{j}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      key="crud-jurusan-input"
                      type="text"
                      required
                      value={crudForm.jurusan ?? ''}
                      onChange={(e) => setCrudForm({ ...crudForm, jurusan: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Jenis Kelamin *</label>
                  <select
                    value={crudForm.jenisKelamin || 'Laki-laki'}
                    onChange={(e) =>
                      setCrudForm({ ...crudForm, jenisKelamin: e.target.value as 'Laki-laki' | 'Perempuan' })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Status Verifikasi Akun</label>
                  <select
                    value={crudForm.verifikasiStatus || 'Terverifikasi'}
                    onChange={(e) =>
                      setCrudForm({ ...crudForm, verifikasiStatus: e.target.value as AlumniVerificationStatus })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Terverifikasi">Terverifikasi</option>
                    <option value="Menunggu">Menunggu</option>
                    <option value="Ditolak">Ditolak</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Email</label>
                  <input
                    type="email"
                    value={crudForm.email ?? ''}
                    onChange={(e) => setCrudForm({ ...crudForm, email: e.target.value })}
                    placeholder="Kosongkan untuk generate otomatis dari NISN"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Nomor WhatsApp</label>
                  <input
                    type="text"
                    value={crudForm.nomorWhatsapp ?? ''}
                    onChange={(e) => setCrudForm({ ...crudForm, nomorWhatsapp: e.target.value })}
                    placeholder="08..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tempat Lahir</label>
                  <input
                    type="text"
                    value={crudForm.tempatLahir ?? ''}
                    onChange={(e) => setCrudForm({ ...crudForm, tempatLahir: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tanggal Lahir</label>
                  <input
                    type="date"
                    value={crudForm.tanggalLahir ?? ''}
                    onChange={(e) => setCrudForm({ ...crudForm, tanggalLahir: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Alamat</label>
                  <input
                    type="text"
                    value={crudForm.alamat ?? ''}
                    onChange={(e) => setCrudForm({ ...crudForm, alamat: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                {!editingAlumni && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium mb-1">Kata Sandi Akun Alumni (Opsional)</label>
                    <input
                      type="text"
                      value={crudForm.password ?? ''}
                      onChange={(e) => setCrudForm({ ...crudForm, password: e.target.value })}
                      placeholder="Minimal 8 karakter (kosongkan untuk default: Alumni123!)"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wide text-[#15803D]">
                  Sinkronisasi Status Penyaluran &amp; Tracer Study
                </p>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Status Setelah Lulus</label>
                    <select
                      value={crudForm.statusPekerjaanSaatIni ?? ''}
                      onChange={(e) =>
                        setCrudForm({
                          ...crudForm,
                          statusPekerjaanSaatIni: e.target.value as '' | AlumniWorkStatus,
                        })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="">-- Belum terlacak (tidak masuk Tracer) --</option>
                      <option value="Bekerja">Bekerja</option>
                      <option value="Melanjutkan pendidikan">Melanjutkan Pendidikan</option>
                      <option value="Berwirausaha">Berwirausaha</option>
                      <option value="Mencari pekerjaan">Mencari Pekerjaan</option>
                    </select>
                  </div>

                  {crudForm.statusPekerjaanSaatIni === 'Bekerja' && (
                    <div>
                      <label className="block text-xs font-medium mb-1">Perusahaan Mitra BKK (Opsional)</label>
                      <select
                        value={crudForm.companyIdSaatIni ?? ''}
                        onChange={(e) => {
                          const cid = e.target.value;
                          const comp = companies.find((c) => c.id === cid);
                          setCrudForm({
                            ...crudForm,
                            companyIdSaatIni: cid,
                            perusahaanSaatIni: comp ? comp.namaPerusahaan : crudForm.perusahaanSaatIni,
                          });
                        }}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="">-- Isi Nama Perusahaan Manual --</option>
                        {companies.map((c) => (
                          <option key={c.id} value={c.id}>{c.namaPerusahaan}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {crudForm.statusPekerjaanSaatIni && (
                    <>
                      <div>
                        <label className="block text-xs font-medium mb-1">
                          {crudForm.statusPekerjaanSaatIni === 'Melanjutkan pendidikan'
                            ? 'Nama Perguruan Tinggi'
                            : crudForm.statusPekerjaanSaatIni === 'Berwirausaha'
                            ? 'Nama / Jenis Usaha'
                            : 'Nama Perusahaan / Instansi'}
                        </label>
                        <input
                          type="text"
                          value={crudForm.perusahaanSaatIni ?? ''}
                          onChange={(e) =>
                            setCrudForm({
                              ...crudForm,
                              perusahaanSaatIni: e.target.value,
                              companyIdSaatIni: '',
                            })
                          }
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">
                          {crudForm.statusPekerjaanSaatIni === 'Melanjutkan pendidikan'
                            ? 'Program Studi'
                            : 'Jabatan / Posisi'}
                        </label>
                        <input
                          type="text"
                          value={crudForm.jabatanSaatIni ?? ''}
                          onChange={(e) => setCrudForm({ ...crudForm, jabatanSaatIni: e.target.value })}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                      {(crudForm.statusPekerjaanSaatIni === 'Bekerja' ||
                        crudForm.statusPekerjaanSaatIni === 'Berwirausaha') && (
                        <div>
                          <label className="block text-xs font-medium mb-1">Kesesuaian dengan Jurusan</label>
                          <select
                            value={crudForm.kesesuaianJurusan || 'Sesuai'}
                            onChange={(e) =>
                              setCrudForm({
                                ...crudForm,
                                kesesuaianJurusan: e.target.value as NonNullable<
                                  TracerStudy['kesesuaianJurusan']
                                >,
                              })
                            }
                            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            <option value="Sesuai">Sesuai</option>
                            <option value="Tidak Sesuai">Tidak Sesuai</option>
                          </select>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setCrudOpen(false);
                    setEditingAlumni(null);
                  }}
                  className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingCrud}
                  className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white disabled:opacity-50"
                >
                  {savingCrud ? 'Menyimpan...' : editingAlumni ? 'Simpan Perubahan' : 'Tambah Alumni'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Upload Data Alumni Massal (CSV) */}
      {uploadModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="font-display font-bold text-lg flex items-center gap-2">
                  <Upload className="w-5 h-5 text-[#2563EB]" /> Upload Data Alumni Secara Massal (CSV)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Impor data lulusan beserta akun login alumni dari file CSV (mendukung pemisah koma maupun titik koma Excel).
                </p>
              </div>
              <button
                type="button"
                disabled={isImporting}
                onClick={() => setUploadModalOpen(false)}
                aria-label="Tutup modal upload"
                className="disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                }}
                onDrop={async (e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0];
                  if (!dropped) return;
                  if (dropped.size > 15 * 1024 * 1024) {
                    const msg = 'Ukuran file CSV maksimal 15 MB.';
                    setUploadError(msg);
                    showToast(msg, 'error');
                    return;
                  }
                  try {
                    const { headers, rows } = await parseCsvFile(dropped);
                    processParsedAlumniCsv(headers, rows, dropped.name);
                  } catch (err) {
                    const msg = err instanceof Error ? err.message : 'Gagal membaca file yang dilepas.';
                    setUploadError(msg);
                    showToast(msg, 'error');
                  }
                }}
                className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700"
              >
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    1. Siapkan Berkas CSV (atau tarik &amp; lepas file ke sini)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Kolom wajib: <code className="font-mono">namaLengkap, nisn</code>. Kolom opsional:{' '}
                    <code className="font-mono">
                      email, nis, tahunLulus, jurusan, jenisKelamin, nomorWhatsapp, alamat, statusPekerjaanSaatIni, perusahaanSaatIni, jabatanSaatIni
                    </code>.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleDownloadCsvTemplate}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <FileDown className="w-3.5 h-3.5 text-[#2563EB]" />
                      Unduh Template CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => csvInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Pilih File CSV
                    </button>
                    <input
                      key="alumni-csv-file-input"
                      ref={csvInputRef}
                      type="file"
                      accept=".csv,.txt,text/csv,application/csv,application/vnd.ms-excel"
                      onChange={handleCsvFileSelected}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={() => setPasteCsvOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <FileText className="w-3.5 h-3.5 text-slate-600" />
                      {pasteCsvOpen ? 'Tutup Tempel CSV' : 'Tempel Teks CSV'}
                    </button>
                  </div>
                  {uploadFileName && (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                      Sumber data: <span className="font-mono">{uploadFileName}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-3">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    2. Pengaturan Akun Hasil Impor
                  </p>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Kata Sandi Default Akun Alumni (Min. 8 karakter)
                    </label>
                    <input
                      type="text"
                      minLength={8}
                      value={defaultImportPassword ?? ''}
                      onChange={(e) => setDefaultImportPassword(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(autoVerifyImport)}
                      onChange={(e) => setAutoVerifyImport(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Otomatis tandai sebagai <strong>Terverifikasi</strong> agar alumni dapat langsung login menggunakan email &amp; kata sandi default.
                    </span>
                  </label>
                </div>
              </div>

              {pasteCsvOpen && (
                <div className="space-y-2 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tempel isi CSV atau salinan tabel Excel / Google Sheets (baris pertama harus header):
                  </label>
                  <textarea
                    rows={5}
                    value={pasteCsvText ?? ''}
                    onChange={(e) => setPasteCsvText(e.target.value)}
                    placeholder={'namaLengkap,nisn,nis,tahunLulus,jurusan,jenisKelamin,email\nAndi Wijaya,0065432999,210099,2025,Rekayasa Perangkat Lunak,Laki-laki,andi@alumni.sch.id'}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => processCsvRawText(pasteCsvText, 'Teks CSV (Tempel Manual)')}
                      className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
                    >
                      Proses Teks CSV
                    </button>
                  </div>
                </div>
              )}

              {uploadError && (
                <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                  {uploadError}
                </div>
              )}

              {uploadPreview.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      Pratinjau Data ({uploadPreview.length} baris)
                    </h3>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        Valid: {uploadPreview.filter((p) => !p.error).length}
                      </span>
                      <span className="text-red-600 font-semibold">
                        Dilewati: {uploadPreview.filter((p) => p.error).length}
                      </span>
                    </div>
                  </div>
                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto max-h-72">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase text-slate-500 sticky top-0">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Nama &amp; NISN</th>
                          <th className="px-3 py-2">Lulus &amp; Jurusan</th>
                          <th className="px-3 py-2">Email</th>
                          <th className="px-3 py-2">Status Validasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {uploadPreview.map((item) => (
                          <tr
                            key={item.rowNumber}
                            className={item.error ? 'bg-red-50/50 dark:bg-red-950/20' : ''}
                          >
                            <td className="px-3 py-2 font-mono">{item.rowNumber}</td>
                            <td className="px-3 py-2">
                              <p className="font-semibold">{item.row.namaLengkap || '-'}</p>
                              <p className="font-mono text-[11px] text-slate-500">
                                {item.row.nisn || '-'} / {item.row.nis || '-'}
                              </p>
                            </td>
                            <td className="px-3 py-2">
                              {item.row.tahunLulus} · {item.row.jurusan}
                            </td>
                            <td className="px-3 py-2 font-mono">{item.row.email || '-'}</td>
                            <td className="px-3 py-2">
                              {item.error ? (
                                <span className="text-red-600 font-semibold">{item.error}</span>
                              ) : (
                                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                  Siap Impor
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {importProgress && (
                <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0F294A] dark:text-blue-200">
                      Mengirim Batch {importProgress.currentBatch} dari {importProgress.totalBatches} (maks. 500 baris/batch)...
                    </span>
                    <span className="font-mono font-bold text-[#2563EB] dark:text-blue-300">
                      {importProgress.processed} / {importProgress.total} baris (
                      {importProgress.total > 0
                        ? Math.round((importProgress.processed / importProgress.total) * 100)
                        : 0}
                      %)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#2563EB] transition-all duration-300"
                      style={{
                        width: `${
                          importProgress.total > 0
                            ? Math.round((importProgress.processed / importProgress.total) * 100)
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Tersimpan: <strong>{importProgress.inserted}</strong> · Dilewati:{' '}
                    <strong>{importProgress.skipped}</strong>
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900">
              <button
                type="button"
                disabled={isImporting}
                onClick={() => setUploadModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isImporting || uploadPreview.filter((p) => !p.error).length === 0}
                onClick={handleConfirmBulkImport}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {isImporting && importProgress
                  ? `Mengimpor Batch ${importProgress.currentBatch}/${importProgress.totalBatches}...`
                  : isImporting
                  ? 'Mengimpor...'
                  : `Impor ${uploadPreview.filter((p) => !p.error).length} Data Valid`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pratinjau Cetak & Unduh PDF Data Alumni */}
      {printPreviewOpen && (
        <div
          id="print-preview-root"
          className="fixed inset-0 z-50 bg-slate-950/75 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Cetak & PDF Data Alumni Terpadu"
        >
          <div className="w-full max-w-5xl bg-white text-slate-900 rounded-xl shadow-2xl overflow-hidden my-2">
            <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-slate-900 text-white border-b border-slate-700">
              <div>
                <h3 className="font-display font-bold text-sm">
                  Pratinjau Cetak &amp; PDF — Data Alumni Terpadu
                </h3>
                <p className="text-[11px] text-slate-300">
                  {printBlocked
                    ? 'Dialog cetak browser diblokir di mode iframe preview. Silakan klik "Unduh PDF (.pdf)".'
                    : 'Unduh file PDF siap cetak (A4 Landscape) atau cetak langsung ke printer.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Unduh PDF (.pdf)
                </button>
                <button
                  type="button"
                  onClick={handleTriggerNativePrint}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Langsung
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewOpen(false)}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-700 text-slate-100 hover:bg-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                  Tutup
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-10 space-y-6 bg-white text-slate-900">
              <div className="flex items-center gap-4 pb-4 border-b-2 border-[#0F294A]">
                <SchoolLogoMark
                  logoUrl={schoolSettings.logoUrl}
                  schoolName={schoolSettings.namaSekolah}
                  accentColor={schoolSettings.warnaIdentitas}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-xl font-bold text-[#0F294A] uppercase tracking-tight">
                    {schoolSettings.namaSekolah}
                  </h2>
                  <p className="text-xs text-slate-600">
                    NPSN: {schoolSettings.npsn} · {schoolSettings.alamat}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Email: {schoolSettings.email} · Telp: {schoolSettings.telepon} · Website: {schoolSettings.website}
                  </p>
                </div>
              </div>

              <div className="text-center space-y-1">
                <h4 className="font-display text-base sm:text-lg font-bold text-slate-900 uppercase tracking-wide">
                  Daftar Data Alumni Terpadu (Integrasi BKK &amp; Tracer)
                </h4>
                <p className="text-xs text-slate-600">
                  Dicetak pada: {formatTanggalId(new Date().toISOString().slice(0, 10))} · Kategori:{' '}
                  {filterLabelMap[filterMode]} · Total: {filtered.length} alumni
                </p>
              </div>

              <table className="w-full text-xs border border-slate-300 border-collapse">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="border border-slate-300 px-2.5 py-2 text-center w-10">No</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">NISN / NIS</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">Nama Lengkap</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">Angkatan &amp; Jurusan</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">Verifikasi</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">Status Pekerjaan</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">Perusahaan / Instansi</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="border border-slate-300 px-3 py-4 text-center text-slate-500">
                        Tidak ada data alumni yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((a, idx) => (
                      <tr key={a.id}>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-center font-mono">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono">
                          {a.nisn} / {a.nis}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                          {a.namaLengkap}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          {a.tahunLulus} · {a.jurusan}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-medium">
                          {a.verifikasiStatus}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          {a.statusPekerjaanSaatIni || 'Belum terlacak'}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          {a.perusahaanSaatIni
                            ? `${a.perusahaanSaatIni}${a.jabatanSaatIni ? ` · ${a.jabatanSaatIni}` : ''}`
                            : '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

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
                  <p className="font-semibold text-slate-800">Kepala BKK &amp; Alumni</p>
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

function normalizeTracerCompanyKey(name?: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function TracerStudyManagerPage() {
  const { adapter, session, schoolSettings, refreshSchoolSettings, showToast, askConfirm } = usePortal();
  const [tracers, setTracers] = useState<TracerStudy[]>([]);
  const [alumniList, setAlumniList] = useState<Alumni[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [periodInput, setPeriodInput] = useState(schoolSettings.tracerActivePeriod || '');
  const [allowEdit, setAllowEdit] = useState(Boolean(schoolSettings.tracerAllowEdit));

  const [search, setSearch] = useState('');
  const [filterTahun, setFilterTahun] = useState('ALL');
  const [filterJurusan, setFilterJurusan] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterPerusahaan, setFilterPerusahaan] = useState('ALL');
  const [filterPeriode, setFilterPeriode] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTracer, setEditingTracer] = useState<TracerStudy | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [printBlocked, setPrintBlocked] = useState(false);

  // Upload Data CSV Tracer Study state (terintegrasi ke Data Alumni Terpadu)
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadPreview, setUploadPreview] = useState<ParsedTracerCsvPreviewItem[]>([]);
  const [uploadFileName, setUploadFileName] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pasteCsvOpen, setPasteCsvOpen] = useState(false);
  const [pasteCsvText, setPasteCsvText] = useState('');
  const [defaultPeriodeImport, setDefaultPeriodeImport] = useState(schoolSettings.tracerActivePeriod || '');
  const [autoCreateMissingAlumni, setAutoCreateMissingAlumni] = useState(true);
  const [defaultImportPassword, setDefaultImportPassword] = useState('Alumni123!');
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    processed: number;
    total: number;
    currentBatch: number;
    totalBatches: number;
    inserted: number;
    updated: number;
    skipped: number;
  } | null>(null);
  const tracerCsvInputRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState({
    alumniId: '',
    periode: schoolSettings.tracerActivePeriod || 'Tracer Study 2025',
    statusSetelahLulus: 'Bekerja' as AlumniWorkStatus,
    companyId: '',
    namaPerusahaan: '',
    jabatan: '',
    kesesuaianJurusan: 'Sesuai' as NonNullable<TracerStudy['kesesuaianJurusan']>,
    namaPerguruanTinggi: '',
    programStudi: '',
    jenisUsaha: '',
    saranUntukSekolah: '',
  });

  useEffect(() => {
    setPeriodInput(schoolSettings.tracerActivePeriod || '');
    setAllowEdit(Boolean(schoolSettings.tracerAllowEdit));
    setDefaultPeriodeImport(schoolSettings.tracerActivePeriod || '');
  }, [schoolSettings.tracerActivePeriod, schoolSettings.tracerAllowEdit]);

  useEffect(() => {
    document.body.classList.toggle('print-modal-active', printPreviewOpen);
    return () => {
      document.body.classList.remove('print-modal-active');
    };
  }, [printPreviewOpen]);

  const load = async () => {
    const snapRes = await adapter.getDashboardSnapshot();
    if (snapRes.success && snapRes.data) {
      setTracers(snapRes.data.tracerStudies || []);
      setCompanies(snapRes.data.companies || []);
      const list = snapRes.data.alumni || [];
      setAlumniList(list);
      setForm((prev) => {
        if (list.length === 0) return { ...prev, alumniId: '' };
        const stillExists = list.some((a) => a.id === prev.alumniId);
        return stillExists ? prev : { ...prev, alumniId: list[0].id };
      });
    }
  };

  useEffect(() => {
    load();
    const unsub = subscribeSwrUpdates((key) => {
      if (
        key.startsWith('snapshot:') ||
        key.startsWith('tracers:') ||
        key.startsWith('alumni:') ||
        key.startsWith('companies:')
      ) {
        load();
      }
    });
    return unsub;
  }, [adapter]);

  const isSuperAdmin = session?.user.role === 'SUPER_ADMIN';
  const canConfig =
    isSuperAdmin ||
    session?.user.role === 'ADMIN_UTAMA' ||
    session?.user.role === 'ADMIN_BKK';
  const canEditPeriod = canConfig;

  const tahunOptions = Array.from(new Set(tracers.map((t) => Number(t.tahunLulus)).filter(Boolean))).sort((a, b) => b - a);
  const jurusanOptions = Array.from(
    new Set([
      ...(schoolSettings.kompetensiJurusan || []).map((j) => asStr(j)),
      ...tracers.map((t) => asStr(t.kompetensiKeahlian)).filter(Boolean),
    ])
  ).sort((a, b) => asStr(a).localeCompare(asStr(b)));

  const perusahaanOptions = (() => {
    const seen = new Map<string, string>();
    companies.forEach((c) => {
      const key = normalizeTracerCompanyKey(asStr(c.namaPerusahaan));
      if (key && !seen.has(key)) seen.set(key, asStr(c.namaPerusahaan).trim());
    });
    tracers.forEach((t) => {
      const key = normalizeTracerCompanyKey(asStr(t.namaPerusahaan));
      if (key && !seen.has(key)) seen.set(key, asStr(t.namaPerusahaan).trim());
    });
    return Array.from(seen.values()).sort((a, b) => asStr(a).localeCompare(asStr(b)));
  })();

  const periodeOptions = Array.from(
    new Set([
      asStr(schoolSettings.tracerActivePeriod),
      ...tracers.map((t) => asStr(t.periode)).filter(Boolean),
    ].filter(Boolean))
  ).sort((a, b) => asStr(b).localeCompare(asStr(a)));

  const selectedCompanyFilterNorm =
    filterPerusahaan !== 'ALL' ? normalizeTracerCompanyKey(filterPerusahaan) : '';
  const matchedCompanyFilterObj = selectedCompanyFilterNorm
    ? companies.find((c) => normalizeTracerCompanyKey(c.namaPerusahaan) === selectedCompanyFilterNorm)
    : undefined;

  const filteredTracers = tracers.filter((t) => {
    if (filterTahun !== 'ALL' && String(t.tahunLulus) !== filterTahun) return false;
    if (filterJurusan !== 'ALL' && t.kompetensiKeahlian !== filterJurusan) return false;
    if (filterStatus !== 'ALL' && t.statusSetelahLulus !== filterStatus) return false;
    if (filterPeriode !== 'ALL' && t.periode !== filterPeriode) return false;
    if (selectedCompanyFilterNorm) {
      const rowNorm = normalizeTracerCompanyKey(t.namaPerusahaan);
      const matchesName = rowNorm === selectedCompanyFilterNorm;
      const matchesId = Boolean(matchedCompanyFilterObj && t.companyId === matchedCompanyFilterObj.id);
      if (!matchesName && !matchesId) return false;
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const haystack = [
        t.alumniNama,
        String(t.tahunLulus),
        t.kompetensiKeahlian,
        t.periode,
        t.statusSetelahLulus,
        t.namaPerusahaan || '',
        t.jabatan || '',
        t.namaPerguruanTinggi || '',
        t.programStudi || '',
        t.jenisUsaha || '',
        t.saranUntukSekolah || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const hasActiveFilters = Boolean(
    search.trim() ||
      filterTahun !== 'ALL' ||
      filterJurusan !== 'ALL' ||
      filterStatus !== 'ALL' ||
      filterPerusahaan !== 'ALL' ||
      filterPeriode !== 'ALL'
  );

  const resetFilters = () => {
    setSearch('');
    setFilterTahun('ALL');
    setFilterJurusan('ALL');
    setFilterStatus('ALL');
    setFilterPerusahaan('ALL');
    setFilterPeriode('ALL');
  };

  const buildFilterSummary = () => {
    const parts: string[] = [];
    if (filterTahun !== 'ALL') parts.push(`Lulusan ${filterTahun}`);
    if (filterJurusan !== 'ALL') parts.push(`Jurusan ${filterJurusan}`);
    if (filterStatus !== 'ALL') parts.push(`Status ${filterStatus}`);
    if (filterPerusahaan !== 'ALL') parts.push(`Perusahaan ${filterPerusahaan}`);
    if (filterPeriode !== 'ALL') parts.push(`Periode ${filterPeriode}`);
    if (search.trim()) parts.push(`Cari "${search.trim()}"`);
    return parts.length > 0 ? parts.join(' · ') : 'Semua Data Tracer Study';
  };

  const formatInstansiDetail = (t: TracerStudy) => {
    const main = t.namaPerusahaan || t.namaPerguruanTinggi || t.jenisUsaha || '-';
    const sub = t.jabatan ? ` (${t.jabatan})` : t.programStudi ? ` (${t.programStudi})` : '';
    return `${main}${sub}`;
  };

  const formatLinieritasDetail = (t: TracerStudy) => {
    const raw = t.kesesuaianJurusan as string | undefined;
    if (raw === 'Sangat Sesuai' || raw === 'Sesuai') return 'Sesuai';
    if (raw === 'Kurang Sesuai' || raw === 'Tidak Sesuai') return 'Tidak Sesuai';
    return t.statusSetelahLulus === 'Bekerja' ? 'Sesuai' : '-';
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adapter.updateSchoolSettings({
      tracerActivePeriod: canEditPeriod ? periodInput.trim() : schoolSettings.tracerActivePeriod,
      tracerAllowEdit: allowEdit,
    });
    if (res.success) {
      await refreshSchoolSettings();
      showToast(
        canEditPeriod
          ? 'Konfigurasi periode & kebijakan Tracer Study diperbarui.'
          : 'Kebijakan pengeditan Tracer Study diperbarui.',
        'success'
      );
    } else {
      showToast(res.error || 'Gagal menyimpan konfigurasi.', 'error');
    }
  };

  const openCreateModal = () => {
    if (alumniList.length === 0) {
      showToast(
        'Belum ada data alumni. Tambahkan data di menu Data Alumni Terpadu terlebih dahulu.',
        'info'
      );
      return;
    }
    setEditingTracer(null);
    setForm({
      alumniId: alumniList[0].id,
      periode: schoolSettings.tracerActivePeriod || 'Tracer Study 2025',
      statusSetelahLulus: 'Bekerja',
      companyId: '',
      namaPerusahaan: '',
      jabatan: '',
      kesesuaianJurusan: 'Sesuai',
      namaPerguruanTinggi: '',
      programStudi: '',
      jenisUsaha: '',
      saranUntukSekolah: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (t: TracerStudy) => {
    const matchedComp =
      (t.companyId && companies.find((c) => c.id === t.companyId)) ||
      (t.namaPerusahaan
        ? companies.find(
            (c) => normalizeTracerCompanyKey(c.namaPerusahaan) === normalizeTracerCompanyKey(t.namaPerusahaan)
          )
        : undefined);
    setEditingTracer(t);
    setForm({
      alumniId: t.alumniId || alumniList[0]?.id || '',
      periode: t.periode || schoolSettings.tracerActivePeriod || 'Tracer Study 2025',
      statusSetelahLulus: coerceSelectableWorkStatus(t.statusSetelahLulus, 'Mencari pekerjaan'),
      companyId: matchedComp?.id || t.companyId || '',
      namaPerusahaan: t.namaPerusahaan || '',
      jabatan: t.jabatan || '',
      kesesuaianJurusan:
        (t.kesesuaianJurusan as string) === 'Kurang Sesuai' || t.kesesuaianJurusan === 'Tidak Sesuai'
          ? 'Tidak Sesuai'
          : 'Sesuai',
      namaPerguruanTinggi: t.namaPerguruanTinggi || '',
      programStudi: t.programStudi || '',
      jenisUsaha: t.jenisUsaha || '',
      saranUntukSekolah: t.saranUntukSekolah || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const alm = alumniList.find((a) => a.id === form.alumniId);
    if (!alm && !editingTracer) {
      showToast('Pilih alumni yang valid terlebih dahulu.', 'error');
      return;
    }
    setIsSaving(true);
    try {
      const matchedCompany = form.companyId
        ? companies.find((c) => c.id === form.companyId)
        : companies.find(
            (c) => normalizeTracerCompanyKey(c.namaPerusahaan) === normalizeTracerCompanyKey(form.namaPerusahaan)
          );
      const nextStatus = coerceSelectableWorkStatus(form.statusSetelahLulus);
      const isWorking = nextStatus === 'Bekerja';
      const isStudy = nextStatus === 'Melanjutkan pendidikan';
      const isEntrepreneur = nextStatus === 'Berwirausaha';
      const lockedPeriode = canEditPeriod
        ? form.periode.trim() || schoolSettings.tracerActivePeriod
        : editingTracer
        ? editingTracer.periode
        : schoolSettings.tracerActivePeriod;

      const payload: Omit<
        TracerStudy,
        'id' | 'createdAt' | 'updatedAt' | 'submittedAt' | 'editHistory' | 'statusPengisian'
      > = {
        alumniId: alm?.id || editingTracer!.alumniId,
        alumniNama: alm?.namaLengkap || editingTracer!.alumniNama,
        tahunLulus: alm?.tahunLulus || editingTracer!.tahunLulus,
        kompetensiKeahlian: alm?.jurusan || editingTracer!.kompetensiKeahlian,
        periode: lockedPeriode,
        statusSetelahLulus: nextStatus,
        companyId: isWorking ? matchedCompany?.id || form.companyId || undefined : undefined,
        namaPerusahaan: isWorking ? form.namaPerusahaan.trim() || matchedCompany?.namaPerusahaan : undefined,
        jabatan: isWorking ? form.jabatan.trim() : undefined,
        kesesuaianJurusan: isWorking ? form.kesesuaianJurusan : undefined,
        namaPerguruanTinggi: isStudy ? form.namaPerguruanTinggi.trim() : undefined,
        programStudi: isStudy ? form.programStudi.trim() : undefined,
        jenisUsaha: isEntrepreneur ? form.jenisUsaha.trim() : undefined,
        saranUntukSekolah: form.saranUntukSekolah.trim() || undefined,
      };

      const res = editingTracer
        ? await adapter.updateTracerStudy(editingTracer.id, payload)
        : await adapter.submitTracerStudy(payload);

      if (res.success) {
        showToast(
          res.message ||
            (editingTracer ? 'Data tracer study berhasil diperbarui.' : 'Tracer study berhasil dicatat.'),
          'success'
        );
        setModalOpen(false);
        setEditingTracer(null);
        await load();
      } else {
        showToast(res.error || 'Gagal menyimpan tracer study.', 'error');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteTracer = (t: TracerStudy) => {
    askConfirm({
      title: 'Hapus Data Tracer Study',
      message: `Hapus data tracer study milik "${t.alumniNama}" (${t.periode})? Data status alumni terkait juga akan disesuaikan.`,
      confirmLabel: 'Ya, Hapus',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.deleteTracerStudy(t.id);
        if (res.success) {
          showToast(res.message || 'Data tracer study berhasil dihapus.', 'success');
          await load();
        } else {
          showToast(res.error || 'Gagal menghapus data tracer study.', 'error');
        }
      },
    });
  };

  const handleDownloadCsv = () => {
    exportToCsv(
      'data-tracer-study',
      [
        'No',
        'Nama Alumni',
        'Tahun Lulus',
        'Kompetensi Keahlian',
        'Periode Tracer',
        'Status Setelah Lulus',
        'Perusahaan / Kampus / Usaha',
        'Jabatan / Program Studi',
        'Kesesuaian Jurusan',
        'Saran Untuk Sekolah',
        'Waktu Pengisian',
      ],
      filteredTracers.map((t, index) => [
        index + 1,
        t.alumniNama,
        t.tahunLulus,
        t.kompetensiKeahlian,
        t.periode,
        t.statusSetelahLulus,
        t.namaPerusahaan || t.namaPerguruanTinggi || t.jenisUsaha || '-',
        t.jabatan || t.programStudi || '-',
        t.kesesuaianJurusan ? formatLinieritasDetail(t) : '-',
        t.saranUntukSekolah || '-',
        formatTanggalId(t.submittedAt),
      ])
    );
    showToast(`Berhasil mengunduh ${filteredTracers.length} data tracer study (CSV).`, 'success');
  };

  const handleDownloadPdf = () => {
    try {
      downloadTracerListPdf({
        filename: 'daftar-tracer-study',
        school: schoolSettings,
        printedDate: formatTanggalId(new Date().toISOString().slice(0, 10)),
        filterSummary: buildFilterSummary(),
        rows: filteredTracers.map((t, idx) => [
          idx + 1,
          t.alumniNama,
          `${t.tahunLulus} · ${t.kompetensiKeahlian}`,
          t.periode,
          t.statusSetelahLulus,
          formatInstansiDetail(t),
          formatLinieritasDetail(t),
          formatTanggalId(t.submittedAt),
        ]),
      });
      showToast('Dokumen PDF Tracer Study berhasil diunduh.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat dokumen PDF.', 'error');
    }
  };

  const handleTriggerNativePrint = () => {
    const ok = attemptBrowserPrint();
    if (!ok) {
      setPrintBlocked(true);
      showToast(
        'Browser preview memblokir jendela cetak langsung. Gunakan tombol "Unduh PDF (.pdf)" di pratinjau.',
        'info'
      );
    }
  };

  const handleDownloadTracerCsvTemplate = () => {
    const sampleMajor = schoolSettings.kompetensiJurusan?.[0] || 'Rekayasa Perangkat Lunak';
    const sampleMajor2 = schoolSettings.kompetensiJurusan?.[1] || sampleMajor;
    const periodeSample = schoolSettings.tracerActivePeriod || 'Tracer Study 2025';
    exportToCsv(
      'Template_Upload_Tracer_Study',
      [
        'namaLengkap',
        'nisn',
        'tahunLulus',
        'jurusan',
        'periode',
        'statusSetelahLulus',
        'namaPerusahaan',
        'jabatan',
        'kesesuaianJurusan',
        'namaPerguruanTinggi',
        'programStudi',
        'jenisUsaha',
        'saranUntukSekolah',
        'email',
        'nomorWhatsapp',
      ],
      [
        [
          'Rina Oktaviani',
          '0065432198',
          2025,
          sampleMajor,
          periodeSample,
          'Bekerja',
          'PT Teknologi Nusantara',
          'Junior Web Developer',
          'Sesuai',
          '',
          '',
          '',
          'Perbanyak praktik proyek industri',
          'rina.oktaviani@alumni.sch.id',
          '081234567801',
        ],
        [
          'Bagus Pratama',
          '0065432199',
          2025,
          sampleMajor2,
          periodeSample,
          'Melanjutkan pendidikan',
          '',
          '',
          '',
          'Politeknik Negeri Semarang',
          'D3 Teknik Informatika',
          '',
          'Bimbingan UTBK/SNBP sudah baik',
          'bagus.pratama@alumni.sch.id',
          '081234567802',
        ],
      ]
    );
    showToast('Template CSV Tracer Study berhasil diunduh.', 'info');
  };

  const processParsedTracerCsv = (headers: string[], rows: string[][], sourceLabel: string) => {
    setUploadError(null);
    if (headers.length === 0 || rows.length === 0) {
      const msg = 'File/teks CSV kosong atau belum memiliki baris data di bawah header.';
      setUploadError(msg);
      setUploadPreview([]);
      showToast(msg, 'error');
      return;
    }

    const normHeaders = headers.map(normalizeCsvKey);
    const colIndex = (aliases: string[]): number => normHeaders.findIndex((h) => aliases.includes(h));

    const idxNama = colIndex(['namalengkap', 'namaalumni', 'nama', 'namalulusan']);
    const idxNisn = colIndex(['nisn', 'nomorinduksiswanasional']);
    const idxTahun = colIndex(['tahunlulus', 'angkatan', 'tahun']);
    const idxJurusan = colIndex(['jurusan', 'kompetensikeahlian', 'programkeahlian', 'keahlian']);
    const idxPeriode = colIndex(['periode', 'periodetracer', 'periodetracerstudy']);
    const idxStatus = colIndex([
      'statussetelahlulus',
      'statuslulus',
      'statuspekerjaansaatini',
      'statuspekerjaan',
      'status',
    ]);
    const idxPerusahaan = colIndex([
      'namaperusahaan',
      'perusahaansaatini',
      'perusahaan',
      'perusahaankampususaha',
      'instansiusahakampus',
      'instansi',
    ]);
    const idxJabatan = colIndex(['jabatan', 'jabatansaatini', 'jabatanprogramstudi', 'posisi']);
    const idxKesesuaian = colIndex(['kesesuaianjurusan', 'kesesuaiandenganjurusan', 'kesesuaian', 'linieritas']);
    const idxKampus = colIndex(['namaperguruantinggi', 'perguruantinggi', 'kampus', 'universitas']);
    const idxProdi = colIndex(['programstudi', 'prodi']);
    const idxUsaha = colIndex(['jenisusaha', 'namausaha', 'usaha']);
    const idxSaran = colIndex(['saranuntuksekolah', 'saran', 'masukan']);
    const idxEmail = colIndex(['email', 'alamatemailsiswa', 'surel']);
    const idxWa = colIndex(['nomorwhatsapp', 'nowhatsapp', 'whatsapp', 'nohp', 'telepon', 'nowa']);
    const idxAlamat = colIndex(['alamat', 'alamatlengkap']);
    const idxJk = colIndex(['jeniskelamin', 'jk', 'gender', 'kelamin']);

    if (idxNama === -1 || idxStatus === -1) {
      const msg = `Header CSV tidak dikenali (${headers.join(', ')}). Wajib memiliki minimal kolom "namaLengkap" (atau "Nama Alumni") dan "statusSetelahLulus" (atau "Status Setelah Lulus").`;
      setUploadError(msg);
      setUploadPreview([]);
      showToast(msg, 'error');
      return;
    }

    const stripFormulaPrefix = (val: string) => val.replace(/^'(?=[=+\-@\t\r])/, '').trim();
    const cleanCell = (cells: string[], idx: number) => {
      if (idx < 0 || idx >= cells.length) return '';
      const v = stripFormulaPrefix(cells[idx] || '');
      return v === '-' ? '' : v;
    };

    const preview: ParsedTracerCsvPreviewItem[] = rows.map((cells, rIdx) => {
      const namaLengkap = cleanCell(cells, idxNama);
      const nisn = cleanCell(cells, idxNisn) || undefined;
      const tahunVal = Number(cleanCell(cells, idxTahun));
      const tahunLulus = tahunVal >= 1980 && tahunVal <= 2100 ? tahunVal : undefined;
      const jurusan = cleanCell(cells, idxJurusan) || undefined;
      const periode = cleanCell(cells, idxPeriode) || undefined;
      const rawStatus = cleanCell(cells, idxStatus);
      const parsedStatus = normalizeWorkStatus(rawStatus);

      const rawCombinedInstansi = cleanCell(cells, idxPerusahaan);
      const rawCombinedRole = cleanCell(cells, idxJabatan);
      const rawKampus = cleanCell(cells, idxKampus);
      const rawProdi = cleanCell(cells, idxProdi);
      const rawUsaha = cleanCell(cells, idxUsaha);

      const namaPerusahaan =
        parsedStatus === 'Bekerja' ? rawCombinedInstansi || undefined : undefined;
      const jabatan = parsedStatus === 'Bekerja' ? rawCombinedRole || undefined : undefined;
      const namaPerguruanTinggi =
        parsedStatus === 'Melanjutkan pendidikan'
          ? rawKampus || rawCombinedInstansi || undefined
          : undefined;
      const programStudi =
        parsedStatus === 'Melanjutkan pendidikan'
          ? rawProdi || rawCombinedRole || undefined
          : undefined;
      const jenisUsaha =
        parsedStatus === 'Berwirausaha'
          ? rawUsaha || rawCombinedInstansi || undefined
          : undefined;
      const kesesuaianJurusan =
        parsedStatus === 'Bekerja' || parsedStatus === 'Berwirausaha'
          ? normalizeKesesuaianChoice(cleanCell(cells, idxKesesuaian))
          : undefined;

      const saranUntukSekolah = cleanCell(cells, idxSaran) || undefined;
      const email = cleanCell(cells, idxEmail).toLowerCase() || undefined;
      const nomorWhatsapp = cleanCell(cells, idxWa) || undefined;
      const alamat = cleanCell(cells, idxAlamat) || undefined;
      const jkRaw = cleanCell(cells, idxJk).toLowerCase();
      const jenisKelamin: 'Laki-laki' | 'Perempuan' | undefined = jkRaw
        ? jkRaw.startsWith('p') || jkRaw.includes('wanita')
          ? 'Perempuan'
          : 'Laki-laki'
        : undefined;

      let matched: Alumni | undefined;
      if (nisn) matched = alumniList.find((a) => asStr(a.nisn).trim() === nisn);
      if (!matched && email) matched = alumniList.find((a) => asStr(a.email).trim().toLowerCase() === email);
      if (!matched && namaLengkap) {
        const normNama = namaLengkap.toLowerCase();
        if (tahunLulus) {
          matched = alumniList.find(
            (a) => asStr(a.namaLengkap).trim().toLowerCase() === normNama && Number(a.tahunLulus) === tahunLulus
          );
        }
        if (!matched) {
          const sameName = alumniList.filter((a) => asStr(a.namaLengkap).trim().toLowerCase() === normNama);
          if (sameName.length === 1) matched = sameName[0];
        }
      }

      let baseError: string | undefined;
      if (!namaLengkap) {
        baseError = 'Nama Alumni wajib diisi.';
      } else if (!parsedStatus) {
        baseError = rawStatus
          ? `Status "${rawStatus}" tidak valid.`
          : 'Status Setelah Lulus wajib diisi.';
      }

      return {
        rowNumber: rIdx + 1,
        row: {
          namaLengkap,
          nisn,
          tahunLulus,
          jurusan,
          periode,
          statusSetelahLulus: parsedStatus || 'Bekerja',
          namaPerusahaan,
          jabatan,
          kesesuaianJurusan,
          namaPerguruanTinggi,
          programStudi,
          jenisUsaha,
          saranUntukSekolah,
          email,
          nomorWhatsapp,
          alamat,
          jenisKelamin,
        },
        matchedAlumniId: matched?.id,
        matchedAlumniName: matched?.namaLengkap,
        baseError,
      };
    });

    setUploadFileName(sourceLabel);
    setUploadPreview(preview);
  };

  const processTracerCsvRawText = (text: string, sourceLabel: string) => {
    const { headers, rows } = parseCsvText(text);
    processParsedTracerCsv(headers, rows, sourceLabel);
  };

  const handleTracerCsvFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      const msg = 'Ukuran file CSV maksimal 15 MB.';
      setUploadError(msg);
      showToast(msg, 'error');
      inputEl.value = '';
      return;
    }

    let parsed: { headers: string[]; rows: string[][] };
    try {
      parsed = await parseCsvFile(file);
    } catch (err) {
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      const msg = `Gagal membaca file CSV${detail}. Pastikan file berformat .csv atau gunakan fitur Tempel CSV.`;
      setUploadError(msg);
      showToast(msg, 'error');
      inputEl.value = '';
      return;
    } finally {
      inputEl.value = '';
    }

    try {
      processParsedTracerCsv(parsed.headers, parsed.rows, file.name);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses pratinjau data CSV Tracer Study.';
      setUploadError(msg);
      showToast(msg, 'error');
    }
  };

  const getTracerPreviewError = (item: ParsedTracerCsvPreviewItem): string | undefined => {
    if (item.baseError) return item.baseError;
    if (!item.matchedAlumniId && !autoCreateMissingAlumni) {
      return 'Alumni belum terdaftar di Data Alumni Terpadu.';
    }
    return undefined;
  };

  const handleConfirmTracerBulkImport = async () => {
    const validRows = uploadPreview.filter((p) => !getTracerPreviewError(p)).map((p) => p.row);
    if (validRows.length === 0) {
      showToast('Tidak ada baris data tracer yang valid untuk diimpor.', 'error');
      return;
    }
    if (autoCreateMissingAlumni && defaultImportPassword.trim().length < 8) {
      showToast('Kata sandi default minimal 8 karakter.', 'error');
      return;
    }

    const CHUNK_SIZE = 500;
    const totalRows = validRows.length;
    const totalBatches = Math.ceil(totalRows / CHUNK_SIZE);
    let totalInsertedTracer = 0;
    let totalUpdatedTracer = 0;
    let totalCreatedAlumni = 0;
    let totalSkipped = 0;

    setUploadError(null);
    setIsImporting(true);
    setImportProgress({
      processed: 0,
      total: totalRows,
      currentBatch: 1,
      totalBatches,
      inserted: 0,
      updated: 0,
      skipped: 0,
    });

    try {
      for (let batchIdx = 0; batchIdx < totalBatches; batchIdx += 1) {
        const start = batchIdx * CHUNK_SIZE;
        const chunk = validRows.slice(start, start + CHUNK_SIZE);
        setImportProgress({
          processed: start,
          total: totalRows,
          currentBatch: batchIdx + 1,
          totalBatches,
          inserted: totalInsertedTracer,
          updated: totalUpdatedTracer,
          skipped: totalSkipped,
        });

        const res = await adapter.bulkImportTracerStudy(chunk, {
          defaultPeriode: canEditPeriod
            ? defaultPeriodeImport.trim() || schoolSettings.tracerActivePeriod
            : schoolSettings.tracerActivePeriod,
          autoCreateMissingAlumni,
          defaultPassword: defaultImportPassword.trim(),
        });

        if (!res.success || !res.data) {
          const savedSoFar = totalInsertedTracer + totalUpdatedTracer;
          const errMsg = `Batch ${batchIdx + 1}/${totalBatches} gagal: ${res.error || 'Gagal mengimpor data Tracer Study.'}${
            savedSoFar > 0 ? ` (${savedSoFar} data pada batch sebelumnya sudah tersimpan.)` : ''
          }`;
          setUploadError(errMsg);
          showToast(errMsg, 'error');
          if (savedSoFar > 0) await load();
          return;
        }

        totalInsertedTracer += res.data.insertedTracerCount;
        totalUpdatedTracer += res.data.updatedTracerCount;
        totalCreatedAlumni += res.data.createdAlumniCount;
        totalSkipped += res.data.skippedCount;
        setImportProgress({
          processed: Math.min(start + chunk.length, totalRows),
          total: totalRows,
          currentBatch: batchIdx + 1,
          totalBatches,
          inserted: totalInsertedTracer,
          updated: totalUpdatedTracer,
          skipped: totalSkipped,
        });
      }

      showToast(
        `${totalInsertedTracer + totalUpdatedTracer} data Tracer Study berhasil diimpor (${totalCreatedAlumni} alumni baru dibuat) dalam ${totalBatches} batch.`,
        'success'
      );
      setUploadModalOpen(false);
      setUploadPreview([]);
      setUploadFileName('');
      await load();
    } finally {
      setIsImporting(false);
      setImportProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-[#2563EB]" /> Manajemen Tracer Study
          </h1>
          <p className="text-xs text-slate-500">
            Setiap jawaban tracer otomatis memperbarui ringkasan status alumni dan riwayat pekerjaannya. Data dari Data Alumni Terpadu juga tersinkron ke tabel ini.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Tracer Study
          </button>
          {canConfig && (
            <button
              type="button"
              onClick={() => {
                setUploadPreview([]);
                setUploadFileName('');
                setUploadError(null);
                setPasteCsvOpen(false);
                setPasteCsvText('');
                setDefaultPeriodeImport(schoolSettings.tracerActivePeriod || 'Tracer Study 2025');
                setUploadModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69]"
            >
              <Upload className="w-3.5 h-3.5" /> Upload Data
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPrintBlocked(false);
              setPrintPreviewOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Printer className="w-3.5 h-3.5 text-[#2563EB]" /> Cetak/Pdf
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800"
          >
            <Download className="w-3.5 h-3.5" /> Download CSV
          </button>
        </div>
      </div>

      {canConfig && (
        <form
          onSubmit={handleSaveConfig}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col md:flex-row md:items-end gap-4"
        >
          <div className="flex-1">
            <label className="block text-xs font-medium mb-1">
              Periode Tracer Study Aktif
              {!canEditPeriod && (
                <span className="ml-2 text-[11px] font-normal text-slate-500">
                  (Terkunci · Super Admin / Admin BKK)
                </span>
              )}
            </label>
            <div className="relative">
              <input
                type="text"
                readOnly={!canEditPeriod}
                disabled={!canEditPeriod}
                value={canEditPeriod ? (periodInput ?? '') : (schoolSettings.tracerActivePeriod ?? '')}
                onChange={(e) => {
                  if (canEditPeriod) setPeriodInput(e.target.value);
                }}
                className={`w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 ${
                  canEditPeriod
                    ? 'bg-white dark:bg-slate-950'
                    : 'pr-9 bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 cursor-not-allowed'
                }`}
              />
              {!canEditPeriod && (
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              )}
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium pb-2">
            <input type="checkbox" checked={Boolean(allowEdit)} onChange={(e) => setAllowEdit(e.target.checked)} />
            Izinkan alumni memperbarui jawaban tracer
          </label>
          <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800">
            Simpan Kebijakan
          </button>
        </form>
      )}

      {/* Search & Multi-Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search ?? ''}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama alumni, perusahaan, jabatan, kampus..."
              aria-label="Cari data tracer study"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <select
            value={filterTahun || 'ALL'}
            onChange={(e) => setFilterTahun(e.target.value)}
            aria-label="Filter Tahun Kelulusan"
            className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">Semua Tahun Lulus</option>
            {tahunOptions.map((y) => (
              <option key={y} value={String(y)}>
                Lulus {y}
              </option>
            ))}
          </select>
          <select
            value={filterJurusan || 'ALL'}
            onChange={(e) => setFilterJurusan(e.target.value)}
            aria-label="Filter Jurusan"
            className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">Semua Jurusan</option>
            {jurusanOptions.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>
          <select
            value={filterStatus || 'ALL'}
            onChange={(e) => setFilterStatus(e.target.value)}
            aria-label="Filter Status Pekerjaan"
            className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">Semua Status Lulus</option>
            <option value="Bekerja">Bekerja</option>
            <option value="Melanjutkan pendidikan">Melanjutkan Pendidikan</option>
            <option value="Berwirausaha">Berwirausaha</option>
            <option value="Mencari pekerjaan">Mencari Pekerjaan</option>
          </select>
          <select
            value={filterPeriode || 'ALL'}
            onChange={(e) => setFilterPeriode(e.target.value)}
            aria-label="Filter Periode Tracer"
            className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">Semua Periode Tracer</option>
            {periodeOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <select
              value={filterPerusahaan || 'ALL'}
              onChange={(e) => setFilterPerusahaan(e.target.value)}
              aria-label="Filter Perusahaan"
              className="w-full sm:w-72 px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="ALL">Semua Perusahaan / Mitra</option>
              {perusahaanOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <X className="w-3.5 h-3.5" /> Reset Filter
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Menampilkan <strong className="text-slate-800 dark:text-slate-100">{filteredTracers.length}</strong> dari{' '}
            <strong className="text-slate-800 dark:text-slate-100">{tracers.length}</strong> data tracer
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Alumni &amp; Angkatan</th>
              <th className="px-4 py-3">Periode</th>
              <th className="px-4 py-3">Status Setelah Lulus</th>
              <th className="px-4 py-3">Instansi / Usaha / Kampus</th>
              <th className="px-4 py-3">Kesesuaian Jurusan</th>
              <th className="px-4 py-3">Waktu Pengisian</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredTracers.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-500">
                  {tracers.length === 0
                    ? 'Belum ada data Tracer Study yang tercatat.'
                    : 'Tidak ada data Tracer Study yang sesuai dengan pencarian atau filter.'}
                </td>
              </tr>
            ) : (
              filteredTracers.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900 dark:text-white">{t.alumniNama}</p>
                    <p className="text-xs text-slate-500">
                      {t.tahunLulus} · {t.kompetensiKeahlian}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">{t.periode}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-[#2563EB] whitespace-nowrap">
                    {t.statusSetelahLulus}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium text-slate-800 dark:text-slate-200">
                      {t.namaPerusahaan || t.namaPerguruanTinggi || t.jenisUsaha || '-'}
                    </p>
                    {(t.jabatan || t.programStudi) && (
                      <p className="text-[11px] text-slate-500">{t.jabatan || t.programStudi}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {formatLinieritasDetail(t)}
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap">
                    {formatTanggalId(t.submittedAt)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Edit data tracer study"
                      >
                        <Pencil className="w-3 h-3 text-[#2563EB]" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTracer(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        title="Hapus data tracer study"
                      >
                        <Trash2 className="w-3 h-3" /> Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Tambah / Edit Tracer Study */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full p-6 space-y-4 shadow-xl my-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-[#2563EB]" />
                {editingTracer ? 'Edit Data Tracer Study' : 'Tambah Jawaban Tracer Study'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingTracer(null);
                }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Pilih Alumni</label>
                  <select
                    value={form.alumniId ?? ''}
                    disabled={Boolean(editingTracer)}
                    onChange={(e) => setForm({ ...form, alumniId: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-70"
                  >
                    {alumniList.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.namaLengkap} ({a.tahunLulus} - {a.jurusan})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Periode Tracer
                    {!canEditPeriod && (
                      <span className="ml-1.5 text-[11px] font-normal text-slate-500">(Terkunci)</span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      readOnly={!canEditPeriod}
                      disabled={!canEditPeriod}
                      value={
                        canEditPeriod
                          ? (form.periode ?? '')
                          : ((editingTracer ? editingTracer.periode : schoolSettings.tracerActivePeriod) ?? '')
                      }
                      onChange={(e) => {
                        if (canEditPeriod) setForm({ ...form, periode: e.target.value });
                      }}
                      placeholder="Contoh: Tracer Study 2025"
                      className={`w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 ${
                        canEditPeriod
                          ? 'bg-white dark:bg-slate-950'
                          : 'pr-8 bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 cursor-not-allowed'
                      }`}
                    />
                    {!canEditPeriod && (
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                    )}
                  </div>
                  {!canEditPeriod && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Tersinkronisasi otomatis; hanya dapat diedit oleh Super Admin / Admin Utama / Admin BKK.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Status Setelah Lulus</label>
                <select
                  value={coerceSelectableWorkStatus(form.statusSetelahLulus)}
                  onChange={(e) =>
                    setForm({ ...form, statusSetelahLulus: e.target.value as AlumniWorkStatus })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Bekerja">Bekerja</option>
                  <option value="Melanjutkan pendidikan">Melanjutkan Pendidikan</option>
                  <option value="Berwirausaha">Berwirausaha</option>
                  <option value="Mencari pekerjaan">Mencari Pekerjaan</option>
                </select>
              </div>

              {form.statusSetelahLulus === 'Bekerja' && (
                <div className="space-y-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Pilih Perusahaan Mitra (Opsional)
                    </label>
                    <select
                      value={form.companyId ?? ''}
                      onChange={(e) => {
                        const cid = e.target.value;
                        const comp = companies.find((c) => c.id === cid);
                        setForm({
                          ...form,
                          companyId: cid,
                          namaPerusahaan: comp ? comp.namaPerusahaan : form.namaPerusahaan,
                        });
                      }}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="">-- Ketik manual atau pilih mitra BKK --</option>
                      {companies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.namaPerusahaan} ({c.bidangUsaha})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium mb-1">Nama Perusahaan *</label>
                      <input
                        type="text"
                        required
                        placeholder="Nama Perusahaan"
                        value={form.namaPerusahaan ?? ''}
                        onChange={(e) => setForm({ ...form, namaPerusahaan: e.target.value, companyId: '' })}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Jabatan *</label>
                      <input
                        type="text"
                        required
                        placeholder="Contoh: Teknisi / Programmer"
                        value={form.jabatan ?? ''}
                        onChange={(e) => setForm({ ...form, jabatan: e.target.value })}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Kesesuaian dengan Jurusan</label>
                    <select
                      value={form.kesesuaianJurusan || 'Sesuai'}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          kesesuaianJurusan: e.target.value as NonNullable<
                            TracerStudy['kesesuaianJurusan']
                          >,
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="Sesuai">Sesuai</option>
                      <option value="Tidak Sesuai">Tidak Sesuai</option>
                    </select>
                  </div>
                </div>
              )}

              {form.statusSetelahLulus === 'Melanjutkan pendidikan' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium mb-1">Perguruan Tinggi *</label>
                    <input
                      type="text"
                      required
                      placeholder="Nama Kampus"
                      value={form.namaPerguruanTinggi ?? ''}
                      onChange={(e) => setForm({ ...form, namaPerguruanTinggi: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Program Studi *</label>
                    <input
                      type="text"
                      required
                      placeholder="Program Studi"
                      value={form.programStudi ?? ''}
                      onChange={(e) => setForm({ ...form, programStudi: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>
              )}

              {form.statusSetelahLulus === 'Berwirausaha' && (
                <div>
                  <label className="block text-xs font-medium mb-1">Jenis / Nama Usaha *</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Jasa Servis Komputer & Jaringan"
                    value={form.jenisUsaha ?? ''}
                    onChange={(e) => setForm({ ...form, jenisUsaha: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium mb-1">Saran / Masukan untuk Sekolah</label>
                <textarea
                  rows={2}
                  placeholder="Saran untuk peningkatan kurikulum dan layanan BKK"
                  value={form.saranUntukSekolah ?? ''}
                  onChange={(e) => setForm({ ...form, saranUntukSekolah: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingTracer(null);
                  }}
                  className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173B69] disabled:opacity-50"
                >
                  {isSaving ? 'Menyimpan...' : editingTracer ? 'Perbarui Tracer' : 'Simpan Tracer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pratinjau Cetak & Unduh PDF Manajemen Tracer Study */}
      {printPreviewOpen && (
        <div
          id="print-preview-root"
          className="fixed inset-0 z-50 bg-slate-950/75 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Cetak & PDF Manajemen Tracer Study"
        >
          <div className="w-full max-w-5xl bg-white text-slate-900 rounded-xl shadow-2xl overflow-hidden my-2">
            <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-slate-900 text-white border-b border-slate-700">
              <div>
                <h3 className="font-display font-bold text-sm">
                  Pratinjau Cetak &amp; PDF — Manajemen Tracer Study
                </h3>
                <p className="text-[11px] text-slate-300">
                  {printBlocked
                    ? 'Dialog cetak browser diblokir di mode iframe preview. Silakan klik "Unduh PDF (.pdf)".'
                    : 'Unduh file PDF siap cetak (A4 Landscape) atau cetak langsung ke printer.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Unduh PDF (.pdf)
                </button>
                <button
                  type="button"
                  onClick={handleTriggerNativePrint}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Langsung
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewOpen(false)}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-700 text-slate-100 hover:bg-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                  Tutup
                </button>
              </div>
            </div>

            {printBlocked && (
              <div className="no-print mx-6 mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                Browser preview membatasi dialog cetak (`window.print`). Gunakan tombol{' '}
                <strong>Unduh PDF (.pdf)</strong> di atas untuk mengunduh laporan resmi dalam format PDF.
              </div>
            )}

            <div className="p-6 sm:p-10 space-y-6 bg-white text-slate-900">
              <div className="flex items-center gap-4 pb-4 border-b-2 border-[#0F294A]">
                <SchoolLogoMark
                  logoUrl={schoolSettings.logoUrl}
                  schoolName={schoolSettings.namaSekolah}
                  accentColor={schoolSettings.warnaIdentitas}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-xl font-bold text-[#0F294A] uppercase tracking-tight">
                    {schoolSettings.namaSekolah}
                  </h2>
                  <p className="text-xs text-slate-600">
                    NPSN: {schoolSettings.npsn} · {schoolSettings.alamat}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Email: {schoolSettings.email} · Telp: {schoolSettings.telepon} · Website: {schoolSettings.website}
                  </p>
                </div>
              </div>

              <div className="text-center space-y-1">
                <h4 className="font-display text-base sm:text-lg font-bold text-slate-900 uppercase tracking-wide">
                  Daftar Data Tracer Study Lulusan
                </h4>
                <p className="text-xs text-slate-600">
                  Dicetak pada: {formatTanggalId(new Date().toISOString().slice(0, 10))} · {buildFilterSummary()} · Total:{' '}
                  {filteredTracers.length} data
                </p>
              </div>

              <table className="w-full text-xs border border-slate-300 border-collapse">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="border border-slate-300 px-2.5 py-2 text-center w-10">No</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">Nama Alumni</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">Tahun &amp; Jurusan</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">Periode</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">Status Lulus</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">Perusahaan / Kampus / Usaha</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">Kesesuaian Jurusan</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">Waktu Pengisian</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTracers.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="border border-slate-300 px-3 py-4 text-center text-slate-500">
                        Tidak ada data tracer study yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTracers.map((t, idx) => (
                      <tr key={t.id}>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-center font-mono">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                          {t.alumniNama}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          {t.tahunLulus} · {t.kompetensiKeahlian}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{t.periode}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-medium">
                          {t.statusSetelahLulus}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          {formatInstansiDetail(t)}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          {formatLinieritasDetail(t)}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          {formatTanggalId(t.submittedAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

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
                  <p className="font-semibold text-slate-800">Kepala BKK &amp; Alumni</p>
                  <div className="h-14" />
                  <p className="font-bold text-slate-900 underline">{schoolSettings.kepalaBkk}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Upload Data CSV Tracer Study (Terintegrasi Data Alumni Terpadu) */}
      {uploadModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Upload Data Tracer Study CSV"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="font-display font-bold text-lg flex items-center gap-2">
                  <Upload className="w-5 h-5 text-[#2563EB]" /> Upload Data Tracer Study (CSV)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Impor massal hasil Tracer Study sekaligus menyinkronkan status &amp; data lulusan langsung ke{' '}
                  <strong>Data Alumni Terpadu (Integrasi BKK &amp; Tracer)</strong>.
                </p>
              </div>
              <button
                type="button"
                disabled={isImporting}
                onClick={() => setUploadModalOpen(false)}
                aria-label="Tutup modal upload tracer study"
                className="disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                }}
                onDrop={async (e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0];
                  if (!dropped) return;
                  if (dropped.size > 15 * 1024 * 1024) {
                    const msg = 'Ukuran file CSV maksimal 15 MB.';
                    setUploadError(msg);
                    showToast(msg, 'error');
                    return;
                  }
                  try {
                    const { headers, rows } = await parseCsvFile(dropped);
                    processParsedTracerCsv(headers, rows, dropped.name);
                  } catch (err) {
                    const msg = err instanceof Error ? err.message : 'Gagal membaca file yang dilepas.';
                    setUploadError(msg);
                    showToast(msg, 'error');
                  }
                }}
                className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700"
              >
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    1. Siapkan Berkas CSV (atau tarik &amp; lepas file ke sini)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Kolom wajib: <code className="font-mono">namaLengkap, statusSetelahLulus</code> (mendukung template
                    atau hasil Download CSV Tracer). Kolom lain:{' '}
                    <code className="font-mono">
                      nisn, tahunLulus, jurusan, periode, namaPerusahaan, jabatan, kesesuaianJurusan,
                      namaPerguruanTinggi, programStudi, jenisUsaha, saranUntukSekolah
                    </code>
                    .
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleDownloadTracerCsvTemplate}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <FileDown className="w-3.5 h-3.5 text-[#2563EB]" />
                      Unduh Template CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => tracerCsvInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Pilih File CSV
                    </button>
                    <input
                      key="tracer-csv-file-input"
                      ref={tracerCsvInputRef}
                      type="file"
                      accept=".csv,.txt,text/csv,application/csv,application/vnd.ms-excel"
                      onChange={handleTracerCsvFileSelected}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={() => setPasteCsvOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <FileText className="w-3.5 h-3.5 text-slate-600" />
                      {pasteCsvOpen ? 'Tutup Tempel CSV' : 'Tempel Teks CSV'}
                    </button>
                  </div>
                  {uploadFileName && (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                      Sumber data: <span className="font-mono">{uploadFileName}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-3">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    2. Pengaturan Integrasi ke Data Alumni Terpadu
                  </p>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Periode Tracer Default {canEditPeriod ? '(Jika Kolom Periode Kosong)' : '(Terkunci oleh Super Admin / Admin BKK)'}
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        readOnly={!canEditPeriod}
                        disabled={!canEditPeriod}
                        value={
                          canEditPeriod
                            ? (defaultPeriodeImport ?? '')
                            : (schoolSettings.tracerActivePeriod ?? '')
                        }
                        onChange={(e) => {
                          if (canEditPeriod) setDefaultPeriodeImport(e.target.value);
                        }}
                        placeholder={schoolSettings.tracerActivePeriod || 'Tracer Study 2025'}
                        className={`w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 ${
                          canEditPeriod
                            ? 'bg-white dark:bg-slate-950'
                            : 'pr-8 bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 cursor-not-allowed'
                        }`}
                      />
                      {!canEditPeriod && (
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                      )}
                    </div>
                  </div>
                  <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(autoCreateMissingAlumni)}
                      onChange={(e) => setAutoCreateMissingAlumni(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Buat data &amp; akun alumni baru secara otomatis di{' '}
                      <strong>Data Alumni Terpadu</strong> apabila belum terdaftar.
                    </span>
                  </label>
                  {autoCreateMissingAlumni && (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Kata Sandi Default Akun Alumni Baru (Min. 8 karakter)
                      </label>
                      <input
                        type="text"
                        minLength={8}
                        value={defaultImportPassword ?? ''}
                        onChange={(e) => setDefaultImportPassword(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  )}
                </div>
              </div>

              {pasteCsvOpen && (
                <div className="space-y-2 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tempel isi CSV atau salinan tabel Excel / Google Sheets (baris pertama harus header):
                  </label>
                  <textarea
                    rows={5}
                    value={pasteCsvText ?? ''}
                    onChange={(e) => setPasteCsvText(e.target.value)}
                    placeholder={
                      'namaLengkap,nisn,tahunLulus,jurusan,statusSetelahLulus,namaPerusahaan,jabatan,kesesuaianJurusan\nAndi Wijaya,0065432999,2025,Rekayasa Perangkat Lunak,Bekerja,PT Astra Otoparts,Teknisi Produksi,Sesuai'
                    }
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => processTracerCsvRawText(pasteCsvText, 'Teks CSV (Tempel Manual)')}
                      className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
                    >
                      Proses Teks CSV
                    </button>
                  </div>
                </div>
              )}

              {uploadError && (
                <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                  {uploadError}
                </div>
              )}

              {uploadPreview.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      Pratinjau Integrasi Tracer Study &amp; Data Alumni Terpadu ({uploadPreview.length} baris)
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        Update Alumni: {uploadPreview.filter((p) => !getTracerPreviewError(p) && p.matchedAlumniId).length}
                      </span>
                      <span className="text-[#2563EB] font-semibold">
                        Alumni Baru: {uploadPreview.filter((p) => !getTracerPreviewError(p) && !p.matchedAlumniId).length}
                      </span>
                      <span className="text-red-600 font-semibold">
                        Dilewati: {uploadPreview.filter((p) => Boolean(getTracerPreviewError(p))).length}
                      </span>
                    </div>
                  </div>
                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto max-h-72">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase text-slate-500 sticky top-0">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Alumni &amp; Angkatan</th>
                          <th className="px-3 py-2">Status &amp; Instansi / Usaha</th>
                          <th className="px-3 py-2">Kesesuaian</th>
                          <th className="px-3 py-2">Integrasi Data Alumni</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {uploadPreview.map((item) => {
                          const rowErr = getTracerPreviewError(item);
                          const instansi =
                            item.row.namaPerusahaan ||
                            item.row.namaPerguruanTinggi ||
                            item.row.jenisUsaha ||
                            '-';
                          const roleSub = item.row.jabatan || item.row.programStudi;
                          return (
                            <tr
                              key={item.rowNumber}
                              className={rowErr ? 'bg-red-50/50 dark:bg-red-950/20' : ''}
                            >
                              <td className="px-3 py-2 font-mono">{item.rowNumber}</td>
                              <td className="px-3 py-2">
                                <p className="font-semibold">{item.row.namaLengkap || '-'}</p>
                                <p className="text-[11px] text-slate-500">
                                  {item.row.tahunLulus || '-'} · {item.row.jurusan || 'Sesuai data / default'}
                                  {item.row.nisn ? ` · NISN ${item.row.nisn}` : ''}
                                </p>
                              </td>
                              <td className="px-3 py-2">
                                <p className="font-semibold text-[#2563EB]">{item.row.statusSetelahLulus}</p>
                                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                  {instansi}
                                  {roleSub ? ` (${roleSub})` : ''}
                                </p>
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap">
                                {item.row.kesesuaianJurusan || (item.row.statusSetelahLulus === 'Bekerja' ? 'Sesuai' : '-')}
                              </td>
                              <td className="px-3 py-2">
                                {rowErr ? (
                                  <span className="text-red-600 font-semibold">{rowErr}</span>
                                ) : item.matchedAlumniId ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]">
                                    Update Alumni + Tracer ({item.matchedAlumniName})
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-[#2563EB] font-semibold text-[11px]">
                                    Alumni Baru + Tracer
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {importProgress && (
                <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0F294A] dark:text-blue-200">
                      Mengirim Batch {importProgress.currentBatch} dari {importProgress.totalBatches} (maks. 500 baris/batch)...
                    </span>
                    <span className="font-mono font-bold text-[#2563EB] dark:text-blue-300">
                      {importProgress.processed} / {importProgress.total} baris (
                      {importProgress.total > 0
                        ? Math.round((importProgress.processed / importProgress.total) * 100)
                        : 0}
                      %)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#2563EB] transition-all duration-300"
                      style={{
                        width: `${
                          importProgress.total > 0
                            ? Math.round((importProgress.processed / importProgress.total) * 100)
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Baru: <strong>{importProgress.inserted}</strong> · Diperbarui:{' '}
                    <strong>{importProgress.updated}</strong> · Dilewati:{' '}
                    <strong>{importProgress.skipped}</strong>
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900">
              <button
                type="button"
                disabled={isImporting}
                onClick={() => setUploadModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  isImporting ||
                  uploadPreview.filter((p) => !getTracerPreviewError(p)).length === 0
                }
                onClick={handleConfirmTracerBulkImport}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {isImporting && importProgress
                  ? `Mengimpor Batch ${importProgress.currentBatch}/${importProgress.totalBatches}...`
                  : isImporting
                  ? 'Mengimpor & Menyinkronkan...'
                  : `Impor & Integrasikan ${uploadPreview.filter((p) => !getTracerPreviewError(p)).length} Data`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

