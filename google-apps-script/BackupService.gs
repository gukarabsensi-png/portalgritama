/**
 * BackupService.gs
 * Snapshot seluruh 28 sheet ke Google Drive (folder BACKUPS privat) dan pemulihan data.
 */

function createBackup(token) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN']);
    var rawSnapshot = {};
    Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
      rawSnapshot[sheetName] = readAllRows_(sheetName);
    });

    var folders = ensureDriveFolderTree_();
    var backupFolder = DriveApp.getFolderById(folders['BACKUPS']);
    var filename = 'backup_school_portal_' + new Date().toISOString().slice(0, 10) + '.json';
    var file = backupFolder.createFile(filename, JSON.stringify(rawSnapshot, null, 2), MimeType.PLAIN_TEXT);
    file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);

    var portalSnapshot = buildFullDashboardSnapshot_(actor);
    logActivity_(actor, 'BACKUP_DATABASE', 'Backup', 'Backup tersimpan di Drive: ' + filename);
    return ok_(portalSnapshot, 'Backup JSON berhasil dibuat dan diarsipkan di Google Drive.');
  } catch (e) {
    return fail_(e);
  }
}

function serializeRecordForSheet_(sheetName, obj) {
  if (!obj || typeof obj !== 'object') return obj;
  var copy = Object.assign({}, obj);
  if (sheetName === 'ROLES' && Array.isArray(copy.permissions)) copy.permissionsJson = JSON.stringify(copy.permissions);
  if (sheetName === 'SCHOOL_SETTINGS') {
    if (Array.isArray(copy.misi)) copy.misiJson = JSON.stringify(copy.misi);
    if (Array.isArray(copy.kompetensiJurusan)) copy.kompetensiJurusanJson = JSON.stringify(copy.kompetensiJurusan);
    if (copy.socialMedia && typeof copy.socialMedia === 'object') copy.socialMediaJson = JSON.stringify(copy.socialMedia);
  }
  if (sheetName === 'ARTICLES' && Array.isArray(copy.tagIds)) copy.tagIdsJson = JSON.stringify(copy.tagIds);
  if (sheetName === 'JOB_VACANCIES' && Array.isArray(copy.jurusanDibutuhkan)) copy.jurusanDibutuhkanJson = JSON.stringify(copy.jurusanDibutuhkan);
  if (sheetName === 'JOB_APPLICATIONS') {
    if (Array.isArray(copy.alumniKeahlian)) copy.alumniKeahlianJson = JSON.stringify(copy.alumniKeahlian);
    if (Array.isArray(copy.attachedCertificates)) copy.attachedCertificatesJson = JSON.stringify(copy.attachedCertificates);
  }
  if (sheetName === 'ALUMNI') {
    if (Array.isArray(copy.keahlian)) copy.keahlianJson = JSON.stringify(copy.keahlian);
    if (Array.isArray(copy.sertifikatList)) copy.sertifikatListJson = JSON.stringify(copy.sertifikatList);
    if (Array.isArray(copy.statusRiwayat)) copy.statusRiwayatJson = JSON.stringify(copy.statusRiwayat);
  }
  if (sheetName === 'TRACER_STUDY' && Array.isArray(copy.editHistory)) copy.editHistoryJson = JSON.stringify(copy.editHistory);
  if (sheetName === 'CAREER_EVENTS' && Array.isArray(copy.perusahaanPesertaIds)) copy.perusahaanPesertaIdsJson = JSON.stringify(copy.perusahaanPesertaIds);
  return copy;
}

function restoreBackup(token, snapshot) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN']);
    if (!snapshot || typeof snapshot !== 'object') {
      throw new Error('Format backup tidak valid.');
    }
    var sheetToCamel = {
      USERS: 'users',
      ROLES: 'roles',
      USER_ROLES: 'userRoles',
      SCHOOL_SETTINGS: 'schoolSettings',
      ARTICLES: 'articles',
      CATEGORIES: 'categories',
      TAGS: 'tags',
      ARTICLE_TAGS: 'articleTags',
      ANNOUNCEMENTS: 'announcements',
      GALLERIES: 'galleries',
      GALLERY_PHOTOS: 'galleryPhotos',
      PAGES: 'pages',
      COMMENTS: 'comments',
      COMPANIES: 'companies',
      JOB_VACANCIES: 'jobVacancies',
      JOB_APPLICATIONS: 'jobApplications',
      ALUMNI: 'alumni',
      ALUMNI_EDUCATION: 'alumniEducation',
      ALUMNI_EMPLOYMENT: 'alumniEmployment',
      TRACER_STUDY: 'tracerStudies',
      CAREER_EVENTS: 'careerEvents',
      EVENT_REGISTRATIONS: 'eventRegistrations',
      RECRUITMENT_SCHEDULES: 'recruitmentSchedules',
      JOB_CATEGORIES: 'jobCategories',
      ACTIVITY_LOGS: 'activityLogs',
      NOTIFICATIONS: 'notifications',
      MEDIA_FILES: 'mediaFiles',
      SETTINGS: 'settings'
    };
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
        var sourceData = snapshot[sheetName];
        if (!sourceData && sheetToCamel[sheetName]) {
          var camelVal = snapshot[sheetToCamel[sheetName]];
          if (sheetName === 'SCHOOL_SETTINGS' && camelVal && !Array.isArray(camelVal)) {
            sourceData = [camelVal];
          } else {
            sourceData = camelVal;
          }
        }
        if (Array.isArray(sourceData)) {
          if (sheetName === 'USERS') {
            var existingUsers = readAllRows_('USERS');
            var existingById = {};
            existingUsers.forEach(function (u) { existingById[u.id] = u; });
            sourceData = sourceData.map(function (u) {
              if ((u.passwordHash === '***' || !u.passwordHash) && existingById[u.id]) {
                return Object.assign({}, u, {
                  passwordHash: existingById[u.id].passwordHash,
                  salt: existingById[u.id].salt
                });
              }
              return u;
            });
          }
          var sheet = getOrCreateSheet_(sheetName);
          var headers = SHEET_SCHEMAS[sheetName];
          sheet.clearContents();
          sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
          if (sourceData.length > 0) {
            var rows = sourceData.map(function (rawObj) {
              var obj = serializeRecordForSheet_(sheetName, rawObj);
              return headers.map(function (h) { return obj[h] !== undefined ? obj[h] : ''; });
            });
            sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
          }
        }
      });
    } finally {
      lock.releaseLock();
    }
    invalidateSheetCache_();
    logActivity_(actor, 'RESTORE_DATABASE', 'Backup', 'Database dipulihkan dari snapshot backup.');
    return ok_(null, 'Restore berhasil.');
  } catch (e) {
    return fail_(e);
  }
}

function resetAllData(token) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN']);
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var users = readAllRows_('USERS');
      var superAdmins = users.filter(function (u) { return u.role === 'SUPER_ADMIN'; });
      var superAdminIds = {};
      superAdmins.forEach(function (u) { superAdminIds[u.id] = true; });
      var userRoles = readAllRows_('USER_ROLES').filter(function (ur) { return superAdminIds[ur.userId]; });

      Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
        if (sheetName === 'ROLES' || sheetName === 'SCHOOL_SETTINGS') return;
        var sheet = getOrCreateSheet_(sheetName);
        var headers = SHEET_SCHEMAS[sheetName];
        sheet.clearContents();
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
        if (sheetName === 'USERS' && superAdmins.length > 0) {
          var uRows = superAdmins.map(function (obj) {
            return headers.map(function (h) { return obj[h] !== undefined ? obj[h] : ''; });
          });
          sheet.getRange(2, 1, uRows.length, headers.length).setValues(uRows);
        } else if (sheetName === 'USER_ROLES' && userRoles.length > 0) {
          var urRows = userRoles.map(function (obj) {
            return headers.map(function (h) { return obj[h] !== undefined ? obj[h] : ''; });
          });
          sheet.getRange(2, 1, urRows.length, headers.length).setValues(urRows);
        }
      });
    } finally {
      lock.releaseLock();
    }
    invalidateSheetCache_();
    logActivity_(actor, 'RESET_SEMUA_DATA', 'Pengaturan', 'Seluruh data operasional dan akun non-Super Admin berhasil direset.');
    return ok_(null, 'Semua data berhasil direset kecuali akun Super Admin.');
  } catch (e) {
    return fail_(e);
  }
}
