import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Check,
  Download,
  Edit3,
  Eye,
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { RichTextEditor } from '../../components/common/RichTextEditor';
import { SafeMedia } from '../../components/common/SafeImage';
import { usePortal } from '../../context/PortalContext';
import { Announcement, Article, ArticleStatus, ArticleType, Category, Gallery } from '../../types/portal';
import {
  estimateDataUrlBytes,
  extractYouTubeVideoId,
  formatFileSize,
  formatTanggalId,
  generateSlug,
  hasAnnouncementManageAccess,
  isVideoMediaUrl,
  isYouTubeUrl,
  MAX_IMAGE_FILE_BYTES,
  readFileAsDataUrl,
  resizeImageToDataUrl,
  sanitizeUrl,
  stripHtml,
} from '../../utils/security';
import { subscribeSwrUpdates } from '../../utils/swrCache';

const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_FILE_BYTES;
const MAX_VIDEO_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_PDF_SIZE_BYTES = 6 * 1024 * 1024;
const MAX_ARTICLE_PHOTOS = 10;

export function BulletinOverviewPage() {
  const { adapter } = usePortal();
  const [articles, setArticles] = useState<Article[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [galleries, setGalleries] = useState<Gallery[]>([]);

  useEffect(() => {
    let active = true;
    const loadOverview = () => {
      adapter.getDashboardSnapshot().then((snapRes) => {
        if (!active || !snapRes.success || !snapRes.data) return;
        const aList = (snapRes.data.articles || []).slice().sort((a, b) =>
          String(b.tanggalPublikasi || b.createdAt || '').localeCompare(String(a.tanggalPublikasi || a.createdAt || ''))
        );
        const annList = (snapRes.data.announcements || []).slice().sort((a, b) =>
          String(b.createdAt || b.tanggalMulai || '').localeCompare(String(a.createdAt || a.tanggalMulai || ''))
        );
        setArticles(aList);
        setAnnouncements(annList);
        setGalleries(snapRes.data.galleries || []);
      });
    };
    loadOverview();
    const unsub = subscribeSwrUpdates((key) => {
      if (
        key.startsWith('snapshot:') ||
        key.startsWith('articles:') ||
        key.startsWith('announcements:') ||
        key.startsWith('galleries:')
      ) {
        loadOverview();
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [adapter]);

  const totalViews = articles.reduce((sum, a) => sum + a.views, 0);
  const statuses: ArticleStatus[] = ['Draft', 'Menunggu persetujuan', 'Revisi', 'Terjadwal', 'Published', 'Archived'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Dashboard Buletin Sekolah</h1>
          <p className="text-xs text-slate-500">Alur publikasi editorial: Penulis → Editor → Persetujuan → Publikasi.</p>
        </div>
        <Link
          to="/dashboard/berita"
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
        >
          Kelola &amp; Tulis Berita
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500">Total Naskah</p>
          <p className="font-mono text-2xl font-bold mt-1 tabular-nums">{articles.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500">Total Pembaca</p>
          <p className="font-mono text-2xl font-bold mt-1 tabular-nums text-[#2563EB]">
            {totalViews.toLocaleString('id-ID')}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500">Pengumuman</p>
          <p className="font-mono text-2xl font-bold mt-1 tabular-nums">{announcements.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500">Galeri &amp; Majalah PDF</p>
          <p className="font-mono text-2xl font-bold mt-1 tabular-nums">{galleries.length}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="font-display font-semibold text-base">Status Pipeline Redaksi</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {statuses.map((st) => {
            const count = articles.filter((a) => a.status === st).length;
            return (
              <div key={st} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500 truncate">{st}</p>
                <p className="font-mono text-xl font-bold mt-1 tabular-nums">{count}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ArticlesManagerPage() {
  const { adapter, session, showToast, askConfirm } = usePortal();
  const [articles, setArticles] = useState<Article[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ArticleStatus>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<'photo' | 'video'>('photo');
  const [mediaFileName, setMediaFileName] = useState('');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [savingArticle, setSavingArticle] = useState(false);
  const [togglingFeaturedId, setTogglingFeaturedId] = useState<string | null>(null);
  const articlePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const articleExtraPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const articleVideoInputRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState({
    judul: '',
    slug: '',
    subjudul: '',
    tipe: 'Berita' as ArticleType,
    categoryId: 'CAT-01',
    gambarUtama: '',
    gambarTambahan: [] as string[],
    isiBerita: '<p>Tulis isi berita sekolah di sini...</p>',
    penulisNama: session?.user.nama || '',
    tanggalPublikasi: new Date().toISOString().slice(0, 10),
    metaTitle: '',
    metaDescription: '',
    status: 'Draft' as ArticleStatus,
    catatanEditor: '',
    featured: false,
  });

  const loadData = async () => {
    const snapRes = await adapter.getDashboardSnapshot();
    if (snapRes.success && snapRes.data) {
      const sortedArticles = (snapRes.data.articles || []).slice().sort((a, b) =>
        String(b.tanggalPublikasi || b.createdAt || '').localeCompare(String(a.tanggalPublikasi || a.createdAt || ''))
      );
      setArticles(sortedArticles);
      setCategories(snapRes.data.categories || []);
    }
  };

  useEffect(() => {
    loadData();
    const unsub = subscribeSwrUpdates((key) => {
      if (key.startsWith('snapshot:') || key.startsWith('articles:') || key === 'categories') {
        loadData();
      }
    });
    return unsub;
  }, [adapter]);

  const canApprove =
    session?.user.role === 'SUPER_ADMIN' ||
    session?.user.role === 'ADMIN_UTAMA' ||
    session?.user.role === 'ADMIN_BULETIN' ||
    session?.user.role === 'EDITOR';

  const openCreate = () => {
    setEditingId(null);
    setMediaKind('photo');
    setMediaFileName('');
    setVideoUrlInput('');
    setForm({
      judul: '',
      slug: '',
      subjudul: '',
      tipe: 'Berita',
      categoryId: categories[0]?.id || 'CAT-01',
      gambarUtama: '',
      gambarTambahan: [],
      isiBerita: '',
      penulisNama: session?.user.nama || '',
      tanggalPublikasi: new Date().toISOString().slice(0, 10),
      metaTitle: '',
      metaDescription: '',
      status: canApprove ? 'Published' : 'Menunggu persetujuan',
      catatanEditor: '',
      featured: false,
    });
    setModalOpen(true);
  };

  const openEdit = (art: Article) => {
    const isVideo = isVideoMediaUrl(art.gambarUtama);
    setEditingId(art.id);
    setMediaKind(isVideo ? 'video' : 'photo');
    setMediaFileName('');
    setVideoUrlInput(isVideo && art.gambarUtama && !art.gambarUtama.startsWith('data:') ? art.gambarUtama : '');
    setForm({
      judul: art.judul || '',
      slug: art.slug || '',
      subjudul: art.subjudul || '',
      tipe: art.tipe || 'Berita',
      categoryId: art.categoryId || categories[0]?.id || 'CAT-01',
      gambarUtama: art.gambarUtama || '',
      gambarTambahan: Array.isArray(art.gambarTambahan) ? art.gambarTambahan.filter(Boolean) : [],
      isiBerita: art.isiBerita || '',
      penulisNama: art.penulisNama || '',
      tanggalPublikasi: art.tanggalPublikasi || new Date().toISOString().slice(0, 10),
      metaTitle: art.metaTitle || '',
      metaDescription: art.metaDescription || '',
      status: art.status || 'Draft',
      catatanEditor: art.catatanEditor || '',
      featured: Boolean(art.featured),
    });
    setModalOpen(true);
  };

  const handleArticlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    extraOnly = false
  ) => {
    const inputEl = e.currentTarget;
    const files = Array.from(inputEl.files || []);
    if (files.length === 0) return;

    const currentPrimaryIsPhoto = Boolean(form.gambarUtama && !isVideoMediaUrl(form.gambarUtama));
    const currentCount = (currentPrimaryIsPhoto && !extraOnly ? 1 : 0) + form.gambarTambahan.length;
    const maxAllowed = extraOnly ? MAX_ARTICLE_PHOTOS - 1 : MAX_ARTICLE_PHOTOS;
    const remainingSlots = Math.max(0, maxAllowed - currentCount);

    if (remainingSlots <= 0) {
      showToast(`Maksimal ${MAX_ARTICLE_PHOTOS} foto per berita.`, 'error');
      inputEl.value = '';
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    const skippedLimit = files.length - toProcess.length;

    setUploadingPhotos(true);
    try {
      const processedUrls: string[] = [];
      let rejectedCount = 0;
      let compressedCount = 0;
      for (const file of toProcess) {
        if (!file.type.startsWith('image/')) {
          rejectedCount += 1;
          continue;
        }
        try {
          const shouldAutoCompress = file.size > MAX_IMAGE_SIZE_BYTES;
          const dataUrl = await resizeImageToDataUrl(file, 1280, true, 1, true);
          if (dataUrl) {
            processedUrls.push(dataUrl);
            if (shouldAutoCompress) compressedCount += 1;
          }
        } catch {
          rejectedCount += 1;
        }
      }

      if (processedUrls.length === 0) {
        showToast('Tidak ada foto valid yang dapat diunggah. Pastikan format JPG/PNG/WEBP/GIF.', 'error');
        return;
      }

      setForm((prev) => {
        if (extraOnly) {
          return {
            ...prev,
            gambarTambahan: [...prev.gambarTambahan, ...processedUrls].slice(0, MAX_ARTICLE_PHOTOS - 1),
          };
        }
        const hasPhotoPrimary = Boolean(prev.gambarUtama && !isVideoMediaUrl(prev.gambarUtama));
        if (!hasPhotoPrimary) {
          const [first, ...rest] = processedUrls;
          return {
            ...prev,
            gambarUtama: first,
            gambarTambahan: [...prev.gambarTambahan, ...rest].slice(0, MAX_ARTICLE_PHOTOS - 1),
          };
        }
        return {
          ...prev,
          gambarTambahan: [...prev.gambarTambahan, ...processedUrls].slice(0, MAX_ARTICLE_PHOTOS - 1),
        };
      });
      if (!extraOnly) {
        setMediaFileName(
          processedUrls.length === 1
            ? toProcess[0]?.name || '1 foto'
            : `${processedUrls.length} foto ditambahkan`
        );
        setVideoUrlInput('');
      }
      if (rejectedCount > 0 || skippedLimit > 0 || compressedCount > 0) {
        const notes: string[] = [];
        if (compressedCount > 0) {
          notes.push(`${compressedCount} foto melebihi 1 MB & otomatis dikompres.`);
        }
        if (rejectedCount > 0) {
          notes.push(`${rejectedCount} file dilewati (format tidak didukung / gagal kompres).`);
        }
        if (skippedLimit > 0) {
          notes.push(`${skippedLimit} foto melebihi batas maksimal.`);
        }
        showToast(
          `${processedUrls.length} foto berhasil ditambahkan. ${notes.join(' ')}`,
          rejectedCount > 0 || skippedLimit > 0 ? 'info' : 'success'
        );
      } else {
        showToast(`${processedUrls.length} foto berhasil ditambahkan.`, 'success');
      }
    } finally {
      setUploadingPhotos(false);
      inputEl.value = '';
    }
  };

  const handleSetPrimaryPhoto = (extraIndex: number) => {
    setForm((prev) => {
      const chosen = prev.gambarTambahan[extraIndex];
      if (!chosen) return prev;
      const nextExtras = prev.gambarTambahan.filter((_, idx) => idx !== extraIndex);
      if (prev.gambarUtama && !isVideoMediaUrl(prev.gambarUtama)) {
        nextExtras.splice(extraIndex, 0, prev.gambarUtama);
      }
      return {
        ...prev,
        gambarUtama: chosen,
        gambarTambahan: nextExtras,
      };
    });
    showToast('Foto utama berita diperbarui.', 'info');
  };

  const handleRemovePrimaryPhoto = () => {
    setForm((prev) => {
      if (prev.gambarTambahan.length > 0 && !isVideoMediaUrl(prev.gambarUtama)) {
        const [promoted, ...rest] = prev.gambarTambahan;
        return { ...prev, gambarUtama: promoted, gambarTambahan: rest };
      }
      return { ...prev, gambarUtama: '' };
    });
    setMediaFileName('');
  };

  const handleRemoveExtraPhoto = (extraIndex: number) => {
    setForm((prev) => ({
      ...prev,
      gambarTambahan: prev.gambarTambahan.filter((_, idx) => idx !== extraIndex),
    }));
  };

  const handleArticleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      showToast('Format berkas tidak didukung. Pilih video (MP4/WEBM/OGG).', 'error');
      inputEl.value = '';
      return;
    }
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      showToast('Ukuran file video maksimal 10 MB. Gunakan link URL YouTube agar kapasitas lebih ringan.', 'error');
      inputEl.value = '';
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setForm((prev) => ({ ...prev, gambarUtama: dataUrl }));
      setMediaFileName(file.name);
      setVideoUrlInput('');
    } catch {
      showToast('Gagal membaca berkas video.', 'error');
    } finally {
      inputEl.value = '';
    }
  };

  const handleVideoUrlChange = (raw: string) => {
    setVideoUrlInput(raw);
    setMediaFileName('');
    const trimmed = raw.trim();
    if (!trimmed) {
      setForm((prev) => ({ ...prev, gambarUtama: '' }));
      return;
    }
    if (isYouTubeUrl(trimmed) || isVideoMediaUrl(trimmed)) {
      setForm((prev) => ({ ...prev, gambarUtama: sanitizeUrl(trimmed) }));
    } else {
      setForm((prev) => ({ ...prev, gambarUtama: '' }));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mediaKind === 'video' && videoUrlInput.trim() && !isVideoMediaUrl(videoUrlInput.trim())) {
      showToast(
        'Link URL video tidak valid. Gunakan link YouTube (youtube.com / youtu.be) atau tautan video langsung (.mp4/.webm).',
        'error'
      );
      return;
    }
    if (!stripHtml(form.isiBerita || '')) {
      showToast('Isi berita tidak boleh kosong.', 'error');
      return;
    }
    const payload = {
      ...form,
      slug: form.slug || generateSlug(form.judul),
      metaTitle: form.metaTitle || form.judul,
      metaDescription: form.metaDescription || form.subjudul,
      featured: canApprove ? Boolean(form.featured) : false,
      tagIds: [],
      penulisId: session?.user.id || 'USR-001',
    };
    setSavingArticle(true);
    try {
      const res = editingId
        ? await adapter.updateArticle(editingId, payload)
        : await adapter.createArticle(payload);

      if (res.success) {
        showToast(res.message || 'Berita berhasil disimpan.', 'success');
        setModalOpen(false);
        await loadData();
      } else {
        showToast(res.error || 'Gagal menyimpan berita.', 'error');
      }
    } finally {
      setSavingArticle(false);
    }
  };

  const handleToggleFeatured = async (art: Article) => {
    if (!canApprove || togglingFeaturedId) return;
    const nextFeatured = !Boolean(art.featured);
    setTogglingFeaturedId(art.id);
    try {
      const res = await adapter.updateArticle(art.id, { featured: nextFeatured });
      if (res.success) {
        if (nextFeatured) {
          showToast(
            art.status === 'Published'
              ? `"${art.judul}" dipin sebagai ★ Berita Utama.`
              : `"${art.judul}" ditandai ★ Featured (tampil sebagai Berita Utama setelah Published).`,
            'success'
          );
        } else {
          showToast(`Pin ★ Berita Utama pada "${art.judul}" dilepas.`, 'info');
        }
        await loadData();
      } else {
        showToast(res.error || 'Gagal memperbarui status Berita Utama.', 'error');
      }
    } finally {
      setTogglingFeaturedId(null);
    }
  };

  const handleApprove = async (art: Article, nextStatus: ArticleStatus) => {
    const res = await adapter.publishArticle(art.id, nextStatus);
    if (res.success) {
      showToast(`Status berita diubah menjadi ${nextStatus}.`, 'success');
      await loadData();
    } else {
      showToast(res.error || 'Aksi ditolak.', 'error');
    }
  };

  const handleDelete = (art: Article) => {
    askConfirm({
      title: 'Hapus Berita',
      message: `Yakin ingin menghapus "${art.judul}"? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: 'Hapus',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.deleteArticle(art.id);
        if (res.success) {
          showToast('Berita dihapus.', 'success');
          await loadData();
        } else {
          showToast(res.error || 'Gagal menghapus.', 'error');
        }
      },
    });
  };

  const activeFeaturedArticle = articles.find((a) => a.featured && a.status === 'Published');

  const filtered = articles
    .filter((a) => {
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return a.judul.toLowerCase().includes(q) || a.penulisNama.toLowerCase().includes(q);
      }
      return true;
    })
    .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Manajemen Berita &amp; Artikel</h1>
          <p className="text-xs text-slate-500">Hanya artikel berstatus Published yang tayang di website publik.</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
        >
          <Plus className="w-4 h-4" /> Tulis Berita Baru
        </button>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-col md:flex-row gap-3 justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search ?? ''}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul atau penulis..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'Draft', 'Menunggu persetujuan', 'Revisi', 'Terjadwal', 'Published', 'Archived'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                  statusFilter === st
                    ? 'bg-[#0F294A] text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {st === 'ALL' ? 'Semua' : st}
              </button>
            )
          )}
        </div>
      </div>

      {canApprove && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
            <Star className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0" />
            {activeFeaturedArticle ? (
              <span>
                <strong>Berita Utama (★ Featured) aktif:</strong>{' '}
                <span className="font-semibold text-[#0F294A] dark:text-white">{activeFeaturedArticle.judul}</span>
              </span>
            ) : (
              <span>
                Belum ada berita berstatus <strong>Published</strong> yang dipin. Klik ikon{' '}
                <strong>★</strong> pada baris berita untuk menjadikannya Berita Utama di halaman depan.
              </span>
            )}
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Judul &amp; Tipe</th>
              <th className="px-4 py-3">Penulis</th>
              <th className="px-4 py-3">Tanggal</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Pembaca</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((art) => (
              <tr
                key={art.id}
                className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                  art.featured ? 'bg-amber-50/40 dark:bg-amber-950/10' : ''
                }`}
              >
                <td className="px-4 py-3 max-w-xs">
                  <div className="flex items-center gap-1.5">
                    {art.featured && (
                      <Star
                        aria-label="Berita Utama"
                        className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0"
                      />
                    )}
                    <p className="font-semibold text-slate-900 dark:text-white line-clamp-1">{art.judul}</p>
                  </div>
                  <p className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                    <span>{art.tipe}</span>
                    {Array.isArray(art.gambarTambahan) && art.gambarTambahan.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400">
                        · <ImageIcon className="w-3 h-3" />{' '}
                        {(art.gambarUtama && !isVideoMediaUrl(art.gambarUtama) ? 1 : 0) + art.gambarTambahan.length} foto
                      </span>
                    )}
                    {art.featured && (
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        · ★ Featured
                      </span>
                    )}
                  </p>
                </td>
                <td className="px-4 py-3 text-xs">{art.penulisNama}</td>
                <td className="px-4 py-3 text-xs tabular-nums">{formatTanggalId(art.tanggalPublikasi)}</td>
                <td className="px-4 py-3 text-xs font-semibold">
                  <span
                    className={
                      art.status === 'Published'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : art.status === 'Menunggu persetujuan'
                        ? 'text-amber-600'
                        : 'text-slate-600 dark:text-slate-300'
                    }
                  >
                    {art.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{art.views}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1.5">
                    {canApprove && (
                      <button
                        type="button"
                        disabled={togglingFeaturedId === art.id}
                        onClick={() => handleToggleFeatured(art)}
                        title={
                          art.featured
                            ? 'Lepas Pin Berita Utama (★ Featured)'
                            : 'Pin sebagai Berita Utama (★ Featured)'
                        }
                        aria-label={
                          art.featured
                            ? `Lepas Pin Berita Utama ${art.judul}`
                            : `Pin ${art.judul} sebagai Berita Utama`
                        }
                        className={`p-1.5 rounded transition-colors ${
                          art.featured
                            ? 'bg-amber-100 text-amber-600 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-400'
                            : 'text-slate-400 hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-slate-800'
                        } disabled:opacity-50`}
                      >
                        <Star className={`w-4 h-4 ${art.featured ? 'fill-current' : ''}`} />
                      </button>
                    )}
                    {art.status === 'Published' && (
                      <Link
                        to={`/berita/${art.slug}`}
                        title="Lihat di publik"
                        className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                      >
                        <Eye className="w-4 h-4" />
                      </Link>
                    )}
                    {canApprove && art.status !== 'Published' && (
                      <button
                        type="button"
                        onClick={() => handleApprove(art, 'Published')}
                        title="Setujui & Publikasikan"
                        className="p-1.5 rounded hover:bg-emerald-50 text-emerald-700"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(art)}
                      title="Edit"
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-blue-600"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {canApprove && (
                      <button
                        type="button"
                        onClick={() => handleDelete(art)}
                        title="Hapus"
                        className="p-1.5 rounded hover:bg-red-50 text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Article Editor Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-lg">
                {editingId ? 'Edit Berita / Artikel' : 'Buat Berita / Artikel Baru'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Judul Berita *</label>
                  <input
                    type="text"
                    required
                    value={form.judul ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, judul: e.target.value, slug: generateSlug(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Slug Otomatis</label>
                  <input
                    type="text"
                    value={form.slug ?? ''}
                    onChange={(e) => setForm({ ...form, slug: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tanggal Publikasi</label>
                  <input
                    type="date"
                    value={form.tanggalPublikasi ?? ''}
                    onChange={(e) => setForm({ ...form, tanggalPublikasi: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Subjudul / Ringkasan</label>
                  <input
                    type="text"
                    value={form.subjudul ?? ''}
                    onChange={(e) => setForm({ ...form, subjudul: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tipe Konten</label>
                  <select
                    value={form.tipe || 'Berita'}
                    onChange={(e) => setForm({ ...form, tipe: e.target.value as ArticleType })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Berita">Berita</option>
                    <option value="Artikel">Artikel</option>
                    <option value="Kegiatan">Kegiatan</option>
                    <option value="Prestasi Siswa">Prestasi Siswa</option>
                    <option value="Prestasi Guru">Prestasi Guru</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Kategori</label>
                  <select
                    value={form.categoryId || 'CAT-01'}
                    onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.nama}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-medium">Media Utama Berita</label>
                    <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMediaKind('photo');
                          setVideoUrlInput('');
                          setForm((prev) => {
                            if (isVideoMediaUrl(prev.gambarUtama) || !prev.gambarUtama) {
                              if (prev.gambarTambahan.length > 0) {
                                const [first, ...rest] = prev.gambarTambahan;
                                return { ...prev, gambarUtama: first, gambarTambahan: rest };
                              }
                              return { ...prev, gambarUtama: '' };
                            }
                            return prev;
                          });
                          setMediaFileName('');
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                          mediaKind === 'photo'
                            ? 'bg-[#0F294A] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                        }`}
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        Upload Foto
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMediaKind('video');
                          if (form.gambarUtama && !isVideoMediaUrl(form.gambarUtama)) {
                            setForm((prev) => ({ ...prev, gambarUtama: '' }));
                            setMediaFileName('');
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                          mediaKind === 'video'
                            ? 'bg-[#0F294A] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                        }`}
                      >
                        <Film className="w-3.5 h-3.5" />
                        Upload Video
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-3">
                    {mediaKind === 'photo' ? (
                      <div key="article-media-photo-panel" className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={uploadingPhotos}
                              onClick={() => articlePhotoInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67] disabled:opacity-60"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              {uploadingPhotos
                                ? 'Memproses foto...'
                                : form.gambarUtama && !isVideoMediaUrl(form.gambarUtama)
                                ? 'Tambah Foto Lainnya'
                                : 'Pilih & Upload Foto (Bisa Banyak)'}
                            </button>
                            <input
                              key="article-photo-file-input"
                              ref={articlePhotoInputRef}
                              type="file"
                              multiple
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              onChange={(e) => handleArticlePhotoUpload(e, false)}
                              className="sr-only"
                            />
                            {(form.gambarUtama || form.gambarTambahan.length > 0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setForm((prev) => ({ ...prev, gambarUtama: '', gambarTambahan: [] }));
                                  setMediaFileName('');
                                }}
                                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Hapus Semua Foto
                              </button>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500">
                            {(form.gambarUtama && !isVideoMediaUrl(form.gambarUtama) ? 1 : 0) + form.gambarTambahan.length}/{MAX_ARTICLE_PHOTOS} foto · JPG/PNG/WEBP/GIF (maks. 1 MB/foto · kompres otomatis)
                          </span>
                        </div>

                        {form.gambarUtama && !isVideoMediaUrl(form.gambarUtama) ? (
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                            <div className="relative group rounded-lg overflow-hidden border-2 border-[#0F294A] bg-white dark:bg-slate-900">
                              <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                                <SafeMedia
                                  src={form.gambarUtama}
                                  alt={form.judul || 'Foto Utama Berita'}
                                  fallbackTitle="Foto Utama"
                                  autoPlay={false}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="px-2 py-1.5 flex items-center justify-between gap-1 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                                <span className="text-[10px] font-semibold text-[#0F294A] dark:text-blue-300 inline-flex items-center gap-1">
                                  <Star className="w-3 h-3 fill-current" /> Utama
                                </span>
                                <button
                                  type="button"
                                  onClick={handleRemovePrimaryPhoto}
                                  aria-label="Hapus foto utama"
                                  className="text-[10px] font-semibold text-red-600 hover:underline"
                                >
                                  Hapus
                                </button>
                              </div>
                            </div>

                            {form.gambarTambahan.map((extraUrl, idx) => (
                              <div
                                key={`extra-photo-${idx}`}
                                className="relative group rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                              >
                                <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                                  <SafeMedia
                                    src={extraUrl}
                                    alt={`Foto tambahan ${idx + 1}`}
                                    fallbackTitle={`Foto ${idx + 2}`}
                                    autoPlay={false}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div className="px-2 py-1.5 flex items-center justify-between gap-1 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                                  <button
                                    type="button"
                                    onClick={() => handleSetPrimaryPhoto(idx)}
                                    className="text-[10px] font-semibold text-[#2563EB] hover:underline"
                                  >
                                    Jadikan Utama
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveExtraPhoto(idx)}
                                    aria-label={`Hapus foto tambahan ${idx + 1}`}
                                    className="text-[10px] font-semibold text-red-600 hover:underline"
                                  >
                                    Hapus
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400">
                            Belum ada foto yang diunggah. Anda bisa memilih satu atau beberapa foto sekaligus dari perangkat.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div key="article-media-video-panel" className="space-y-3">
                        <div className="space-y-1.5">
                          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                            <Link2 className="w-3.5 h-3.5 text-red-600" />
                            Link URL YouTube (Disarankan · Hemat Kapasitas)
                          </label>
                          <input
                            key="article-video-url-input"
                            type="url"
                            value={videoUrlInput ?? ''}
                            onChange={(e) => handleVideoUrlChange(e.target.value)}
                            placeholder="https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                          <p className="text-[11px] text-slate-500">
                            Cukup tempel tautan YouTube agar ukuran data tetap ringan dan otomatis dapat diputar di tampilan publik.
                          </p>
                          {(videoUrlInput ?? '').trim() && !isVideoMediaUrl((videoUrlInput ?? '').trim()) && (
                            <p className="text-[11px] font-medium text-amber-600">
                              Masukkan tautan YouTube yang valid (youtube.com/watch?v=..., youtu.be/..., youtube.com/shorts/...).
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-slate-400">
                          <span className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                          <span>ATAU UPLOAD FILE VIDEO LANGSUNG</span>
                          <span className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => articleVideoInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              Upload File Video
                            </button>
                            <input
                              key="article-video-file-input"
                              ref={articleVideoInputRef}
                              type="file"
                              accept="video/mp4,video/webm,video/ogg"
                              onChange={handleArticleVideoUpload}
                              className="sr-only"
                            />
                            {form.gambarUtama && (
                              <button
                                type="button"
                                onClick={() => {
                                  setForm({ ...form, gambarUtama: '' });
                                  setMediaFileName('');
                                  setVideoUrlInput('');
                                }}
                                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Hapus Video
                              </button>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500">
                            Format MP4/WEBM/OGG (maks. 10 MB)
                          </span>
                        </div>

                        {form.gambarUtama ? (
                          <div className="space-y-1.5">
                            <div className="aspect-[16/9] max-h-56 w-full rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900">
                              <SafeMedia
                                src={form.gambarUtama}
                                alt={form.judul || 'Pratinjau Media Berita'}
                                fallbackTitle={form.judul || 'Pratinjau Media Berita'}
                                controls={isVideoMediaUrl(form.gambarUtama)}
                                autoPlay={false}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                              {mediaFileName
                                ? `File terunggah: ${mediaFileName}`
                                : extractYouTubeVideoId(form.gambarUtama)
                                ? `Video YouTube terpasang (ID: ${extractYouTubeVideoId(form.gambarUtama)}).`
                                : 'Media video terpasang.'}
                            </p>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400">
                            Belum ada video terpasang. Tempel link URL YouTube atau unggah file video dari perangkat Anda.
                          </p>
                        )}

                        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Foto Dokumentasi Tambahan (Opsional · {form.gambarTambahan.length}/{MAX_ARTICLE_PHOTOS - 1})
                            </span>
                            <button
                              type="button"
                              disabled={uploadingPhotos}
                              onClick={() => articleExtraPhotoInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              {uploadingPhotos ? 'Memproses...' : 'Tambah Foto'}
                            </button>
                            <input
                              key="article-extra-photo-input"
                              ref={articleExtraPhotoInputRef}
                              type="file"
                              multiple
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              onChange={(e) => handleArticlePhotoUpload(e, true)}
                              className="sr-only"
                            />
                          </div>
                          {form.gambarTambahan.length > 0 && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                              {form.gambarTambahan.map((extraUrl, idx) => (
                                <div
                                  key={`video-extra-photo-${idx}`}
                                  className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                                >
                                  <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                                    <SafeMedia
                                      src={extraUrl}
                                      alt={`Foto dokumentasi ${idx + 1}`}
                                      fallbackTitle={`Foto ${idx + 1}`}
                                      autoPlay={false}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                  <div className="px-2 py-1 flex justify-end">
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveExtraPhoto(idx)}
                                      className="text-[10px] font-semibold text-red-600 hover:underline"
                                    >
                                      Hapus
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Status Alur Publikasi</label>
                  <select
                    value={form.status || 'Draft'}
                    onChange={(e) => setForm({ ...form, status: e.target.value as ArticleStatus })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Menunggu persetujuan">Menunggu persetujuan</option>
                    {canApprove && <option value="Revisi">Revisi</option>}
                    {canApprove && <option value="Terjadwal">Terjadwal</option>}
                    {canApprove && <option value="Published">Published</option>}
                    {canApprove && <option value="Archived">Archived</option>}
                  </select>
                </div>
                {canApprove && (
                  <div className="sm:col-span-2">
                    <label className="flex items-start gap-3 p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(form.featured)}
                        onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                        className="mt-0.5 h-4 w-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                      />
                      <div className="space-y-0.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                          Pin sebagai Berita Utama (★ Featured)
                        </span>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          Berita yang dipin dan berstatus <strong>Published</strong> otomatis tampil sebagai Berita Utama di Beranda dan diprioritaskan di halaman Buletin.
                        </p>
                      </div>
                    </label>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Isi Berita *</label>
                <RichTextEditor
                  key={editingId || 'new-article-editor'}
                  value={form.isiBerita ?? ''}
                  onChange={(html) => setForm({ ...form, isiBerita: html })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Meta Title (SEO)</label>
                  <input
                    type="text"
                    value={form.metaTitle ?? ''}
                    onChange={(e) => setForm({ ...form, metaTitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Meta Description (SEO)</label>
                  <input
                    type="text"
                    value={form.metaDescription ?? ''}
                    onChange={(e) => setForm({ ...form, metaDescription: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingArticle || uploadingPhotos}
                  className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67] disabled:opacity-60"
                >
                  {savingArticle ? 'Menyimpan...' : 'Simpan Berita'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function CategoriesManagerPage() {
  const { adapter, showToast } = usePortal();
  const [categories, setCategories] = useState<Category[]>([]);
  const [nama, setNama] = useState('');
  const [deskripsi, setDeskripsi] = useState('');

  const load = async () => {
    const res = await adapter.getCategories();
    if (res.success && res.data) setCategories(res.data);
  };

  useEffect(() => {
    load();
  }, [adapter]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) return;
    const res = await adapter.createCategory({ nama, deskripsi });
    if (res.success) {
      showToast('Kategori ditambahkan.', 'success');
      setNama('');
      setDeskripsi('');
      await load();
    } else {
      showToast(res.error || 'Gagal menambah kategori.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Kategori &amp; Topik Buletin</h1>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAdd}
          className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit"
        >
          <h2 className="font-semibold text-base">Tambah Kategori Baru</h2>
          <div>
            <label className="block text-xs font-medium mb-1">Nama Kategori *</label>
            <input
              type="text"
              required
              value={nama ?? ''}
              onChange={(e) => setNama(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Deskripsi</label>
            <textarea
              rows={2}
              value={deskripsi ?? ''}
              onChange={(e) => setDeskripsi(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
          >
            Simpan Kategori
          </button>
        </form>

        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Slug</th>
                <th className="px-4 py-3">Deskripsi</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {categories.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-semibold">{c.nama}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{c.slug}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{c.deskripsi}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await adapter.deleteCategory(c.id);
                        showToast('Kategori dihapus.', 'info');
                        await load();
                      }}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AnnouncementsManagerPage() {
  const { adapter, session, showToast, askConfirm } = usePortal();
  const canManage = hasAnnouncementManageAccess(session?.user.role);
  const [list, setList] = useState<Announcement[]>([]);
  const [search, setSearch] = useState('');
  const [filterPriority, setFilterPriority] = useState<'ALL' | Announcement['prioritas']>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | Announcement['status']>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Announcement | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [pdfPreviewAnn, setPdfPreviewAnn] = useState<Announcement | null>(null);
  const annPdfInputRef = useRef<HTMLInputElement | null>(null);

  const defaultDates = () => ({
    tanggalMulai: new Date().toISOString().slice(0, 10),
    tanggalSelesai: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  });

  const [form, setForm] = useState({
    judul: '',
    isi: '',
    prioritas: 'Penting' as Announcement['prioritas'],
    status: 'Published' as Announcement['status'],
    lampiranUrl: '',
    lampiranNama: '',
    ...defaultDates(),
  });

  const load = async () => {
    const res = await adapter.getAnnouncements(false);
    if (res.success && res.data) {
      setList(res.data);
    } else if (res.error) {
      showToast(res.error, 'error');
    }
  };

  useEffect(() => {
    load();
  }, [adapter]);

  const filteredList = list.filter((ann) => {
    if (filterPriority !== 'ALL' && ann.prioritas !== filterPriority) return false;
    if (filterStatus !== 'ALL' && ann.status !== filterStatus) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${ann.judul} ${ann.isi} ${ann.authorName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const openCreateModal = () => {
    if (!canManage) return;
    setEditingItem(null);
    setForm({
      judul: '',
      isi: '',
      prioritas: 'Penting',
      status: 'Published',
      lampiranUrl: '',
      lampiranNama: '',
      ...defaultDates(),
    });
    setModalOpen(true);
  };

  const openEditModal = (ann: Announcement) => {
    if (!canManage) return;
    setEditingItem(ann);
    setForm({
      judul: ann.judul || '',
      isi: ann.isi || '',
      prioritas: ann.prioritas || 'Penting',
      status: ann.status || 'Published',
      lampiranUrl: ann.lampiranUrl || '',
      lampiranNama: ann.lampiranNama || (ann.lampiranUrl ? 'Lampiran_Pengumuman.pdf' : ''),
      tanggalMulai: ann.tanggalMulai ? ann.tanggalMulai.slice(0, 10) : defaultDates().tanggalMulai,
      tanggalSelesai: ann.tanggalSelesai ? ann.tanggalSelesai.slice(0, 10) : defaultDates().tanggalSelesai,
    });
    setModalOpen(true);
  };

  const handleAnnouncementPdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showToast('Lampiran harus berformat dokumen PDF (.pdf).', 'error');
      inputEl.value = '';
      return;
    }
    if (file.size > MAX_PDF_SIZE_BYTES) {
      showToast('Ukuran dokumen PDF maksimal 6 MB.', 'error');
      inputEl.value = '';
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setForm((prev) => ({
        ...prev,
        lampiranUrl: dataUrl,
        lampiranNama: file.name,
      }));
    } catch {
      showToast('Gagal membaca dokumen PDF.', 'error');
    } finally {
      inputEl.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    if (form.tanggalMulai && form.tanggalSelesai && form.tanggalSelesai < form.tanggalMulai) {
      showToast('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', 'error');
      return;
    }
    setIsSaving(true);
    try {
      if (editingItem) {
        const res = await adapter.updateAnnouncement(editingItem.id, {
          judul: form.judul,
          isi: form.isi,
          prioritas: form.prioritas,
          status: form.status,
          tanggalMulai: form.tanggalMulai,
          tanggalSelesai: form.tanggalSelesai,
          lampiranUrl: form.lampiranUrl.trim(),
          lampiranNama: form.lampiranUrl.trim() ? form.lampiranNama.trim() : '',
        });
        if (res.success) {
          showToast(res.message || 'Pengumuman berhasil diperbarui.', 'success');
          setModalOpen(false);
          setEditingItem(null);
          await load();
        } else {
          showToast(res.error || 'Gagal memperbarui pengumuman.', 'error');
        }
      } else {
        const res = await adapter.createAnnouncement({
          judul: form.judul,
          isi: form.isi,
          prioritas: form.prioritas,
          status: form.status,
          tanggalMulai: form.tanggalMulai,
          tanggalSelesai: form.tanggalSelesai,
          lampiranUrl: form.lampiranUrl.trim(),
          lampiranNama: form.lampiranUrl.trim() ? form.lampiranNama.trim() : undefined,
          authorName: session?.user.nama || 'Admin',
        });
        if (res.success) {
          showToast(res.message || 'Pengumuman berhasil disimpan.', 'success');
          setModalOpen(false);
          await load();
        } else {
          showToast(res.error || 'Gagal menyimpan pengumuman.', 'error');
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (ann: Announcement) => {
    if (!canManage) return;
    askConfirm({
      title: 'Hapus Pengumuman?',
      message: `Hapus pengumuman "${ann.judul}" secara permanen?`,
      confirmLabel: 'Ya, Hapus',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.deleteAnnouncement(ann.id);
        if (res.success) {
          showToast(res.message || 'Pengumuman berhasil dihapus.', 'success');
          await load();
        } else {
          showToast(res.error || 'Gagal menghapus pengumuman.', 'error');
        }
      },
    });
  };

  const resetFilters = () => {
    setSearch('');
    setFilterPriority('ALL');
    setFilterStatus('ALL');
  };

  const hasFilters = Boolean(search.trim() || filterPriority !== 'ALL' || filterStatus !== 'ALL');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-[#2563EB]" /> Manajemen Pengumuman
          </h1>
          <p className="text-xs text-slate-500">
            Kelola pengumuman resmi sekolah, jadwal akademik, dan informasi BKK yang tampil pada portal publik.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
          >
            <Plus className="w-4 h-4" /> Buat Pengumuman
          </button>
        )}
      </div>

      {!canManage && (
        <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-200">
          Mode Baca: Peran akun Anda hanya memiliki izin melihat pengumuman aktif. Penambahan, perubahan, dan penghapusan pengumuman tersedia untuk Super Admin, Admin Utama, Admin Buletin, Editor, dan Admin BKK &amp; Alumni.
        </div>
      )}

      {/* Ringkasan Cepat */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Total Pengumuman</p>
          <p className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-1">{list.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Published</p>
          <p className="text-2xl font-display font-bold text-emerald-600 mt-1">
            {list.filter((a) => a.status === 'Published').length}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Draft</p>
          <p className="text-2xl font-display font-bold text-amber-600 mt-1">
            {list.filter((a) => a.status === 'Draft').length}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Archived</p>
          <p className="text-2xl font-display font-bold text-slate-500 mt-1">
            {list.filter((a) => a.status === 'Archived').length}
          </p>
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
            placeholder="Cari judul, isi, atau penulis pengumuman..."
            aria-label="Cari pengumuman"
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <select
          value={filterPriority || 'ALL'}
          onChange={(e) => setFilterPriority(e.target.value as 'ALL' | Announcement['prioritas'])}
          aria-label="Filter Prioritas"
          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="ALL">Semua Prioritas</option>
          <option value="Mendesak">Mendesak</option>
          <option value="Penting">Penting</option>
          <option value="Normal">Normal</option>
        </select>
        {canManage && (
          <select
            value={filterStatus || 'ALL'}
            onChange={(e) => setFilterStatus(e.target.value as 'ALL' | Announcement['status'])}
            aria-label="Filter Status"
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">Semua Status</option>
            <option value="Published">Published</option>
            <option value="Draft">Draft</option>
            <option value="Archived">Archived</option>
          </select>
        )}
        {hasFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <X className="w-3.5 h-3.5" /> Reset
          </button>
        )}
        <span className="text-xs text-slate-500 whitespace-nowrap">
          <strong>{filteredList.length}</strong> / {list.length} pengumuman
        </span>
      </div>

      {/* Daftar Pengumuman */}
      <div className="space-y-3">
        {filteredList.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
            Tidak ada pengumuman yang sesuai dengan pencarian atau filter.
          </div>
        ) : (
          filteredList.map((ann) => {
            const safeAttachment = sanitizeUrl(ann.lampiranUrl);
            return (
              <div
                key={ann.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded ${
                        ann.prioritas === 'Mendesak'
                          ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                          : ann.prioritas === 'Penting'
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {ann.prioritas}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded ${
                        ann.status === 'Published'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : ann.status === 'Draft'
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {ann.status}
                    </span>
                    <span className="text-slate-500">
                      {formatTanggalId(ann.tanggalMulai)} – {formatTanggalId(ann.tanggalSelesai)}
                    </span>
                    <span className="text-slate-400">· Oleh: {ann.authorName}</span>
                  </div>
                  <h3 className="font-semibold text-base text-slate-900 dark:text-white">{ann.judul}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {ann.isi}
                  </p>
                  {safeAttachment && (
                    <div className="flex flex-wrap items-center gap-2 pt-1.5">
                      <button
                        type="button"
                        onClick={() => setPdfPreviewAnn(ann)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-[#EFF6FF] dark:bg-slate-800 text-[#2563EB] hover:bg-blue-100 dark:hover:bg-slate-700"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Pratinjau {ann.lampiranNama || 'Lampiran PDF'}
                      </button>
                      <a
                        href={safeAttachment}
                        download={ann.lampiranNama || `${generateSlug(ann.judul) || 'lampiran'}.pdf`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" /> Unduh PDF
                      </a>
                    </div>
                  )}
                </div>
                {canManage && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(ann)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-3 h-3 text-[#2563EB]" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ann)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3 h-3" /> Hapus
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Modal Tambah / Edit Pengumuman */}
      {modalOpen && canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl my-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-[#2563EB]" />
                {editingItem ? 'Edit Pengumuman' : 'Buat Pengumuman Baru'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingItem(null);
                }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1">Judul Pengumuman *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Jadwal Seleksi PT Mitra Industri..."
                  value={form.judul ?? ''}
                  onChange={(e) => setForm({ ...form, judul: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Prioritas</label>
                  <select
                    value={form.prioritas || 'Penting'}
                    onChange={(e) => setForm({ ...form, prioritas: e.target.value as Announcement['prioritas'] })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Penting">Penting</option>
                    <option value="Mendesak">Mendesak</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Status Publikasi</label>
                  <select
                    value={form.status || 'Published'}
                    onChange={(e) => setForm({ ...form, status: e.target.value as Announcement['status'] })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Published">Published (Tampil di Publik)</option>
                    <option value="Draft">Draft (Konsep)</option>
                    <option value="Archived">Archived (Arsip)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Tanggal Mulai *</label>
                  <input
                    type="date"
                    required
                    value={form.tanggalMulai ?? ''}
                    onChange={(e) => setForm({ ...form, tanggalMulai: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tanggal Selesai *</label>
                  <input
                    type="date"
                    required
                    value={form.tanggalSelesai ?? ''}
                    onChange={(e) => setForm({ ...form, tanggalSelesai: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Upload Lampiran PDF (Opsional)</label>
                <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-3 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => annPdfInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {form.lampiranUrl ? 'Ganti File PDF' : 'Upload Lampiran PDF'}
                    </button>
                    <input
                      key="announcement-pdf-file-input"
                      ref={annPdfInputRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={handleAnnouncementPdfUpload}
                      className="sr-only"
                    />
                    {form.lampiranUrl && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, lampiranUrl: '', lampiranNama: '' })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Hapus Lampiran
                      </button>
                    )}
                  </div>
                  {form.lampiranUrl ? (
                    <div className="flex items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                      <span className="inline-flex items-center gap-1.5 truncate font-medium">
                        <FileText className="w-4 h-4 shrink-0" />
                        <span className="truncate">{form.lampiranNama || 'Lampiran_Pengumuman.pdf'}</span>
                      </span>
                      <a
                        href={sanitizeUrl(form.lampiranUrl)}
                        download={form.lampiranNama || 'lampiran-pengumuman.pdf'}
                        className="inline-flex items-center gap-1 text-[#2563EB] hover:underline shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" /> Unduh
                      </a>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Unggah surat edaran atau dokumen pendukung berformat PDF (maks. 6 MB).
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Isi Pengumuman *</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Tuliskan rincian pengumuman..."
                  value={form.isi ?? ''}
                  onChange={(e) => setForm({ ...form, isi: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingItem(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67] disabled:opacity-50"
                >
                  {isSaving
                    ? 'Menyimpan...'
                    : editingItem
                    ? 'Simpan Perubahan'
                    : 'Terbitkan Pengumuman'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pratinjau PDF Lampiran Pengumuman */}
      {pdfPreviewAnn && sanitizeUrl(pdfPreviewAnn.lampiranUrl) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-4xl w-full h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-sm truncate">{pdfPreviewAnn.judul}</h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {pdfPreviewAnn.lampiranNama || 'Dokumen Lampiran PDF'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={sanitizeUrl(pdfPreviewAnn.lampiranUrl)}
                  download={pdfPreviewAnn.lampiranNama || `${generateSlug(pdfPreviewAnn.judul) || 'lampiran'}.pdf`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh PDF
                </a>
                <button
                  type="button"
                  onClick={() => setPdfPreviewAnn(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <iframe
              title={pdfPreviewAnn.lampiranNama || pdfPreviewAnn.judul}
              src={sanitizeUrl(pdfPreviewAnn.lampiranUrl)}
              className="flex-1 w-full bg-slate-100 dark:bg-slate-950"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function GalleriesManagerPage() {
  const { adapter, session, showToast, askConfirm } = usePortal();
  const canManage =
    session?.user.role === 'SUPER_ADMIN' ||
    session?.user.role === 'ADMIN_UTAMA' ||
    session?.user.role === 'ADMIN_BULETIN';

  const [galleries, setGalleries] = useState<Gallery[]>([]);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | Gallery['tipe']>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Gallery | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState({
    judul: '',
    tipe: 'Foto' as Gallery['tipe'],
    deskripsi: '',
    tanggal: new Date().toISOString().slice(0, 10),
    coverUrl: '',
    videoUrl: '',
    pdfUrl: '',
    pdfFileName: '',
    edisi: '',
    status: 'Published' as Gallery['status'],
  });

  const load = async () => {
    const res = await adapter.getGalleries(false);
    if (res.success && res.data) setGalleries(res.data);
  };

  useEffect(() => {
    load();
  }, [adapter]);

  const openCreateModal = () => {
    if (!canManage) return;
    setEditingItem(null);
    setForm({
      judul: '',
      tipe: 'Foto',
      deskripsi: '',
      tanggal: new Date().toISOString().slice(0, 10),
      coverUrl: '',
      videoUrl: '',
      pdfUrl: '',
      pdfFileName: '',
      edisi: '',
      status: 'Published',
    });
    setModalOpen(true);
  };

  const openEditModal = (g: Gallery) => {
    if (!canManage) return;
    setEditingItem(g);
    setForm({
      judul: g.judul || '',
      tipe: g.tipe || 'Foto',
      deskripsi: g.deskripsi || '',
      tanggal: g.tanggal ? g.tanggal.slice(0, 10) : new Date().toISOString().slice(0, 10),
      coverUrl: g.coverUrl || '',
      videoUrl: g.videoUrl || '',
      pdfUrl: g.pdfUrl || '',
      pdfFileName: g.pdfFileName || (g.pdfUrl ? 'Majalah_Digital.pdf' : ''),
      edisi: g.edisi || '',
      status: g.status || 'Published',
    });
    setModalOpen(true);
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Pilih berkas gambar (JPG/PNG/WEBP/GIF).', 'error');
      inputEl.value = '';
      return;
    }
    try {
      const wasLarge = file.size > MAX_IMAGE_SIZE_BYTES;
      const dataUrl = await resizeImageToDataUrl(file, 1280, true, 1, true);
      setForm((prev) => ({ ...prev, coverUrl: dataUrl }));
      if (wasLarge) {
        showToast(
          `Foto melebihi 1 MB (${formatFileSize(file.size)}) dan otomatis dikompres menjadi ${formatFileSize(
            estimateDataUrlBytes(dataUrl)
          )}.`,
          'info'
        );
      }
    } catch (err) {
      showToast((err as Error).message || 'Gagal membaca berkas gambar.', 'error');
    } finally {
      inputEl.value = '';
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      showToast('Pilih berkas video (MP4/WEBM/OGG).', 'error');
      inputEl.value = '';
      return;
    }
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      showToast('Ukuran video maksimal 10 MB.', 'error');
      inputEl.value = '';
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setForm((prev) => ({ ...prev, videoUrl: dataUrl }));
    } catch {
      showToast('Gagal membaca berkas video.', 'error');
    } finally {
      inputEl.value = '';
    }
  };

  const handleMagazinePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showToast('Majalah Digital harus berformat PDF (.pdf).', 'error');
      inputEl.value = '';
      return;
    }
    if (file.size > MAX_PDF_SIZE_BYTES) {
      showToast('Ukuran file PDF maksimal 6 MB.', 'error');
      inputEl.value = '';
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setForm((prev) => ({ ...prev, pdfUrl: dataUrl, pdfFileName: file.name }));
    } catch {
      showToast('Gagal membaca berkas PDF.', 'error');
    } finally {
      inputEl.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    if (!form.judul.trim()) {
      showToast('Judul media galeri wajib diisi.', 'error');
      return;
    }
    if (form.tipe === 'Foto' && !form.coverUrl) {
      showToast('Silakan upload foto untuk item Galeri Foto.', 'error');
      return;
    }
    if (form.tipe === 'Video' && !form.videoUrl && !form.coverUrl) {
      showToast('Silakan upload video untuk item Galeri Video.', 'error');
      return;
    }
    if (form.tipe === 'Majalah PDF' && !form.pdfUrl) {
      showToast('Silakan upload file PDF untuk Majalah Digital PDF.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const payload: Omit<Gallery, 'id' | 'createdAt' | 'updatedAt'> = {
        judul: form.judul.trim(),
        tipe: form.tipe,
        deskripsi: form.deskripsi.trim(),
        tanggal: form.tanggal,
        coverUrl: form.coverUrl,
        videoUrl: form.tipe === 'Video' ? form.videoUrl || undefined : undefined,
        pdfUrl: form.tipe === 'Majalah PDF' ? form.pdfUrl || undefined : undefined,
        pdfFileName: form.tipe === 'Majalah PDF' && form.pdfUrl ? form.pdfFileName || undefined : undefined,
        edisi: form.tipe === 'Majalah PDF' ? form.edisi.trim() || undefined : undefined,
        status: form.status,
      };

      const res = editingItem
        ? await adapter.updateGallery(editingItem.id, payload)
        : await adapter.createGallery(payload);

      if (res.success) {
        showToast(
          res.message || (editingItem ? 'Item galeri berhasil diperbarui.' : 'Item galeri ditambahkan.'),
          'success'
        );
        setModalOpen(false);
        setEditingItem(null);
        await load();
      } else {
        showToast(res.error || 'Gagal menyimpan item galeri.', 'error');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (g: Gallery) => {
    if (!canManage) return;
    askConfirm({
      title: 'Hapus Item Galeri?',
      message: `Hapus "${g.judul}" (${g.tipe}) secara permanen?`,
      confirmLabel: 'Ya, Hapus',
      danger: true,
      onConfirm: async () => {
        const res = await adapter.deleteGallery(g.id);
        if (res.success) {
          showToast(res.message || 'Item galeri berhasil dihapus.', 'success');
          await load();
        } else {
          showToast(res.error || 'Gagal menghapus item galeri.', 'error');
        }
      },
    });
  };

  const filteredGalleries = galleries.filter((g) => {
    if (filterType !== 'ALL' && g.tipe !== filterType) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        g.judul.toLowerCase().includes(q) ||
        g.deskripsi.toLowerCase().includes(q) ||
        (g.edisi || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Galeri Foto, Video &amp; Majalah Digital PDF
          </h1>
          <p className="text-xs text-slate-500">
            Kelola dokumentasi foto, video kegiatan sekolah, dan arsip majalah digital berformat PDF.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
          >
            <Plus className="w-4 h-4" /> Tambah Media / Majalah
          </button>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search ?? ''}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul, deskripsi, atau edisi majalah..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'Foto', 'Video', 'Majalah PDF'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                filterType === t
                  ? 'bg-[#0F294A] text-white'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {t === 'ALL' ? 'Semua' : t}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 whitespace-nowrap">
          <strong>{filteredGalleries.length}</strong> / {galleries.length} item
        </span>
      </div>

      {/* Grid Galeri */}
      {filteredGalleries.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
          Tidak ada item galeri atau majalah digital yang sesuai filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredGalleries.map((g) => (
            <div
              key={g.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
            >
              <div className="relative aspect-[16/10] bg-slate-100 dark:bg-slate-950 overflow-hidden">
                <SafeMedia
                  src={g.tipe === 'Video' && !g.coverUrl ? g.videoUrl : g.coverUrl}
                  alt={g.judul}
                  fallbackTitle={g.judul}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 text-[10px] font-semibold rounded ${
                      g.status === 'Published'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800/85 text-slate-200'
                    }`}
                  >
                    {g.status}
                  </span>
                </div>
                {g.tipe === 'Majalah PDF' && g.pdfUrl && (
                  <div className="absolute bottom-2.5 left-2.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-950/80 text-white text-[10px] font-semibold">
                      <FileText className="w-3 h-3 text-blue-300" /> File PDF Terlampir
                    </span>
                  </div>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#2563EB]">
                    {g.tipe} · {formatTanggalId(g.tanggal)}
                    {g.edisi ? ` · ${g.edisi}` : ''}
                  </p>
                  <h3 className="font-semibold text-sm text-slate-900 dark:text-white line-clamp-2">{g.judul}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{g.deskripsi}</p>
                  {g.tipe === 'Majalah PDF' && g.pdfUrl && (
                    <a
                      href={sanitizeUrl(g.pdfUrl)}
                      download={g.pdfFileName || `${generateSlug(g.judul) || 'majalah'}.pdf`}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline pt-0.5"
                    >
                      <Download className="w-3 h-3" /> {g.pdfFileName || 'Unduh File PDF'}
                    </a>
                  )}
                </div>

                {canManage && (
                  <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => openEditModal(g)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-3 h-3 text-[#2563EB]" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(g)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3 h-3" /> Hapus
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Tambah / Edit Galeri & Majalah PDF */}
      {modalOpen && canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full p-6 space-y-4 shadow-xl my-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                {form.tipe === 'Majalah PDF' ? (
                  <BookOpen className="w-5 h-5 text-[#2563EB]" />
                ) : form.tipe === 'Video' ? (
                  <Film className="w-5 h-5 text-[#2563EB]" />
                ) : (
                  <ImageIcon className="w-5 h-5 text-[#2563EB]" />
                )}
                {editingItem ? 'Edit Media Galeri' : 'Tambah Media Galeri / Majalah PDF'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingItem(null);
                }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1">Judul *</label>
                <input
                  type="text"
                  required
                  value={form.judul ?? ''}
                  onChange={(e) => setForm({ ...form, judul: e.target.value })}
                  placeholder="Contoh: Dokumentasi Job Fair 2026 / Majalah Edisi XV"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Jenis Media</label>
                  <select
                    value={form.tipe || 'Foto'}
                    onChange={(e) => setForm({ ...form, tipe: e.target.value as Gallery['tipe'] })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Foto">Galeri Foto</option>
                    <option value="Video">Galeri Video</option>
                    <option value="Majalah PDF">Majalah Digital PDF</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={form.tanggal ?? ''}
                    onChange={(e) => setForm({ ...form, tanggal: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Status</label>
                  <select
                    value={form.status || 'Published'}
                    onChange={(e) => setForm({ ...form, status: e.target.value as Gallery['status'] })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Published">Published</option>
                    <option value="Draft">Draft</option>
                  </select>
                </div>
              </div>

              {/* Upload Video (untuk tipe Video) */}
              {form.tipe === 'Video' && (
                <div key="gallery-video-panel" className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-medium">Upload Video (MP4/WEBM, maks. 10 MB) *</label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => videoInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {form.videoUrl ? 'Ganti Video' : 'Pilih File Video'}
                      </button>
                      <input
                        key="gallery-video-file-input"
                        ref={videoInputRef}
                        type="file"
                        accept="video/mp4,video/webm,video/ogg"
                        onChange={handleVideoUpload}
                        className="sr-only"
                      />
                      {form.videoUrl && (
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, videoUrl: '' })}
                          className="text-xs text-red-600 hover:underline"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                  {form.videoUrl && (
                    <div className="aspect-[16/9] max-h-48 rounded-lg overflow-hidden bg-black">
                      <video
                        src={sanitizeUrl(form.videoUrl)}
                        controls
                        playsInline
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Upload File PDF & Nomor Edisi (untuk tipe Majalah PDF) */}
              {form.tipe === 'Majalah PDF' && (
                <div key="gallery-pdf-panel" className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Nomor Edisi</label>
                    <input
                      type="text"
                      placeholder="Contoh: Edisi XV · Desember 2026"
                      value={form.edisi ?? ''}
                      onChange={(e) => setForm({ ...form, edisi: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-medium">Upload File Majalah PDF (maks. 6 MB) *</label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => pdfInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {form.pdfUrl ? 'Ganti File PDF' : 'Upload File PDF'}
                        </button>
                        <input
                          key="gallery-pdf-file-input"
                          ref={pdfInputRef}
                          type="file"
                          accept="application/pdf,.pdf"
                          onChange={handleMagazinePdfUpload}
                          className="sr-only"
                        />
                        {form.pdfUrl && (
                          <button
                            type="button"
                            onClick={() => setForm({ ...form, pdfUrl: '', pdfFileName: '' })}
                            className="text-xs text-red-600 hover:underline"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                    {form.pdfUrl ? (
                      <div className="flex items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                        <span className="inline-flex items-center gap-1.5 font-medium truncate">
                          <FileText className="w-4 h-4 shrink-0" />
                          <span className="truncate">{form.pdfFileName || 'Majalah_Digital.pdf'}</span>
                        </span>
                        <a
                          href={sanitizeUrl(form.pdfUrl)}
                          download={form.pdfFileName || 'majalah-digital.pdf'}
                          className="inline-flex items-center gap-1 text-[#2563EB] hover:underline shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" /> Unduh PDF
                        </a>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        Unggah berkas Majalah Digital Sekolah dalam format PDF (.pdf).
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Upload Foto / Sampul */}
              <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium">
                    {form.tipe === 'Foto'
                      ? 'Upload Foto (JPG/PNG/WEBP/GIF, maks. 1 MB · kompres otomatis) *'
                      : 'Upload Gambar Sampul / Thumbnail (Opsional · maks. 1 MB · kompres otomatis)'}
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {form.coverUrl ? 'Ganti Gambar' : form.tipe === 'Foto' ? 'Upload Foto' : 'Upload Sampul'}
                    </button>
                    <input
                      key="gallery-cover-file-input"
                      ref={coverInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleCoverUpload}
                      className="sr-only"
                    />
                    {form.coverUrl && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, coverUrl: '' })}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
                {form.coverUrl && (
                  <div className="aspect-[16/9] max-h-44 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800">
                    <SafeMedia
                      src={form.coverUrl}
                      alt={form.judul || 'Pratinjau Gambar'}
                      fallbackTitle={form.judul || 'Pratinjau Gambar'}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Deskripsi</label>
                <textarea
                  rows={2}
                  value={form.deskripsi ?? ''}
                  onChange={(e) => setForm({ ...form, deskripsi: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingItem(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67] disabled:opacity-50"
                >
                  {isSaving
                    ? 'Menyimpan...'
                    : editingItem
                    ? 'Simpan Perubahan'
                    : 'Simpan Media'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
