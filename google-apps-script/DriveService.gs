/**
 * DriveService.gs
 * Pengelolaan folder SCHOOL_PORTAL/ di Google Drive dan pencatatan metadata MEDIA_FILES.
 * File privat (CV, CERTIFICATES, BACKUPS, REPORTS) tidak pernah dibagikan secara publik.
 */

function ensureDriveFolderTree_() {
  var rootId = getScriptConfig_('DRIVE_ROOT_FOLDER_ID', '');
  var rootFolder;
  if (rootId) {
    try {
      rootFolder = DriveApp.getFolderById(rootId);
    } catch (e) {
      rootFolder = null;
    }
  }
  if (!rootFolder) {
    var existing = DriveApp.getFoldersByName(CONFIG.DRIVE_ROOT_FOLDER);
    rootFolder = existing.hasNext() ? existing.next() : DriveApp.createFolder(CONFIG.DRIVE_ROOT_FOLDER);
    setScriptConfig_('DRIVE_ROOT_FOLDER_ID', rootFolder.getId());
  }

  var folders = {};
  CONFIG.DRIVE_SUBFOLDERS.forEach(function (subName) {
    var it = rootFolder.getFoldersByName(subName);
    var sub = it.hasNext() ? it.next() : rootFolder.createFolder(subName);
    folders[subName] = sub.getId();
  });
  return folders;
}

function buildDriveViewUrl_(fileId, mimeType) {
  var cleanMime = String(mimeType || '').toLowerCase();
  if (cleanMime.indexOf('image/') === 0) {
    return 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1600';
  }
  if (cleanMime.indexOf('video/') === 0) {
    return 'https://drive.google.com/file/d/' + fileId + '/preview?ext=mp4';
  }
  if (cleanMime === 'application/pdf') {
    return 'https://drive.google.com/file/d/' + fileId + '/preview?ext=pdf';
  }
  return 'https://drive.google.com/file/d/' + fileId + '/view';
}

function uploadMediaFile(token, base64Data, fileName, mimeType, folderKey) {
  try {
    var actor = requireAuth_(token);
    var rawBase64 = String(base64Data || '').replace(/^data:[^;]+;base64,/i, '').trim();
    if (!rawBase64) {
      throw new Error('Konten berkas kosong.');
    }
    var bytes = Utilities.base64Decode(rawBase64);
    var safeFolder = CONFIG.DRIVE_SUBFOLDERS.indexOf(folderKey) !== -1 ? folderKey : 'ARTICLES';
    validateUploadFile_(mimeType, bytes.length, safeFolder);

    var folders = ensureDriveFolderTree_();
    var targetFolderId = folders[safeFolder] || folders['ARTICLES'];
    var folder = DriveApp.getFolderById(targetFolderId);
    var blob = Utilities.newBlob(bytes, mimeType, sanitizeText_(fileName || 'berkas'));
    var file = folder.createFile(blob);

    var isPrivate = CONFIG.PRIVATE_FOLDERS.indexOf(safeFolder) !== -1;
    if (!isPrivate) {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } else {
      file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    }

    var resolvedUrl = buildDriveViewUrl_(file.getId(), mimeType);
    var meta = insertRow_('MEDIA_FILES', {
      id: 'MED-' + Utilities.getUuid().slice(0, 8),
      namaFile: file.getName(),
      folder: safeFolder,
      mimeType: mimeType,
      ukuranBytes: bytes.length,
      url: resolvedUrl,
      pemilikUserId: actor.id,
      isPrivate: isPrivate
    });

    return ok_(meta, 'Berkas berhasil diunggah ke Google Drive.');
  } catch (e) {
    return fail_(e);
  }
}

function getMediaFileDataUrl(token, fileUrlOrId) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ADMIN_BULETIN', 'PERUSAHAAN', 'ALUMNI']);
    var raw = String(fileUrlOrId || '').trim();
    var match = raw.match(/\/d\/([a-zA-Z0-9_-]+)/);
    var fileId = match ? match[1] : raw;
    if (!fileId) throw new Error('ID berkas Drive tidak valid.');

    var mediaRows = readAllRows_('MEDIA_FILES');
    var meta = mediaRows.filter(function (m) {
      return String(m.url || '').indexOf(fileId) !== -1;
    })[0];

    if (actor.role === 'ALUMNI' && meta && meta.isPrivate && String(meta.pemilikUserId) !== String(actor.id)) {
      throw new Error('Anda hanya dapat mengakses berkas pribadi milik Anda sendiri.');
    }

    var file = DriveApp.getFileById(fileId);
    var blob = file.getBlob();
    var b64 = Utilities.base64Encode(blob.getBytes());
    return ok_({
      fileName: file.getName(),
      mimeType: blob.getContentType(),
      dataUrl: 'data:' + blob.getContentType() + ';base64,' + b64
    });
  } catch (e) {
    return fail_(e);
  }
}
