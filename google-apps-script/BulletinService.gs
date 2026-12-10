/**
 * BulletinService.gs
 * Layanan Buletin Sekolah: berita, artikel, kategori, pengumuman, galeri, dan alur persetujuan editor.
 */

function generateSlug_(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function isFeaturedFlag_(val) {
  return val === true || val === 'true' || val === 'TRUE' || val === 1 || val === '1';
}

function unpinOtherFeaturedArticles_(excludeId) {
  var rows = readAllRows_('ARTICLES');
  rows.forEach(function (row) {
    if (String(row.id) !== String(excludeId) && isFeaturedFlag_(row.featured)) {
      updateRowById_('ARTICLES', row.id, { featured: false });
    }
  });
}

function hydrateArticle_(row) {
  if (!row) return row;
  var copy = Object.assign({}, row);
  if (copy.tagIdsJson && !Array.isArray(copy.tagIds)) {
    try {
      copy.tagIds = JSON.parse(copy.tagIdsJson);
    } catch (e) {
      copy.tagIds = [];
    }
  } else if (!Array.isArray(copy.tagIds)) {
    copy.tagIds = [];
  }
  copy.views = Number(copy.views || 0);
  copy.featured = isFeaturedFlag_(copy.featured);
  return copy;
}

function getArticles(token, publicOnly) {
  try {
    var rows = readAllRows_('ARTICLES').map(hydrateArticle_);
    if (publicOnly) {
      rows = rows.filter(function (a) { return a.status === 'Published'; });
    } else {
      requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR', 'PENULIS', 'GURU', 'SISWA']);
    }
    rows.sort(function (a, b) {
      return String(b.tanggalPublikasi || b.createdAt || '').localeCompare(String(a.tanggalPublikasi || a.createdAt || ''));
    });
    return ok_(rows);
  } catch (e) {
    return fail_(e);
  }
}

function incrementArticleViews(id) {
  try {
    var rows = readAllRows_('ARTICLES');
    var target = null;
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i].id) === String(id)) {
        target = rows[i];
        break;
      }
    }
    if (!target) return ok_(null);
    var nextViews = Number(target.views || 0) + 1;
    updateRowById_('ARTICLES', id, { views: nextViews });
    return ok_(null);
  } catch (e) {
    return fail_(e);
  }
}

function createArticle(token, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR', 'PENULIS', 'GURU']);
    var judul = sanitizeText_(requireNonEmpty_(payload && payload.judul, 'Judul berita'));
    var canPin = ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR'].indexOf(actor.role) !== -1;
    var status = (actor.role === 'PENULIS' || actor.role === 'GURU') && payload.status === 'Published'
      ? 'Menunggu persetujuan'
      : (payload && payload.status) || 'Draft';
    var slug = sanitizeText_((payload && payload.slug) || '') || generateSlug_(judul);
    var isFeatured = canPin ? isFeaturedFlag_(payload && payload.featured) : false;
    var newId = 'ART-' + Utilities.getUuid().slice(0, 8);

    if (isFeatured && status === 'Published') {
      unpinOtherFeaturedArticles_(newId);
    }

    var created = insertRow_('ARTICLES', {
      id: newId,
      judul: judul,
      slug: slug,
      subjudul: sanitizeText_((payload && payload.subjudul) || ''),
      tipe: (payload && payload.tipe) || 'Berita',
      categoryId: (payload && payload.categoryId) || '',
      tagIdsJson: JSON.stringify((payload && payload.tagIds) || []),
      gambarUtama: sanitizeMediaOrPdfUrl_(payload && payload.gambarUtama),
      isiBerita: sanitizeText_((payload && payload.isiBerita) || ''),
      penulisId: actor.id,
      penulisNama: sanitizeText_((payload && payload.penulisNama) || actor.nama),
      tanggalPublikasi: (payload && payload.tanggalPublikasi) || new Date().toISOString().slice(0, 10),
      metaTitle: sanitizeText_((payload && payload.metaTitle) || judul),
      metaDescription: sanitizeText_((payload && payload.metaDescription) || ''),
      status: status,
      views: 0,
      featured: isFeatured
    });
    logActivity_(actor, 'TAMBAH_ARTIKEL', 'Buletin', 'Membuat artikel: ' + judul);
    return ok_(hydrateArticle_(created), 'Artikel berhasil disimpan.');
  } catch (e) {
    return fail_(e);
  }
}

function updateArticle(token, id, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR', 'PENULIS', 'GURU']);
    var rows = readAllRows_('ARTICLES');
    var current = rows.filter(function (a) { return String(a.id) === String(id); })[0];
    if (!current) throw new Error('Artikel tidak ditemukan.');
    if ((actor.role === 'PENULIS' || actor.role === 'GURU') && String(current.penulisId) !== String(actor.id)) {
      throw new Error('Anda hanya dapat mengubah artikel milik Anda sendiri.');
    }

    var canPin = ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR'].indexOf(actor.role) !== -1;
    var patch = Object.assign({}, payload || {});
    if (patch.judul !== undefined) {
      patch.judul = sanitizeText_(patch.judul);
      if (!patch.slug) {
        patch.slug = generateSlug_(patch.judul);
      }
    }
    if (patch.subjudul !== undefined) patch.subjudul = sanitizeText_(patch.subjudul);
    if (patch.metaTitle !== undefined) patch.metaTitle = sanitizeText_(patch.metaTitle);
    if (patch.metaDescription !== undefined) patch.metaDescription = sanitizeText_(patch.metaDescription);
    if (patch.isiBerita !== undefined) patch.isiBerita = sanitizeText_(patch.isiBerita);
    if (patch.gambarUtama !== undefined) patch.gambarUtama = sanitizeMediaOrPdfUrl_(patch.gambarUtama);
    if (Array.isArray(patch.tagIds)) {
      patch.tagIdsJson = JSON.stringify(patch.tagIds);
      delete patch.tagIds;
    }
    if ((actor.role === 'PENULIS' || actor.role === 'GURU') && patch.status === 'Published') {
      patch.status = 'Menunggu persetujuan';
    }
    if (!canPin) {
      delete patch.featured;
    } else if (patch.featured !== undefined) {
      patch.featured = isFeaturedFlag_(patch.featured);
    }

    var resultingStatus = patch.status !== undefined ? patch.status : current.status;
    var resultingFeatured = patch.featured !== undefined ? patch.featured : isFeaturedFlag_(current.featured);
    if (resultingFeatured && resultingStatus === 'Published') {
      unpinOtherFeaturedArticles_(id);
    }

    var updated = updateRowById_('ARTICLES', id, patch);
    logActivity_(actor, 'UBAH_ARTIKEL', 'Buletin', 'Memperbarui artikel ID ' + id);
    return ok_(hydrateArticle_(updated), 'Artikel berhasil diperbarui.');
  } catch (e) {
    return fail_(e);
  }
}

function publishArticle(token, id, nextStatus, catatanEditor) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR']);
    var rows = readAllRows_('ARTICLES');
    var current = rows.filter(function (a) { return String(a.id) === String(id); })[0];
    if (!current) throw new Error('Artikel tidak ditemukan.');
    if (nextStatus === 'Published' && isFeaturedFlag_(current.featured)) {
      unpinOtherFeaturedArticles_(id);
    }
    var updated = updateRowById_('ARTICLES', id, {
      status: nextStatus,
      editorId: actor.id,
      catatanEditor: sanitizeText_(catatanEditor || '')
    });
    logActivity_(actor, 'PERSETUJUAN_ARTIKEL', 'Buletin', 'Artikel ' + id + ' -> ' + nextStatus);
    return ok_(hydrateArticle_(updated), 'Status artikel diperbarui ke ' + nextStatus + '.');
  } catch (e) {
    return fail_(e);
  }
}

function deleteArticle(token, id) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR']);
    var rows = readAllRows_('ARTICLES');
    var target = rows.filter(function (a) { return String(a.id) === String(id); })[0];
    if (!target) throw new Error('Artikel tidak ditemukan.');
    deleteRowById_('ARTICLES', id);
    readAllRows_('COMMENTS').forEach(function (c) {
      if (String(c.articleId) === String(id)) deleteRowById_('COMMENTS', c.id);
    });
    readAllRows_('ARTICLE_TAGS').forEach(function (at) {
      if (String(at.articleId) === String(id)) deleteRowById_('ARTICLE_TAGS', at.id);
    });
    logActivity_(actor, 'HAPUS_ARTIKEL', 'Buletin', 'Menghapus artikel "' + target.judul + '".');
    return ok_(null, 'Artikel dihapus.');
  } catch (e) {
    return fail_(e);
  }
}

function addComment(token, articleId, isi, authorName) {
  try {
    var clean = sanitizeText_(requireNonEmpty_(isi, 'Komentar'));
    var sess = getSession_(token);
    var actor = sess ? sess.user : null;
    insertRow_('COMMENTS', {
      id: 'CMT-' + Utilities.getUuid().slice(0, 8),
      articleId: articleId,
      authorName: actor ? actor.nama : (sanitizeText_(authorName) || 'Pengunjung Portal'),
      authorRole: actor ? actor.role : 'Publik',
      isi: clean,
      status: 'Approved'
    });
    return ok_(null, 'Komentar berhasil ditambahkan.');
  } catch (e) {
    return fail_(e);
  }
}

function getCategories() {
  try {
    return ok_(readAllRows_('CATEGORIES'));
  } catch (e) {
    return fail_(e);
  }
}

function createCategory(token, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR']);
    var nama = sanitizeText_(requireNonEmpty_(payload && payload.nama, 'Nama kategori'));
    var deskripsi = sanitizeText_((payload && payload.deskripsi) || '');
    var created = insertRow_('CATEGORIES', {
      id: 'CAT-' + Utilities.getUuid().slice(0, 8),
      nama: nama,
      slug: generateSlug_(nama),
      deskripsi: deskripsi,
      status: 'Active'
    });
    logActivity_(actor, 'TAMBAH_KATEGORI', 'Buletin', 'Menambah kategori: ' + nama);
    return ok_(created, 'Kategori berhasil ditambahkan.');
  } catch (e) {
    return fail_(e);
  }
}

function deleteCategory(token, id) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN']);
    deleteRowById_('CATEGORIES', id);
    logActivity_(actor, 'HAPUS_KATEGORI', 'Buletin', 'Menghapus kategori ID ' + id);
    return ok_(null, 'Kategori berhasil dihapus.');
  } catch (e) {
    return fail_(e);
  }
}

function getTags() {
  try {
    return ok_(readAllRows_('TAGS'));
  } catch (e) {
    return fail_(e);
  }
}

var ANNOUNCEMENT_MANAGE_ROLES_ = ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR', 'ADMIN_BKK'];
var VALID_ANNOUNCEMENT_PRIORITY_ = ['Normal', 'Penting', 'Mendesak'];
var VALID_ANNOUNCEMENT_STATUS_ = ['Published', 'Draft', 'Archived'];

function sanitizeMediaOrPdfUrl_(url) {
  var raw = String(url || '').trim();
  if (!raw) return '';
  var lower = raw.toLowerCase();
  if (
    lower.indexOf('https://') === 0 ||
    lower.indexOf('http://') === 0 ||
    raw.indexOf('/') === 0 ||
    /^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,/i.test(raw) ||
    /^data:video\/(mp4|webm|ogg|quicktime);base64,/i.test(raw) ||
    /^data:application\/pdf;base64,/i.test(raw)
  ) {
    return raw;
  }
  return '';
}

function sanitizeAnnouncementUrl_(url) {
  return sanitizeMediaOrPdfUrl_(url);
}

function getAnnouncements(token, publicOnly) {
  try {
    var rows = readAllRows_('ANNOUNCEMENTS');
    if (publicOnly) {
      rows = rows.filter(function (a) { return a.status === 'Published'; });
    } else {
      var actor = requireAuth_(token);
      if (ANNOUNCEMENT_MANAGE_ROLES_.indexOf(actor.role) === -1) {
        rows = rows.filter(function (a) { return a.status === 'Published'; });
      }
    }
    rows.sort(function (a, b) {
      return String(b.createdAt || b.tanggalMulai || '').localeCompare(String(a.createdAt || a.tanggalMulai || ''));
    });
    return ok_(rows);
  } catch (e) {
    return fail_(e);
  }
}

function createAnnouncement(token, payload) {
  try {
    var actor = requireAuth_(token, ANNOUNCEMENT_MANAGE_ROLES_);
    var judul = sanitizeText_(requireNonEmpty_(payload && payload.judul, 'Judul pengumuman'));
    var isi = sanitizeText_(requireNonEmpty_(payload && payload.isi, 'Isi pengumuman'));
    var prioritas = (payload && VALID_ANNOUNCEMENT_PRIORITY_.indexOf(payload.prioritas) !== -1)
      ? payload.prioritas
      : 'Penting';
    var status = (payload && VALID_ANNOUNCEMENT_STATUS_.indexOf(payload.status) !== -1)
      ? payload.status
      : 'Published';
    var tanggalMulai = sanitizeText_((payload && payload.tanggalMulai) || new Date().toISOString().slice(0, 10));
    var tanggalSelesai = sanitizeText_((payload && payload.tanggalSelesai) || tanggalMulai);
    if (tanggalMulai && tanggalSelesai && tanggalSelesai < tanggalMulai) {
      throw new Error('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
    }

    var created = insertRow_('ANNOUNCEMENTS', {
      id: 'ANN-' + Utilities.getUuid().slice(0, 8),
      judul: judul,
      isi: isi,
      prioritas: prioritas,
      tanggalMulai: tanggalMulai,
      tanggalSelesai: tanggalSelesai,
      lampiranUrl: sanitizeAnnouncementUrl_(payload && payload.lampiranUrl),
      lampiranNama: sanitizeText_((payload && payload.lampiranNama) || ''),
      authorName: actor.nama || 'Admin',
      status: status
    });
    logActivity_(actor, 'TAMBAH_PENGUMUMAN', 'Buletin', 'Menerbitkan pengumuman "' + judul + '" (' + status + ').');
    return ok_(created, 'Pengumuman berhasil disimpan.');
  } catch (e) {
    return fail_(e);
  }
}

function updateAnnouncement(token, id, payload) {
  try {
    var actor = requireAuth_(token, ANNOUNCEMENT_MANAGE_ROLES_);
    var rows = readAllRows_('ANNOUNCEMENTS');
    var current = null;
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i].id) === String(id)) {
        current = rows[i];
        break;
      }
    }
    if (!current) throw new Error('Pengumuman tidak ditemukan.');

    var nextJudul = (payload && payload.judul !== undefined)
      ? sanitizeText_(requireNonEmpty_(payload.judul, 'Judul pengumuman'))
      : current.judul;
    var nextIsi = (payload && payload.isi !== undefined)
      ? sanitizeText_(requireNonEmpty_(payload.isi, 'Isi pengumuman'))
      : current.isi;
    var nextPrioritas = (payload && payload.prioritas && VALID_ANNOUNCEMENT_PRIORITY_.indexOf(payload.prioritas) !== -1)
      ? payload.prioritas
      : current.prioritas;
    var nextStatus = (payload && payload.status && VALID_ANNOUNCEMENT_STATUS_.indexOf(payload.status) !== -1)
      ? payload.status
      : current.status;
    var nextMulai = (payload && payload.tanggalMulai !== undefined) ? sanitizeText_(payload.tanggalMulai) : current.tanggalMulai;
    var nextSelesai = (payload && payload.tanggalSelesai !== undefined) ? sanitizeText_(payload.tanggalSelesai) : current.tanggalSelesai;
    if (nextMulai && nextSelesai && nextSelesai < nextMulai) {
      throw new Error('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
    }

    var updated = updateRowById_('ANNOUNCEMENTS', id, {
      judul: nextJudul,
      isi: nextIsi,
      prioritas: nextPrioritas,
      status: nextStatus,
      tanggalMulai: nextMulai,
      tanggalSelesai: nextSelesai,
      lampiranUrl: (payload && payload.lampiranUrl !== undefined)
        ? sanitizeAnnouncementUrl_(payload.lampiranUrl)
        : current.lampiranUrl,
      lampiranNama: (payload && payload.lampiranNama !== undefined)
        ? sanitizeText_(payload.lampiranNama)
        : current.lampiranNama
    });
    logActivity_(actor, 'UBAH_PENGUMUMAN', 'Buletin', 'Memperbarui pengumuman "' + nextJudul + '" (' + nextStatus + ').');
    return ok_(updated, 'Pengumuman berhasil diperbarui.');
  } catch (e) {
    return fail_(e);
  }
}

function deleteAnnouncement(token, id) {
  try {
    var actor = requireAuth_(token, ANNOUNCEMENT_MANAGE_ROLES_);
    var rows = readAllRows_('ANNOUNCEMENTS');
    var target = null;
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i].id) === String(id)) {
        target = rows[i];
        break;
      }
    }
    if (!target) throw new Error('Pengumuman tidak ditemukan.');
    deleteRowById_('ANNOUNCEMENTS', id);
    logActivity_(actor, 'HAPUS_PENGUMUMAN', 'Buletin', 'Menghapus pengumuman "' + target.judul + '".');
    return ok_(null, 'Pengumuman berhasil dihapus.');
  } catch (e) {
    return fail_(e);
  }
}

function getGalleries(token, publicOnly) {
  try {
    var rows = readAllRows_('GALLERIES');
    if (publicOnly) {
      rows = rows.filter(function (g) { return g.status === 'Published'; });
    } else {
      requireAuth_(token);
    }
    return ok_(rows);
  } catch (e) {
    return fail_(e);
  }
}

function createGallery(token, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN']);
    var judul = sanitizeText_(requireNonEmpty_(payload && payload.judul, 'Judul galeri'));
    var created = insertRow_('GALLERIES', {
      id: 'GAL-' + Utilities.getUuid().slice(0, 8),
      judul: judul,
      tipe: (payload && payload.tipe) || 'Foto',
      deskripsi: sanitizeText_((payload && payload.deskripsi) || ''),
      tanggal: sanitizeText_((payload && payload.tanggal) || new Date().toISOString().slice(0, 10)),
      coverUrl: sanitizeMediaOrPdfUrl_(payload && payload.coverUrl),
      videoUrl: sanitizeMediaOrPdfUrl_(payload && payload.videoUrl),
      pdfUrl: sanitizeMediaOrPdfUrl_(payload && payload.pdfUrl),
      pdfFileName: sanitizeText_((payload && payload.pdfFileName) || ''),
      edisi: sanitizeText_((payload && payload.edisi) || ''),
      status: (payload && payload.status === 'Draft') ? 'Draft' : 'Published'
    });
    logActivity_(actor, 'TAMBAH_GALERI', 'Buletin', 'Menambahkan galeri "' + judul + '".');
    return ok_(created, 'Item galeri berhasil disimpan.');
  } catch (e) {
    return fail_(e);
  }
}

function updateGallery(token, id, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN']);
    var rows = readAllRows_('GALLERIES');
    var current = rows.filter(function (g) { return String(g.id) === String(id); })[0];
    if (!current) throw new Error('Item galeri tidak ditemukan.');
    var nextJudul = (payload && payload.judul !== undefined)
      ? sanitizeText_(requireNonEmpty_(payload.judul, 'Judul galeri'))
      : current.judul;
    var updated = updateRowById_('GALLERIES', id, {
      judul: nextJudul,
      tipe: (payload && payload.tipe) || current.tipe,
      deskripsi: (payload && payload.deskripsi !== undefined) ? sanitizeText_(payload.deskripsi) : current.deskripsi,
      tanggal: (payload && payload.tanggal !== undefined) ? sanitizeText_(payload.tanggal) : current.tanggal,
      coverUrl: (payload && payload.coverUrl !== undefined) ? sanitizeMediaOrPdfUrl_(payload.coverUrl) : current.coverUrl,
      videoUrl: (payload && payload.videoUrl !== undefined) ? sanitizeMediaOrPdfUrl_(payload.videoUrl) : current.videoUrl,
      pdfUrl: (payload && payload.pdfUrl !== undefined) ? sanitizeMediaOrPdfUrl_(payload.pdfUrl) : current.pdfUrl,
      pdfFileName: (payload && payload.pdfFileName !== undefined) ? sanitizeText_(payload.pdfFileName) : current.pdfFileName,
      edisi: (payload && payload.edisi !== undefined) ? sanitizeText_(payload.edisi) : current.edisi,
      status: (payload && (payload.status === 'Draft' || payload.status === 'Published')) ? payload.status : current.status
    });
    logActivity_(actor, 'UBAH_GALERI', 'Buletin', 'Memperbarui galeri "' + nextJudul + '".');
    return ok_(updated, 'Item galeri berhasil diperbarui.');
  } catch (e) {
    return fail_(e);
  }
}

function deleteGallery(token, id) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN']);
    var rows = readAllRows_('GALLERIES');
    var target = rows.filter(function (g) { return String(g.id) === String(id); })[0];
    if (!target) throw new Error('Item galeri tidak ditemukan.');
    deleteRowById_('GALLERIES', id);
    logActivity_(actor, 'HAPUS_GALERI', 'Buletin', 'Menghapus galeri "' + target.judul + '".');
    return ok_(null, 'Item galeri berhasil dihapus.');
  } catch (e) {
    return fail_(e);
  }
}

function stripHtmlForShare_(html) {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractFirstImageUrlFromHtml_(html) {
  var raw = String(html || '');
  var match = raw.match(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
  if (!match) return '';
  return sanitizeMediaOrPdfUrl_(match[1] || match[2] || match[3] || '');
}

function extractDriveFileIdFromUrl_(rawUrl) {
  var item = String(rawUrl || '').trim();
  if (!item) return '';
  var m =
    item.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
    item.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i) ||
    item.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i);
  return m && m[1] ? m[1] : '';
}

function findPublishedArticleBySlug_(slug) {
  var rawSlug = String(slug || '').trim();
  if (!rawSlug) return null;
  var decodedSlug = rawSlug;
  try {
    decodedSlug = decodeURIComponent(rawSlug).trim();
  } catch (e) {
    decodedSlug = rawSlug;
  }
  var targetLower = decodedSlug.toLowerCase();
  var rows = readAllRows_('ARTICLES').map(hydrateArticle_).filter(function (a) {
    return a.status === 'Published';
  });

  var exact = rows.filter(function (a) {
    return String(a.slug || '').trim() === decodedSlug || String(a.slug || '').trim() === rawSlug;
  })[0];
  if (exact) return exact;

  var ciMatch = rows.filter(function (a) {
    return String(a.slug || '').trim().toLowerCase() === targetLower;
  })[0];
  if (ciMatch) return ciMatch;

  var byTitleOrId = rows.filter(function (a) {
    return generateSlug_(a.judul) === targetLower || String(a.id || '').trim() === decodedSlug;
  })[0];
  return byTitleOrId || null;
}

function getPublicArticleShareData(slug) {
  try {
    var schoolRes = typeof getSchoolSettings === 'function' ? getSchoolSettings() : null;
    var school = schoolRes && schoolRes.success ? schoolRes.data : null;
    var found = slug ? findPublishedArticleBySlug_(slug) : null;
    var articleData = null;
    if (found) {
      articleData = {
        id: found.id,
        judul: found.judul,
        slug: found.slug,
        subjudul: found.subjudul || '',
        gambarUtama: found.gambarUtama || '',
        firstBodyImageUrl: extractFirstImageUrlFromHtml_(found.isiBerita || ''),
        metaTitle: found.metaTitle || '',
        metaDescription: found.metaDescription || '',
        isiSnippet: stripHtmlForShare_(found.isiBerita || '').slice(0, 220),
        tanggalPublikasi: found.tanggalPublikasi || '',
        createdAt: found.createdAt || '',
        penulisNama: found.penulisNama || ''
      };
    }
    return ok_({ school: school, article: articleData });
  } catch (e) {
    return fail_(e);
  }
}

function getPublicArticleShareImage(slug) {
  try {
    var found = slug ? findPublishedArticleBySlug_(slug) : null;
    var schoolRes = typeof getSchoolSettings === 'function' ? getSchoolSettings() : null;
    var school = schoolRes && schoolRes.success ? schoolRes.data : null;

    var candidates = [];
    if (found) {
      if (found.gambarUtama) candidates.push(String(found.gambarUtama).trim());
      var bodyImg = extractFirstImageUrlFromHtml_(found.isiBerita || '');
      if (bodyImg) candidates.push(bodyImg);
    }
    if (school && school.logoUrl) candidates.push(String(school.logoUrl).trim());

    var mediaRows = null;
    for (var i = 0; i < candidates.length; i++) {
      var candidate = candidates[i];
      if (!candidate) continue;

      var dataMatch = candidate.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i);
      if (dataMatch) {
        return ok_({ mimeType: dataMatch[1], base64: dataMatch[2] });
      }

      var fileId = extractDriveFileIdFromUrl_(candidate);
      if (fileId) {
        if (!mediaRows) {
          mediaRows = readAllRows_('MEDIA_FILES');
        }
        var meta = mediaRows.filter(function (m) {
          return String(m.url || '').indexOf(fileId) !== -1;
        })[0];
        if (meta && (meta.isPrivate === true || meta.isPrivate === 'true' || CONFIG.PRIVATE_FOLDERS.indexOf(String(meta.folder || '')) !== -1)) {
          continue;
        }
        try {
          var file = DriveApp.getFileById(fileId);
          var blob = file.getBlob();
          var contentType = String(blob.getContentType() || '').toLowerCase();
          var bytes = blob.getBytes();
          if (contentType.indexOf('image/') === 0 && bytes && bytes.length > 0 && bytes.length <= 4 * 1024 * 1024) {
            return ok_({
              mimeType: contentType.split(';')[0].trim(),
              base64: Utilities.base64Encode(bytes)
            });
          }
        } catch (driveErr) {
          // Lanjut ke kandidat berikutnya jika DriveApp gagal membaca file
        }
      }
    }
    return ok_(null);
  } catch (e) {
    return fail_(e);
  }
}

