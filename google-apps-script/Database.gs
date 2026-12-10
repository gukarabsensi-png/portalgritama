/**
 * Database.gs
 * Abstraksi CRUD Spreadsheet dengan UUID Primary Key (bukan nomor baris) dan LockService.
 */

var SHEET_SCHEMAS = {
  USERS: ['id', 'nama', 'email', 'passwordHash', 'salt', 'role', 'status', 'avatarUrl', 'alumniId', 'companyId', 'failedAttempts', 'lockedUntil', 'createdAt', 'updatedAt'],
  ROLES: ['id', 'code', 'nama', 'deskripsi', 'permissionsJson', 'createdAt', 'updatedAt'],
  USER_ROLES: ['id', 'userId', 'roleCode', 'createdAt', 'updatedAt'],
  SCHOOL_SETTINGS: ['id', 'namaSekolah', 'headline', 'heroHeadline', 'heroTagline', 'npsn', 'logoUrl', 'bannerUrl', 'alamat', 'email', 'telepon', 'website', 'kepalaSekolah', 'wakaHubinmas', 'kepalaBkk', 'pengelolaBuletin', 'visi', 'misiJson', 'kompetensiJurusanJson', 'warnaIdentitas', 'warnaAksenBkk', 'warnaAksenInfo', 'tagline', 'bkkAutoApproveCompanyJobs', 'bkkContactEmail', 'bkkContactWhatsapp', 'tracerActivePeriod', 'tracerAllowEdit', 'socialMediaJson', 'createdAt', 'updatedAt'],
  ARTICLES: ['id', 'judul', 'slug', 'subjudul', 'tipe', 'categoryId', 'tagIdsJson', 'gambarUtama', 'isiBerita', 'penulisId', 'penulisNama', 'editorId', 'tanggalPublikasi', 'metaTitle', 'metaDescription', 'status', 'catatanEditor', 'views', 'featured', 'createdAt', 'updatedAt'],
  CATEGORIES: ['id', 'nama', 'slug', 'deskripsi', 'status', 'createdAt', 'updatedAt'],
  TAGS: ['id', 'nama', 'slug', 'createdAt', 'updatedAt'],
  ARTICLE_TAGS: ['id', 'articleId', 'tagId', 'createdAt', 'updatedAt'],
  ANNOUNCEMENTS: ['id', 'judul', 'isi', 'prioritas', 'tanggalMulai', 'tanggalSelesai', 'lampiranUrl', 'lampiranNama', 'authorName', 'status', 'createdAt', 'updatedAt'],
  GALLERIES: ['id', 'judul', 'tipe', 'deskripsi', 'tanggal', 'coverUrl', 'videoUrl', 'pdfUrl', 'pdfFileName', 'edisi', 'status', 'createdAt', 'updatedAt'],
  GALLERY_PHOTOS: ['id', 'galleryId', 'imageUrl', 'caption', 'createdAt', 'updatedAt'],
  PAGES: ['id', 'slug', 'judul', 'konten', 'status', 'createdAt', 'updatedAt'],
  COMMENTS: ['id', 'articleId', 'authorName', 'authorRole', 'isi', 'status', 'createdAt', 'updatedAt'],
  COMPANIES: ['id', 'namaPerusahaan', 'bidangUsaha', 'alamat', 'website', 'logoUrl', 'namaHrd', 'emailHrd', 'nomorWhatsapp', 'statusKemitraan', 'deskripsi', 'createdAt', 'updatedAt'],
  JOB_VACANCIES: ['id', 'companyId', 'namaPerusahaan', 'logoUrl', 'posisi', 'categoryId', 'kategoriNama', 'deskripsi', 'kualifikasi', 'persyaratan', 'jurusanDibutuhkanJson', 'lokasiKerja', 'jenisPekerjaan', 'gajiOpsional', 'tanggalPublikasi', 'batasAkhir', 'linkPendaftaran', 'kontakHrd', 'status', 'catatanVerifikasi', 'kuota', 'createdAt', 'updatedAt'],
  JOB_APPLICATIONS: ['id', 'jobId', 'alumniId', 'alumniNama', 'alumniNisn', 'alumniJurusan', 'alumniTahunLulus', 'posisiDilamar', 'namaPerusahaan', 'cvUrl', 'cvFileName', 'suratLamaran', 'tanggalPendaftaran', 'statusSeleksi', 'catatanAdmin', 'buktiPenyaluran', 'penyaluranTerverifikasi', 'alumniEmail', 'alumniWhatsapp', 'alumniAlamat', 'alumniKeahlianJson', 'attachedCertificatesJson', 'createdAt', 'updatedAt'],
  ALUMNI: ['id', 'userId', 'namaLengkap', 'nisn', 'nis', 'tahunLulus', 'jurusan', 'jenisKelamin', 'tempatLahir', 'tanggalLahir', 'email', 'nomorWhatsapp', 'alamat', 'fotoProfil', 'keahlianJson', 'cvUrl', 'cvFileName', 'sertifikatListJson', 'verifikasiStatus', 'catatanVerifikasi', 'statusPekerjaanSaatIni', 'perusahaanSaatIni', 'companyIdSaatIni', 'jabatanSaatIni', 'sedangMencariKerja', 'sumberVerifikasi', 'tanggalVerifikasiStatus', 'statusRiwayatJson', 'createdAt', 'updatedAt'],
  ALUMNI_EDUCATION: ['id', 'alumniId', 'jenjang', 'institusi', 'programStudi', 'tahunMasuk', 'tahunLulus', 'masihAktif', 'createdAt', 'updatedAt'],
  ALUMNI_EMPLOYMENT: ['id', 'alumniId', 'companyId', 'namaPerusahaan', 'jabatan', 'bidangPekerjaan', 'lokasiKerja', 'tahunMulai', 'tahunSelesai', 'masihBekerja', 'sumberData', 'createdAt', 'updatedAt'],
  TRACER_STUDY: ['id', 'alumniId', 'alumniNama', 'tahunLulus', 'kompetensiKeahlian', 'periode', 'statusPengisian', 'statusSetelahLulus', 'tahunMulaiBekerja', 'waktuTungguBulan', 'namaPerusahaan', 'companyId', 'jabatan', 'bidangPekerjaan', 'lokasiKerja', 'kesesuaianJurusan', 'namaPerguruanTinggi', 'programStudi', 'jenisUsaha', 'pengalamanPelatihan', 'sertifikasiKompetensi', 'saranUntukSekolah', 'submittedAt', 'editHistoryJson', 'createdAt', 'updatedAt'],
  CAREER_EVENTS: ['id', 'judul', 'jenis', 'tanggal', 'waktu', 'lokasi', 'perusahaanPesertaIdsJson', 'deskripsi', 'kuota', 'dokumentasiUrl', 'laporanRingkas', 'status', 'createdAt', 'updatedAt'],
  EVENT_REGISTRATIONS: ['id', 'eventId', 'alumniId', 'namaPeserta', 'email', 'nomorWhatsapp', 'statusHadir', 'createdAt', 'updatedAt'],
  RECRUITMENT_SCHEDULES: ['id', 'jobId', 'companyId', 'namaPerusahaan', 'posisi', 'tahap', 'tanggal', 'waktu', 'lokasi', 'pic', 'status', 'createdAt', 'updatedAt'],
  JOB_CATEGORIES: ['id', 'nama', 'deskripsi', 'createdAt', 'updatedAt'],
  ACTIVITY_LOGS: ['id', 'userId', 'userName', 'userRole', 'aksi', 'modul', 'detail', 'createdAt', 'updatedAt'],
  NOTIFICATIONS: ['id', 'targetUserId', 'targetRole', 'judul', 'pesan', 'dibaca', 'link', 'createdAt', 'updatedAt'],
  MEDIA_FILES: ['id', 'namaFile', 'folder', 'mimeType', 'ukuranBytes', 'url', 'pemilikUserId', 'isPrivate', 'createdAt', 'updatedAt'],
  SETTINGS: ['id', 'key', 'value', 'kategori', 'deskripsi', 'createdAt', 'updatedAt']
};

var EXEC_SS_ = null;
var EXEC_SHEET_MAP_ = {};
var EXEC_SCHEMA_VERIFIED_ = {};
var EXEC_SHEET_HEADERS_ = {};
var EXEC_ROW_CACHE_ = {};

var CACHE_TTL_SECONDS_ = 300;
var CACHE_CHUNK_CHARS_ = 75000;
var CACHE_MAX_CHUNKS_ = 8;

var TEXT_COLUMNS_MAP_ = {
  nisn: true,
  nis: true,
  alumniNisn: true,
  nomorWhatsapp: true,
  alumniWhatsapp: true,
  npsn: true,
  telepon: true,
  bkkContactWhatsapp: true,
  periode: true,
  kontakHrd: true,
  tanggalLahir: true,
  tanggalPublikasi: true,
  batasAkhir: true,
  tanggalMulai: true,
  tanggalSelesai: true,
  tanggal: true,
  waktu: true
};

var DATE_ONLY_COLUMNS_MAP_ = {
  tanggalLahir: true,
  tanggalPublikasi: true,
  batasAkhir: true,
  tanggalMulai: true,
  tanggalSelesai: true,
  tanggal: true,
  tanggalPendaftaran: true,
  tanggalVerifikasiStatus: true
};

function formatTextColumns_(sheet, headers, startRow, numRows) {
  if (!sheet || typeof sheet.getRange !== 'function' || !numRows || numRows <= 0) return;
  try {
    for (var col = 0; col < headers.length; col++) {
      var h = headers[col];
      if (h && TEXT_COLUMNS_MAP_[h]) {
        sheet.getRange(startRow, col + 1, numRows, 1).setNumberFormat('@');
      }
    }
  } catch (e) {
    // Abaikan jika API format sementara tidak tersedia
  }
}

function normalizeSheetCellValue_(header, val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    if (DATE_ONLY_COLUMNS_MAP_[header]) {
      try {
        if (typeof Utilities !== 'undefined' && typeof Session !== 'undefined') {
          return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
        }
      } catch (e) {}
      return val.toISOString().slice(0, 10);
    }
    return val.toISOString();
  }
  return val;
}

var PUBLIC_SNAP_SHEETS_ = {
  SCHOOL_SETTINGS: true,
  ARTICLES: true,
  CATEGORIES: true,
  TAGS: true,
  ARTICLE_TAGS: true,
  ANNOUNCEMENTS: true,
  GALLERIES: true,
  GALLERY_PHOTOS: true,
  PAGES: true,
  COMMENTS: true,
  COMPANIES: true,
  JOB_VACANCIES: true,
  CAREER_EVENTS: true,
  RECRUITMENT_SCHEDULES: true,
  JOB_CATEGORIES: true
};

function cloneRowsArray_(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.map(function (r) {
    return Object.assign({}, r);
  });
}

function getCachedChunkedJson_(cacheKeyPrefix) {
  try {
    var cache = CacheService.getScriptCache();
    var metaRaw = cache.get(cacheKeyPrefix + '_META');
    if (!metaRaw) return null;
    var meta = JSON.parse(metaRaw);
    if (!meta || !meta.chunks || meta.chunks <= 0) return null;
    if (meta.chunks === 1 && meta.inline !== undefined) {
      return JSON.parse(meta.inline);
    }
    var keys = [];
    for (var i = 0; i < meta.chunks; i++) {
      keys.push(cacheKeyPrefix + '_C_' + i);
    }
    var map = cache.getAll(keys);
    var combined = '';
    for (var j = 0; j < keys.length; j++) {
      if (map[keys[j]] === undefined || map[keys[j]] === null) {
        return null;
      }
      combined += map[keys[j]];
    }
    return JSON.parse(combined);
  } catch (e) {
    return null;
  }
}

function putCachedChunkedJson_(cacheKeyPrefix, data, ttlSeconds) {
  try {
    var ttl = ttlSeconds || CACHE_TTL_SECONDS_;
    var json = JSON.stringify(data);
    var cache = CacheService.getScriptCache();
    if (json.length <= CACHE_CHUNK_CHARS_) {
      cache.put(cacheKeyPrefix + '_META', JSON.stringify({ chunks: 1, inline: json }), ttl);
      return true;
    }
    var numChunks = Math.ceil(json.length / CACHE_CHUNK_CHARS_);
    if (numChunks > CACHE_MAX_CHUNKS_) {
      return false;
    }
    var payload = {};
    for (var i = 0; i < numChunks; i++) {
      payload[cacheKeyPrefix + '_C_' + i] = json.slice(i * CACHE_CHUNK_CHARS_, (i + 1) * CACHE_CHUNK_CHARS_);
    }
    payload[cacheKeyPrefix + '_META'] = JSON.stringify({ chunks: numChunks });
    cache.putAll(payload, ttl);
    return true;
  } catch (e) {
    return false;
  }
}

function invalidateSheetCache_(sheetName) {
  if (sheetName) {
    delete EXEC_ROW_CACHE_[sheetName];
  } else {
    EXEC_ROW_CACHE_ = {};
  }
  try {
    var cache = CacheService.getScriptCache();
    var keysToRemove = [];
    if (sheetName) {
      keysToRemove.push('SH_' + sheetName + '_V1_META', 'SH_' + sheetName + '_V2_META');
      if (sheetName === 'SCHOOL_SETTINGS') {
        keysToRemove.push('CFG_SCHOOL_SETTINGS_V1', 'CFG_SCHOOL_SETTINGS_V2');
      }
      if (PUBLIC_SNAP_SHEETS_[sheetName]) {
        keysToRemove.push('PUB_SNAP_V1_META', 'PUB_SNAP_V2_META');
      }
      if (sheetName === 'ALUMNI' || sheetName === 'TRACER_STUDY' || sheetName === 'COMPANIES') {
        keysToRemove.push('TRACER_STATS_ALL_V1', 'TRACER_STATS_ALL_V2');
      }
    } else {
      Object.keys(SHEET_SCHEMAS).forEach(function (sName) {
        keysToRemove.push('SH_' + sName + '_V1_META', 'SH_' + sName + '_V2_META');
      });
      keysToRemove.push(
        'CFG_SCHOOL_SETTINGS_V1',
        'CFG_SCHOOL_SETTINGS_V2',
        'CFG_SCHOOL_SETTINGS_V3',
        'PUB_SNAP_V1_META',
        'PUB_SNAP_V2_META',
        'TRACER_STATS_ALL_V1',
        'TRACER_STATS_ALL_V2'
      );
    }
    if (keysToRemove.length > 0) {
      cache.removeAll(keysToRemove);
    }
  } catch (e) {
    // Abaikan kegagalan cache agar penulisan database tetap sukses
  }
}

function getSpreadsheet_() {
  if (EXEC_SS_) return EXEC_SS_;
  var ssId = getScriptConfig_('SPREADSHEET_ID', '');
  if (ssId) {
    EXEC_SS_ = SpreadsheetApp.openById(ssId);
    return EXEC_SS_;
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    setScriptConfig_('SPREADSHEET_ID', active.getId());
    EXEC_SS_ = active;
    return EXEC_SS_;
  }
  var created = SpreadsheetApp.create('DB_Integrated_School_Portal');
  setScriptConfig_('SPREADSHEET_ID', created.getId());
  EXEC_SS_ = created;
  return EXEC_SS_;
}

function getOrCreateSheet_(sheetName) {
  if (EXEC_SHEET_MAP_[sheetName] && EXEC_SCHEMA_VERIFIED_[sheetName]) {
    return EXEC_SHEET_MAP_[sheetName];
  }
  var ss = getSpreadsheet_();
  var sheet = EXEC_SHEET_MAP_[sheetName] || ss.getSheetByName(sheetName);
  var headers = SHEET_SCHEMAS[sheetName] || [];
  var liveHeaders = null;
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    if (headers.length > 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
    liveHeaders = headers.slice();
  } else if (headers.length > 0) {
    var lastCol = sheet.getLastColumn();
    var currentHeaders = lastCol > 0
      ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h || '').trim(); })
      : [];
    if (lastCol === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
      sheet.setFrozenRows(1);
      liveHeaders = headers.slice();
    } else {
      var missing = [];
      for (var i = 0; i < headers.length; i++) {
        if (currentHeaders.indexOf(headers[i]) === -1) {
          missing.push(headers[i]);
        }
      }
      if (missing.length > 0) {
        sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
        liveHeaders = currentHeaders.concat(missing);
      } else {
        liveHeaders = currentHeaders;
      }
    }
  }
  EXEC_SHEET_MAP_[sheetName] = sheet;
  EXEC_SCHEMA_VERIFIED_[sheetName] = true;
  if (liveHeaders) {
    EXEC_SHEET_HEADERS_[sheetName] = liveHeaders;
  }
  return sheet;
}

function getSheetHeaders_(sheet, sheetName) {
  if (EXEC_SHEET_HEADERS_[sheetName] && EXEC_SHEET_HEADERS_[sheetName].length > 0) {
    return EXEC_SHEET_HEADERS_[sheetName];
  }
  var lastCol = sheet.getLastColumn();
  if (lastCol > 0) {
    var row1 = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h || '').trim(); });
    EXEC_SHEET_HEADERS_[sheetName] = row1;
    return row1;
  }
  var fallback = (SHEET_SCHEMAS[sheetName] || []).slice();
  EXEC_SHEET_HEADERS_[sheetName] = fallback;
  return fallback;
}

function readAllRows_(sheetName) {
  if (EXEC_ROW_CACHE_[sheetName]) {
    return cloneRowsArray_(EXEC_ROW_CACHE_[sheetName]);
  }
  var cachedRows = getCachedChunkedJson_('SH_' + sheetName + '_V2');
  if (Array.isArray(cachedRows)) {
    EXEC_ROW_CACHE_[sheetName] = cachedRows;
    return cloneRowsArray_(cachedRows);
  }

  var sheet = getOrCreateSheet_(sheetName);
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) {
    EXEC_ROW_CACHE_[sheetName] = [];
    putCachedChunkedJson_('SH_' + sheetName + '_V2', [], CACHE_TTL_SECONDS_);
    return [];
  }
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  EXEC_SHEET_HEADERS_[sheetName] = headers;
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var rowObj = {};
    for (var j = 0; j < headers.length; j++) {
      if (headers[j]) {
        rowObj[headers[j]] = normalizeSheetCellValue_(headers[j], values[i][j]);
      }
    }
    if (rowObj.id) rows.push(rowObj);
  }
  EXEC_ROW_CACHE_[sheetName] = rows;
  putCachedChunkedJson_('SH_' + sheetName + '_V2', rows, CACHE_TTL_SECONDS_);
  return cloneRowsArray_(rows);
}

function insertRow_(sheetName, record) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getOrCreateSheet_(sheetName);
    var headers = getSheetHeaders_(sheet, sheetName);
    var now = new Date().toISOString();
    record.id = record.id || Utilities.getUuid();
    record.createdAt = record.createdAt || now;
    record.updatedAt = now;
    var rowArray = headers.map(function (h) {
      var val = record[h] !== undefined ? record[h] : '';
      return TEXT_COLUMNS_MAP_[h] && val !== '' ? String(val) : val;
    });
    var nextRow = Math.max(sheet.getLastRow() + 1, 2);
    formatTextColumns_(sheet, headers, nextRow, 1);
    sheet.getRange(nextRow, 1, 1, headers.length).setValues([rowArray]);
    invalidateSheetCache_(sheetName);
    return record;
  } finally {
    lock.releaseLock();
  }
}

function updateRowById_(sheetName, id, patch) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getOrCreateSheet_(sheetName);
    var headers = getSheetHeaders_(sheet, sheetName);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) throw new Error('Data tidak ditemukan.');
    var values = sheet.getRange(1, 1, lastRow, headers.length).getValues();
    var idIdx = headers.indexOf('id');
    if (idIdx === -1) throw new Error('Kolom id tidak ditemukan pada ' + sheetName);
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][idIdx]) === String(id)) {
        var merged = {};
        for (var j = 0; j < headers.length; j++) {
          if (headers[j]) {
            merged[headers[j]] = normalizeSheetCellValue_(headers[j], values[i][j]);
          }
        }
        Object.keys(patch).forEach(function (k) {
          merged[k] = patch[k];
        });
        merged.updatedAt = new Date().toISOString();
        var updatedArr = headers.map(function (h) {
          var val = merged[h] !== undefined ? merged[h] : '';
          return TEXT_COLUMNS_MAP_[h] && val !== '' ? String(val) : val;
        });
        formatTextColumns_(sheet, headers, i + 1, 1);
        sheet.getRange(i + 1, 1, 1, headers.length).setValues([updatedArr]);
        invalidateSheetCache_(sheetName);
        return merged;
      }
    }
    throw new Error('ID ' + id + ' tidak ditemukan pada ' + sheetName);
  } finally {
    lock.releaseLock();
  }
}

function deleteRowById_(sheetName, id) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getOrCreateSheet_(sheetName);
    var headers = getSheetHeaders_(sheet, sheetName);
    var idCol = Math.max(headers.indexOf('id') + 1, 1);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) return false;
    var ids = sheet.getRange(2, idCol, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(id)) {
        sheet.deleteRow(i + 2);
        invalidateSheetCache_(sheetName);
        return true;
      }
    }
    return false;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Batch Append: menulis seluruh array record sekaligus menjadi satu matriks 2 dimensi ([[baris1], [baris2], ...])
 * ke Google Sheet dalam 1 kali panggilan setValues.
 */
function insertRowsBatch_(sheetName, records) {
  if (!Array.isArray(records) || records.length === 0) return [];
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = getOrCreateSheet_(sheetName);
    var headers = getSheetHeaders_(sheet, sheetName);
    var now = new Date().toISOString();
    var prepared = [];
    var rows2D = records.map(function (rec) {
      var copy = Object.assign({}, rec);
      copy.id = copy.id || Utilities.getUuid();
      copy.createdAt = copy.createdAt || now;
      copy.updatedAt = now;
      prepared.push(copy);
      return headers.map(function (h) {
        var val = copy[h] !== undefined ? copy[h] : '';
        return TEXT_COLUMNS_MAP_[h] && val !== '' ? String(val) : val;
      });
    });
    var startRow = Math.max(sheet.getLastRow() + 1, 2);
    formatTextColumns_(sheet, headers, startRow, rows2D.length);
    sheet.getRange(startRow, 1, rows2D.length, headers.length).setValues(rows2D);
    invalidateSheetCache_(sheetName);
    return prepared;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Batch Update: membaca sheet 1 kali, menerapkan patch di memori ke array 2 dimensi,
 * lalu menulis seluruh rentang terubah dalam 1 kali panggilan setValues.
 */
function updateRowsBatchById_(sheetName, updates) {
  if (!Array.isArray(updates) || updates.length === 0) return [];
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = getOrCreateSheet_(sheetName);
    var headers = getSheetHeaders_(sheet, sheetName);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) return [];

    var patchMap = {};
    updates.forEach(function (u) {
      if (u && u.id) {
        patchMap[String(u.id)] = Object.assign(patchMap[String(u.id)] || {}, u.patch || {});
      }
    });

    var range = sheet.getRange(2, 1, lastRow - 1, headers.length);
    var values = range.getValues();
    var idIdx = headers.indexOf('id');
    if (idIdx === -1) return [];
    var now = new Date().toISOString();
    var minDirtyIdx = -1;
    var maxDirtyIdx = -1;
    var updatedRecords = [];

    for (var i = 0; i < values.length; i++) {
      var rowId = String(values[i][idIdx] || '');
      var patch = patchMap[rowId];
      if (!patch) continue;

      var merged = {};
      for (var j = 0; j < headers.length; j++) {
        if (headers[j]) {
          merged[headers[j]] = normalizeSheetCellValue_(headers[j], values[i][j]);
        }
      }
      Object.keys(patch).forEach(function (k) {
        merged[k] = patch[k];
      });
      merged.updatedAt = now;
      values[i] = headers.map(function (h) {
        var val = merged[h] !== undefined ? merged[h] : '';
        return TEXT_COLUMNS_MAP_[h] && val !== '' ? String(val) : val;
      });
      updatedRecords.push(merged);
      if (minDirtyIdx === -1) minDirtyIdx = i;
      maxDirtyIdx = i;
    }

    if (minDirtyIdx !== -1) {
      var dirtyCount = maxDirtyIdx - minDirtyIdx + 1;
      formatTextColumns_(sheet, headers, minDirtyIdx + 2, dirtyCount);
      sheet.getRange(minDirtyIdx + 2, 1, dirtyCount, headers.length)
        .setValues(values.slice(minDirtyIdx, maxDirtyIdx + 1));
      invalidateSheetCache_(sheetName);
    }
    return updatedRecords;
  } finally {
    lock.releaseLock();
  }
}
