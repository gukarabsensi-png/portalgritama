import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Megaphone,
  MessageSquare,
  PlayCircle,
  Search,
  Star,
  X,
} from 'lucide-react';
import { SafeImage, SafeMedia } from '../../components/common/SafeImage';
import { ShareButtons } from '../../components/common/ShareButtons';
import { usePortal } from '../../context/PortalContext';
import { Announcement, Article, ArticleType, Category, Comment, Gallery } from '../../types/portal';
import { attemptBrowserPrint, downloadMagazinePdf } from '../../utils/exportUtils';
import { APP_CONFIG } from '../../config/appConfig';
import {
  formatTanggalId,
  generateSlug,
  isVideoMediaUrl,
  sanitizeRichHtml,
  sanitizeUrl,
  stripHtml,
} from '../../utils/security';
import {
  applyDefaultSchoolMeta,
  extractFirstImageFromHtml,
  resolveArticleShareImageUrl,
  updateDocumentMeta,
} from '../../utils/seo';
import { subscribeSwrUpdates } from '../../utils/swrCache';

export function ArticleListPage({
  pageTitle,
  fixedType,
}: {
  pageTitle: string;
  fixedType?: ArticleType | 'PRESTASI_ALL';
}) {
  const { adapter } = usePortal();
  const [searchParams, setSearchParams] = useSearchParams();
  const [articles, setArticles] = useState<Article[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [page, setPage] = useState(1);
  const perPage = 6;

  useEffect(() => {
    setSearch(searchParams.get('q') || '');
  }, [searchParams]);

  useEffect(() => {
    const loadArticles = () => {
      Promise.all([adapter.getArticles(true), adapter.getCategories()]).then(([aRes, cRes]) => {
        if (aRes.success && aRes.data) setArticles(aRes.data);
        if (cRes.success && cRes.data) setCategories(cRes.data);
      });
    };
    loadArticles();
    return subscribeSwrUpdates((key) => {
      if (key.startsWith('articles:') || key === 'categories' || key.startsWith('snapshot:')) {
        loadArticles();
      }
    });
  }, [adapter]);

  const filtered = articles.filter((a) => {
    if (fixedType === 'PRESTASI_ALL') {
      if (a.tipe !== 'Prestasi Siswa' && a.tipe !== 'Prestasi Guru') return false;
    } else if (fixedType && a.tipe !== fixedType) {
      return false;
    }
    if (selectedCategory !== 'ALL' && a.categoryId !== selectedCategory) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        a.judul.toLowerCase().includes(q) ||
        a.subjudul.toLowerCase().includes(q) ||
        a.penulisNama.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const sortedFiltered = [...filtered].sort(
    (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured))
  );

  const totalPages = Math.max(1, Math.ceil(sortedFiltered.length / perPage));
  const paginated = sortedFiltered.slice((page - 1) * perPage, page * perPage);
  const getCatName = (id: string) => categories.find((c) => c.id === id)?.nama || 'Umum';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <nav className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
        <Link to="/" className="hover:text-[#0F294A] dark:hover:text-white">Beranda</Link>
        <span>/</span>
        <span className="font-medium text-slate-900 dark:text-white">{pageTitle}</span>
      </nav>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#0F294A] dark:text-white">{pageTitle}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Publikasi resmi yang telah melalui peninjauan editor buletin sekolah.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSearchParams(search ? { q: search } : {});
          }}
          className="flex gap-2 w-full md:w-80"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search ?? ''}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari judul atau penulis..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
        </form>
      </div>

      {/* Category Filter Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setSelectedCategory('ALL');
            setPage(1);
          }}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
            selectedCategory === 'ALL'
              ? 'bg-[#0F294A] text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
          }`}
        >
          Semua Kategori
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              setSelectedCategory(cat.id);
              setPage(1);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              selectedCategory === cat.id
                ? 'bg-[#0F294A] text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {cat.nama}
          </button>
        ))}
      </div>

      {paginated.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Tidak ada artikel yang cocok dengan filter pencarian.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('ALL');
              setSearch('');
              setSearchParams({});
            }}
            className="mt-3 text-xs font-semibold text-[#2563EB] hover:underline"
          >
            Reset Pencarian
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {paginated.map((art) => (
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
                  <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                    {art.featured && (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                        <Star className="w-3 h-3 fill-current" />
                        Berita Utama ·
                      </span>
                    )}
                    <span>
                      {getCatName(art.categoryId)} · {art.tipe} · {formatTanggalId(art.tanggalPublikasi)}
                    </span>
                  </p>
                  <Link to={`/berita/${art.slug}`}>
                    <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white hover:text-[#2563EB] line-clamp-2">
                      {art.judul}
                    </h2>
                  </Link>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {art.subjudul || stripHtml(art.isiBerita).slice(0, 120)}
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                  <span>{art.penulisNama}</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Eye className="w-3.5 h-3.5" /> {art.views}
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-medium px-3 tabular-nums">
            Halaman {page} dari {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export function ArticleDetailPage() {
  const { slug } = useParams();
  const { adapter, session, schoolSettings, showToast } = usePortal();
  const [article, setArticle] = useState<Article | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [commentText, setCommentText] = useState('');
  const [guestName, setGuestName] = useState('');
  const [notFound, setNotFound] = useState(false);

  const loadData = async () => {
    const snapRes = await adapter.getDashboardSnapshot();
    if (snapRes.success && snapRes.data) {
      setCategories(snapRes.data.categories || []);
      const found = snapRes.data.articles.find((a) => a.slug === slug && a.status === 'Published');
      if (!found) {
        setNotFound(true);
        return;
      }
      setNotFound(false);
      setArticle(found);
      setComments(snapRes.data.comments.filter((c) => c.articleId === found.id && c.status === 'Approved'));
    }
  };

  useEffect(() => {
    loadData();
    return subscribeSwrUpdates((key) => {
      if (key.startsWith('snapshot:')) {
        void loadData();
      }
    });
  }, [slug]);

  useEffect(() => {
    if (article?.id) {
      adapter.incrementArticleViews(article.id);
    }
  }, [article?.id]);

  const isProdShareHost =
    typeof window !== 'undefined' && APP_CONFIG.APP_MODE === 'PRODUCTION';

  const shareUrl =
    typeof window !== 'undefined' && article
      ? isProdShareHost
        ? `${window.location.origin}/api/share?type=berita&slug=${encodeURIComponent(article.slug)}`
        : `${window.location.origin}${window.location.pathname}#/berita/${article.slug}`
      : '';

  const shareImageUrl =
    typeof window !== 'undefined' && article
      ? resolveArticleShareImageUrl(
          article.gambarUtama,
          schoolSettings.logoUrl,
          isProdShareHost
            ? `${window.location.origin}/api/share?type=berita&slug=${encodeURIComponent(article.slug)}&img=1`
            : undefined,
          article.isiBerita
        )
      : '';

  const previewShareImageUrl =
    typeof window !== 'undefined' && article
      ? resolveArticleShareImageUrl(
          article.gambarUtama || extractFirstImageFromHtml(article.isiBerita),
          schoolSettings.logoUrl,
          undefined,
          article.isiBerita
        )
      : '';

  useEffect(() => {
    if (!article) return;
    const summaryText =
      article.metaDescription ||
      article.subjudul ||
      stripHtml(article.isiBerita).slice(0, 155);
    updateDocumentMeta({
      title: `${article.metaTitle || article.judul} — ${schoolSettings.namaSekolah}`,
      description: summaryText,
      image: shareImageUrl,
      url: shareUrl,
      type: 'article',
      siteName: schoolSettings.namaSekolah,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'NewsArticle',
        headline: article.judul,
        description: summaryText,
        ...(shareImageUrl ? { image: [shareImageUrl] } : {}),
        datePublished: article.tanggalPublikasi || article.createdAt,
        author: {
          '@type': 'Person',
          name: article.penulisNama,
        },
        publisher: {
          '@type': 'Organization',
          name: schoolSettings.namaSekolah,
        },
      },
    });
    return () => {
      applyDefaultSchoolMeta(schoolSettings);
    };
  }, [article, schoolSettings, shareUrl, shareImageUrl]);

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!article || !commentText.trim()) return;
    const res = await adapter.addComment(article.id, commentText, guestName);
    if (res.success) {
      showToast('Komentar berhasil dikirim.', 'success');
      setCommentText('');
      await loadData();
    } else {
      showToast(res.error || 'Gagal mengirim komentar.', 'error');
    }
  };

  if (notFound) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold">Artikel Tidak Ditemukan</h1>
        <p className="text-sm text-slate-600">Berita mungkin masih dalam peninjauan editor atau telah diarsipkan.</p>
        <Link to="/berita" className="inline-block px-4 py-2 rounded-lg bg-[#0F294A] text-white text-sm font-semibold">
          Kembali ke Berita
        </Link>
      </div>
    );
  }

  if (!article) {
    return <div className="max-w-3xl mx-auto px-4 py-16 text-sm text-slate-500">Memuat artikel...</div>;
  }

  const catName = categories.find((c) => c.id === article.categoryId)?.nama || 'Buletin';

  return (
    <article className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <nav className="text-xs text-slate-500 flex items-center gap-2">
        <Link to="/" className="hover:text-[#0F294A]">Beranda</Link>
        <span>/</span>
        <Link to="/berita" className="hover:text-[#0F294A]">Berita</Link>
        <span>/</span>
        <span className="truncate max-w-[260px] text-slate-900 dark:text-white font-medium">{article.judul}</span>
      </nav>

      <header className="space-y-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
          {catName} · {article.tipe}
        </p>
        <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white leading-tight">
          {article.judul}
        </h1>
        {article.subjudul && (
          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
            {article.subjudul}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <span>Ditulis oleh <strong className="text-slate-800 dark:text-slate-200">{article.penulisNama}</strong></span>
            <span aria-hidden="true">·</span>
            <span>{formatTanggalId(article.tanggalPublikasi)}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{article.views + 1} kali dibaca</span>
          </div>
          <ShareButtons
            url={shareUrl}
            shareText={`Baca ${schoolSettings.namaSekolah}: ${article.judul}\n\n${shareUrl}`}
            title={article.judul}
            description={article.subjudul || stripHtml(article.isiBerita).slice(0, 120)}
            imageUrl={previewShareImageUrl || shareImageUrl}
            shareFileUrl={shareImageUrl}
            compact
          />
        </div>
      </header>

      <div className="aspect-[16/9] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
        <SafeMedia
          src={article.gambarUtama}
          alt={article.judul}
          fallbackTitle={article.judul}
          controls
          autoPlay
          muted
          className="w-full h-full object-cover"
        />
      </div>

      <div
        className="max-w-2xl mx-auto leading-relaxed text-[16px] text-slate-800 dark:text-slate-200 [&_h3]:font-display [&_h3]:text-xl [&_h3]:font-bold [&_h3]:text-slate-900 dark:[&_h3]:text-white [&_h3]:mt-6 [&_h3]:mb-2 [&_p]:mb-4 [&_div]:mb-3 [&_p[align='justify']]:text-justify [&_div[align='justify']]:text-justify [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-4 [&_li]:mb-1 [&_blockquote]:border-l-4 [&_blockquote]:border-[#2563EB] [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-slate-600 dark:[&_blockquote]:text-slate-300 [&_blockquote]:my-4"
        dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(article.isiBerita) }}
      />

      <div className="max-w-2xl mx-auto">
        <ShareButtons
          url={shareUrl}
          shareText={`Baca ${schoolSettings.namaSekolah}: ${article.judul}\n\n${shareUrl}`}
          heading="Bagikan Berita Ini"
          title={article.judul}
          description={article.subjudul || stripHtml(article.isiBerita).slice(0, 140)}
          imageUrl={previewShareImageUrl || shareImageUrl}
          shareFileUrl={shareImageUrl}
          showPreview
        />
      </div>

      {/* Comments Section */}
      <section className="max-w-2xl mx-auto pt-8 border-t border-slate-200 dark:border-slate-800 space-y-6">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#2563EB]" />
          <h2 className="font-display font-semibold text-lg">Tanggapan Pembaca ({comments.length})</h2>
        </div>

        <form onSubmit={handleComment} className="space-y-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          {!session && (
            <input
              key="bulletin-guest-name-input"
              type="text"
              value={guestName ?? ''}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Nama Anda (opsional)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          )}
          <textarea
            rows={3}
            required
            value={commentText ?? ''}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Tulis tanggapan atau pertanyaan Anda..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
            >
              Kirim Komentar
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {comments.map((c) => (
            <div key={c.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span className="font-semibold text-slate-900 dark:text-white">{c.authorName} · {c.authorRole}</span>
                <span>{formatTanggalId(c.createdAt)}</span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300">{c.isi}</p>
            </div>
          ))}
        </div>
      </section>
    </article>
  );
}

export function AnnouncementsPage() {
  const { adapter } = usePortal();
  const [list, setList] = useState<Announcement[]>([]);
  const [filter, setFilter] = useState<'ALL' | Announcement['prioritas']>('ALL');
  const [previewPdf, setPreviewPdf] = useState<{ title: string; url: string; fileName: string } | null>(null);

  useEffect(() => {
    adapter.getAnnouncements(true).then((res) => {
      if (res.success && res.data) setList(res.data);
    });
  }, [adapter]);

  const filtered = filter === 'ALL' ? list : list.filter((a) => a.prioritas === filter);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <nav className="text-xs text-slate-500 flex items-center gap-2">
        <Link to="/" className="hover:text-[#0F294A]">Beranda</Link>
        <span>/</span>
        <span className="text-slate-900 dark:text-white font-medium">Pengumuman</span>
      </nav>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#0F294A] dark:text-white">Pengumuman Resmi</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Informasi akademik, jadwal seleksi BKK, dan pemberitahuan penting untuk siswa &amp; alumni.
          </p>
        </div>
        <div className="flex gap-1.5">
          {(['ALL', 'Mendesak', 'Penting', 'Normal'] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setFilter(item)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                filter === item
                  ? 'bg-[#0F294A] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
              }`}
            >
              {item === 'ALL' ? 'Semua' : item}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {filtered.map((ann) => {
          const safePdfUrl = sanitizeUrl(ann.lampiranUrl);
          const pdfDownloadName = ann.lampiranNama || `${generateSlug(ann.judul) || 'lampiran'}.pdf`;

          return (
            <div
              key={ann.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    ann.prioritas === 'Mendesak'
                      ? 'text-[#EA580C]'
                      : ann.prioritas === 'Penting'
                      ? 'text-[#2563EB]'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  Prioritas {ann.prioritas}
                </span>
                <span className="text-slate-500">
                  Berlaku: {formatTanggalId(ann.tanggalMulai)} – {formatTanggalId(ann.tanggalSelesai)}
                </span>
              </div>
              <h2 className="font-display font-semibold text-lg text-slate-900 dark:text-white">{ann.judul}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{ann.isi}</p>

              <div className="pt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">Diterbitkan oleh: {ann.authorName}</p>
                {safePdfUrl && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewPdf({
                          title: ann.judul,
                          url: safePdfUrl,
                          fileName: pdfDownloadName,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-blue-200 dark:border-blue-900 bg-[#EFF6FF] dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Pratinjau PDF
                    </button>
                    <a
                      href={safePdfUrl}
                      download={pdfDownloadName}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh Lampiran
                    </a>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {previewPdf && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-4xl w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">Lampiran Pengumuman PDF</p>
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">{previewPdf.title}</h3>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewPdf.url}
                  download={previewPdf.fileName}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh PDF
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPdf(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="h-[70vh] rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
              <iframe title={previewPdf.title} src={previewPdf.url} className="w-full h-full bg-white" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function GalleryPage() {
  const { adapter, schoolSettings, showToast } = usePortal();
  const [galleries, setGalleries] = useState<Gallery[]>([]);
  const [tab, setTab] = useState<'ALL' | Gallery['tipe']>('ALL');
  const [activeItem, setActiveItem] = useState<Gallery | null>(null);

  useEffect(() => {
    adapter.getGalleries(true).then((res) => {
      if (res.success && res.data) setGalleries(res.data);
    });
  }, [adapter]);

  const filtered = tab === 'ALL' ? galleries : galleries.filter((g) => g.tipe === tab);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <nav className="text-xs text-slate-500 flex items-center gap-2">
        <Link to="/" className="hover:text-[#0F294A]">Beranda</Link>
        <span>/</span>
        <span className="text-slate-900 dark:text-white font-medium">Galeri &amp; Majalah Digital</span>
      </nav>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#0F294A] dark:text-white">
            Galeri Foto, Video &amp; Majalah Digital PDF
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Dokumentasi kegiatan sekolah dan arsip majalah digital resmi.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['ALL', 'Foto', 'Video', 'Majalah PDF'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg ${
                tab === t
                  ? 'bg-[#0F294A] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
              }`}
            >
              {t === 'ALL' ? 'Semua Media' : t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
          >
            <div className="relative aspect-[4/3] overflow-hidden">
              <SafeMedia
                src={item.coverUrl || item.videoUrl}
                alt={item.judul}
                fallbackTitle={item.judul}
                className="w-full h-full object-cover"
              />
              {item.tipe === 'Video' && !isVideoMediaUrl(item.coverUrl || item.videoUrl) && (
                <div className="pointer-events-none absolute inset-0 bg-slate-950/35 flex items-center justify-center">
                  <PlayCircle className="w-12 h-12 text-white" />
                </div>
              )}
              {item.tipe === 'Majalah PDF' && (
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent flex items-end p-4">
                  <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4" /> {item.edisi || 'Edisi Digital PDF'}
                  </span>
                </div>
              )}
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
              <div>
                <p className="text-xs text-slate-500">
                  {item.tipe} · {formatTanggalId(item.tanggal)}
                </p>
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white mt-1">
                  {item.judul}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                  {item.deskripsi}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(item)}
                className="w-full py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {item.tipe === 'Majalah PDF'
                  ? 'Baca Pratinjau Majalah'
                  : item.tipe === 'Video'
                  ? 'Putar Video'
                  : 'Lihat Detail Galeri'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal Preview */}
      {activeItem && (() => {
        const safePdfUrl = sanitizeUrl(activeItem.pdfUrl);
        const pdfDownloadName =
          activeItem.pdfFileName || `${generateSlug(activeItem.judul) || 'majalah-digital'}.pdf`;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-3xl w-full p-6 space-y-4 shadow-xl max-h-[92vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">{activeItem.tipe} · {formatTanggalId(activeItem.tanggal)}</p>
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">{activeItem.judul}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {activeItem.tipe === 'Majalah PDF' && safePdfUrl ? (
                <div className="h-[58vh] min-h-[340px] rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
                  <iframe
                    title={activeItem.judul}
                    src={safePdfUrl}
                    className="w-full h-full bg-white"
                  />
                </div>
              ) : activeItem.tipe === 'Video' ? (
                <div className="aspect-[16/10] rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
                  <SafeMedia
                    src={activeItem.videoUrl || activeItem.coverUrl}
                    alt={activeItem.judul}
                    fallbackTitle={activeItem.judul}
                    controls
                    autoPlay
                    muted
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className="aspect-[16/10] rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
                  <SafeImage
                    src={activeItem.coverUrl}
                    alt={activeItem.judul}
                    fallbackTitle={activeItem.judul}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{activeItem.deskripsi}</p>

              {activeItem.tipe === 'Majalah PDF' && (
                <div className="p-4 rounded-lg bg-[#EFF6FF] dark:bg-slate-800 border border-blue-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs">
                    <FileText className="w-5 h-5 text-[#2563EB] shrink-0" />
                    <span>
                      {safePdfUrl
                        ? `Berkas: ${activeItem.pdfFileName || activeItem.edisi || 'Majalah Digital PDF'}`
                        : `Dokumen Majalah Digital (${activeItem.edisi || 'PDF'}) siap dibaca.`}
                    </span>
                  </div>
                  {safePdfUrl ? (
                    <a
                      href={safePdfUrl}
                      download={pdfDownloadName}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white hover:bg-[#173a67]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh File PDF
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await attemptBrowserPrint();
                        if (!ok) {
                          downloadMagazinePdf({
                            filename: `Majalah_Digital_${activeItem.id}`,
                            schoolName: schoolSettings.namaSekolah,
                            title: activeItem.judul,
                            edition: activeItem.edisi,
                            dateLabel: formatTanggalId(activeItem.tanggal),
                            description: activeItem.deskripsi,
                          });
                          showToast(
                            'Dialog cetak diblokir mode preview; dokumen Majalah Digital berformat PDF (.pdf) telah diunduh.',
                            'info'
                          );
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F294A] text-white"
                    >
                      Cetak / Simpan PDF
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
