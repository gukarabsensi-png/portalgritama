/**
 * Code.gs
 * Entry point Web App Google Apps Script (HtmlService + HTTP JSON-RPC doPost bridge)
 * Mendukung frontend hosted di Google Apps Script maupun Vercel (melalui VITE_GAS_API_URL).
 */

function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'health') {
    return jsonOutput_(ok_({ status: 'ok', app: CONFIG.APP_NAME, timestamp: new Date().toISOString() }, 'Backend Apps Script siap.'));
  }
  try {
    return HtmlService.createHtmlOutputFromFile('index')
      .setTitle('Portal Informasi Sekolah Terpadu')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (err) {
    return jsonOutput_(ok_({ status: 'ok', mode: 'api-only', app: CONFIG.APP_NAME }, 'Endpoint API Apps Script aktif. Gunakan endpoint ini sebagai VITE_GAS_API_URL di Vercel.'));
  }
}

var RPC_ALLOWLIST_ = {
  loginUser: function () { return loginUser; },
  logoutUser: function () { return logoutUser; },
  getCurrentUser: function () { return getCurrentUser; },
  changeOwnPassword: function () { return changeOwnPassword; },
  getSchoolSettings: function () { return getSchoolSettings; },
  updateSchoolSettings: function () { return updateSchoolSettings; },
  getDashboardSnapshot: function () { return getDashboardSnapshot; },

  getArticles: function () { return getArticles; },
  getPublicArticleShareData: function () { return getPublicArticleShareData; },
  getPublicArticleShareImage: function () { return getPublicArticleShareImage; },
  incrementArticleViews: function () { return incrementArticleViews; },
  createArticle: function () { return createArticle; },
  updateArticle: function () { return updateArticle; },
  publishArticle: function () { return publishArticle; },
  deleteArticle: function () { return deleteArticle; },
  addComment: function () { return addComment; },

  getCategories: function () { return getCategories; },
  createCategory: function () { return createCategory; },
  deleteCategory: function () { return deleteCategory; },
  getTags: function () { return getTags; },

  getAnnouncements: function () { return getAnnouncements; },
  createAnnouncement: function () { return createAnnouncement; },
  updateAnnouncement: function () { return updateAnnouncement; },
  deleteAnnouncement: function () { return deleteAnnouncement; },

  getGalleries: function () { return getGalleries; },
  createGallery: function () { return createGallery; },
  updateGallery: function () { return updateGallery; },
  deleteGallery: function () { return deleteGallery; },

  getCompanies: function () { return getCompanies; },
  createCompany: function () { return createCompany; },
  updateCompany: function () { return updateCompany; },
  deleteCompany: function () { return deleteCompany; },

  getJobCategories: function () { return getJobCategories; },
  getJobVacancies: function () { return getJobVacancies; },
  createJobVacancy: function () { return createJobVacancy; },
  updateJobVacancy: function () { return updateJobVacancy; },
  verifyJobVacancy: function () { return verifyJobVacancy; },
  deleteJobVacancy: function () { return deleteJobVacancy; },

  getJobApplications: function () { return getJobApplications; },
  createJobApplication: function () { return createJobApplication; },
  updateApplicationStatus: function () { return updateApplicationStatus; },
  deleteJobApplication: function () { return deleteJobApplication; },

  getCareerEvents: function () { return getCareerEvents; },
  createCareerEvent: function () { return createCareerEvent; },
  updateCareerEvent: function () { return updateCareerEvent; },
  deleteCareerEvent: function () { return deleteCareerEvent; },
  registerForEvent: function () { return registerForEvent; },

  getRecruitmentSchedules: function () { return getRecruitmentSchedules; },
  createRecruitmentSchedule: function () { return createRecruitmentSchedule; },
  updateRecruitmentSchedule: function () { return updateRecruitmentSchedule; },
  deleteRecruitmentSchedule: function () { return deleteRecruitmentSchedule; },

  getAlumni: function () { return getAlumni; },
  registerAlumni: function () { return registerAlumni; },
  createAlumni: function () { return createAlumni; },
  updateAlumni: function () { return updateAlumni; },
  deleteAlumni: function () { return deleteAlumni; },
  deleteAllAlumni: function () { return deleteAllAlumni; },
  bulkImportAlumni: function () { return bulkImportAlumni; },
  verifyAlumni: function () { return verifyAlumni; },
  updateAlumniProfile: function () { return updateAlumniProfile; },
  addAlumniEducation: function () { return addAlumniEducation; },
  addAlumniEmployment: function () { return addAlumniEmployment; },
  updateAlumniEmploymentStatusByBkk: function () { return updateAlumniEmploymentStatusByBkk; },

  getTracerStudies: function () { return getTracerStudies; },
  submitTracerStudy: function () { return submitTracerStudy; },
  updateTracerStudy: function () { return updateTracerStudy; },
  deleteTracerStudy: function () { return deleteTracerStudy; },
  bulkImportTracerStudy: function () { return bulkImportTracerStudy; },
  getTracerStatistics: function () { return getTracerStatistics; },

  getUsers: function () { return getUsers; },
  createUser: function () { return createUser; },
  updateUser: function () { return updateUser; },
  updateUserRoleAndStatus: function () { return updateUserRoleAndStatus; },
  deleteUser: function () { return deleteUser; },

  getNotifications: function () { return getNotifications; },
  markNotificationRead: function () { return markNotificationRead; },
  getActivityLogs: function () { return getActivityLogs; },
  createBackup: function () { return createBackup; },
  restoreBackup: function () { return restoreBackup; },
  resetAllData: function () { return resetAllData; },

  uploadMediaFile: function () { return uploadMediaFile; },
  getMediaFileDataUrl: function () { return getMediaFileDataUrl; }
};

function doPost(e) {
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : '';
    if (!rawBody) {
      return jsonOutput_(fail_('Payload request kosong.'));
    }
    var req = JSON.parse(rawBody);
    var fnName = String(req && req.fn ? req.fn : '').trim();
    if (!fnName || !Object.prototype.hasOwnProperty.call(RPC_ALLOWLIST_, fnName)) {
      return jsonOutput_(fail_('Fungsi API tidak dikenali atau tidak diizinkan: ' + fnName));
    }
    var args = Array.isArray(req && req.args) ? req.args : [];
    var handler = RPC_ALLOWLIST_[fnName]();
    var result = handler.apply(null, args);
    if (result === undefined) {
      result = ok_(null);
    }
    return jsonOutput_(result);
  } catch (err) {
    return jsonOutput_(fail_(err));
  }
}

function hydrateSchoolSettings_(s) {
  if (!s) return null;
  var copy = Object.assign({}, s);
  var strFields = [
    'id', 'namaSekolah', 'headline', 'heroHeadline', 'heroTagline', 'npsn', 'logoUrl', 'bannerUrl', 'alamat', 'email',
    'telepon', 'website', 'kepalaSekolah', 'wakaHubinmas', 'kepalaBkk',
    'pengelolaBuletin', 'visi', 'warnaIdentitas', 'warnaAksenBkk',
    'warnaAksenInfo', 'tagline', 'bkkContactEmail', 'bkkContactWhatsapp',
    'tracerActivePeriod'
  ];
  strFields.forEach(function (f) {
    copy[f] = copy[f] !== undefined && copy[f] !== null ? String(copy[f]) : '';
  });
  try {
    copy.misi = copy.misiJson ? JSON.parse(copy.misiJson) : (Array.isArray(copy.misi) ? copy.misi : []);
  } catch (e) {
    copy.misi = [];
  }
  try {
    copy.kompetensiJurusan = copy.kompetensiJurusanJson
      ? JSON.parse(copy.kompetensiJurusanJson)
      : (Array.isArray(copy.kompetensiJurusan) ? copy.kompetensiJurusan : []);
  } catch (e2) {
    copy.kompetensiJurusan = [];
  }
  copy.warnaIdentitas = copy.warnaIdentitas || '#0F294A';
  copy.warnaAksenBkk = copy.warnaAksenBkk || '#15803D';
  copy.warnaAksenInfo = copy.warnaAksenInfo || '#EA580C';
  copy.bkkAutoApproveCompanyJobs = copy.bkkAutoApproveCompanyJobs === true || copy.bkkAutoApproveCompanyJobs === 'true';
  copy.tracerAllowEdit = copy.tracerAllowEdit !== false && copy.tracerAllowEdit !== 'false';
  var rawSocial = null;
  try {
    if (copy.socialMediaJson && typeof copy.socialMediaJson === 'string' && copy.socialMediaJson.trim().charAt(0) === '{') {
      rawSocial = JSON.parse(copy.socialMediaJson);
    } else if (copy.socialMedia && typeof copy.socialMedia === 'object') {
      rawSocial = copy.socialMedia;
    } else if (typeof copy.createdAt === 'string' && copy.createdAt.trim().charAt(0) === '{') {
      // Pemulihan otomatis jika kolom socialMediaJson sempat bergeser ke createdAt sebelum perbaikan Database.gs
      rawSocial = JSON.parse(copy.createdAt);
    }
  } catch (e3) {
    rawSocial = null;
  }
  copy.socialMedia = normalizeSocialMediaSettings_(rawSocial, false);
  return copy;
}

function getSchoolSettings() {
  try {
    try {
      var cachedRaw = CacheService.getScriptCache().get('CFG_SCHOOL_SETTINGS_V3');
      if (cachedRaw) {
        return ok_(hydrateSchoolSettings_(JSON.parse(cachedRaw)));
      }
    } catch (cacheErr) {
      // Fallback langsung ke Spreadsheet jika CacheService sementara tidak tersedia
    }
    var rows = readAllRows_('SCHOOL_SETTINGS');
    if (rows.length === 0) return fail_('Pengaturan sekolah belum diinisialisasi. Jalankan initializeSystem() di Apps Script.');
    var hydrated = hydrateSchoolSettings_(rows[0]);
    try {
      CacheService.getScriptCache().put('CFG_SCHOOL_SETTINGS_V3', JSON.stringify(hydrated), 300);
    } catch (cacheWriteErr) {}
    return ok_(hydrated);
  } catch (e) {
    return fail_(e);
  }
}

function updateSchoolSettings(token, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    var patch = Object.assign({}, payload || {});
    ['namaSekolah', 'headline', 'tagline', 'heroHeadline', 'heroTagline', 'npsn', 'telepon', 'bkkContactWhatsapp', 'email', 'bkkContactEmail', 'website', 'tracerActivePeriod'].forEach(function (f) {
      if (patch[f] !== undefined && patch[f] !== null) {
        patch[f] = String(patch[f]);
      }
    });
    if (Array.isArray(patch.misi)) {
      patch.misiJson = JSON.stringify(patch.misi);
      delete patch.misi;
    }
    if (Array.isArray(patch.kompetensiJurusan)) {
      patch.kompetensiJurusanJson = JSON.stringify(
        patch.kompetensiJurusan.map(function (j) { return sanitizeText_(j); }).filter(Boolean)
      );
      delete patch.kompetensiJurusan;
    }
    if (patch.socialMedia !== undefined) {
      var validatedSocial = normalizeSocialMediaSettings_(patch.socialMedia, true);
      patch.socialMediaJson = JSON.stringify(validatedSocial);
      delete patch.socialMedia;
    }
    if (patch.logoUrl !== undefined) patch.logoUrl = sanitizeMediaOrPdfUrl_(patch.logoUrl);
    if (patch.bannerUrl !== undefined) patch.bannerUrl = sanitizeMediaOrPdfUrl_(patch.bannerUrl);
    var existingRows = readAllRows_('SCHOOL_SETTINGS');
    if (actor.role !== 'SUPER_ADMIN') {
      var tracerPatch = {};
      if (patch.tracerActivePeriod !== undefined) {
        tracerPatch.tracerActivePeriod = sanitizeText_(String(patch.tracerActivePeriod));
      }
      if (patch.tracerAllowEdit !== undefined) {
        tracerPatch.tracerAllowEdit = Boolean(patch.tracerAllowEdit);
      }
      if (Object.keys(tracerPatch).length === 0) {
        throw new Error('Hanya Super Admin yang dapat mengubah identitas dan pengaturan umum sekolah.');
      }
      patch = tracerPatch;
    }
    var targetId = 'SCH-001';
    if (existingRows.length > 0) {
      var matchSch = existingRows.filter(function (r) { return String(r.id) === 'SCH-001'; });
      targetId = matchSch.length > 0 ? 'SCH-001' : String(existingRows[0].id);
    }
    var updated = existingRows.length > 0
      ? updateRowById_('SCHOOL_SETTINGS', targetId, patch)
      : insertRow_('SCHOOL_SETTINGS', Object.assign({ id: 'SCH-001' }, patch));
    invalidateSheetCache_('SCHOOL_SETTINGS');
    logActivity_(actor, 'UBAH_PENGATURAN_SEKOLAH', 'Pengaturan', 'Memperbarui identitas sekolah dan media sosial.');
    return ok_(hydrateSchoolSettings_(updated), 'Pengaturan sekolah berhasil disimpan.');
  } catch (e) {
    return fail_(e);
  }
}

function buildFullDashboardSnapshot_(actor) {
  var isStaffBuletin = actor && ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR', 'PENULIS', 'GURU', 'SISWA'].indexOf(actor.role) !== -1;
  var isAnnouncementMgr = actor && ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN', 'EDITOR', 'ADMIN_BKK'].indexOf(actor.role) !== -1;
  var isGalleryMgr = actor && ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BULETIN'].indexOf(actor.role) !== -1;
  var isAlumniAdmin = actor && ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK'].indexOf(actor.role) !== -1;
  var isAlumni = actor && actor.role === 'ALUMNI';
  var isSuperAdmin = actor && actor.role === 'SUPER_ADMIN';

  var users = isSuperAdmin
    ? readAllRows_('USERS').map(function (u) {
        return {
          id: u.id,
          nama: u.nama,
          email: u.email,
          passwordHash: '***',
          salt: '***',
          role: String(u.role || '') === 'ADMIN_ALUMNI' ? 'ADMIN_BKK' : u.role,
          status: u.status,
          avatarUrl: u.avatarUrl || '',
          alumniId: u.alumniId || '',
          companyId: u.companyId || '',
          failedAttempts: Number(u.failedAttempts || 0),
          lockedUntil: u.lockedUntil || '',
          createdAt: u.createdAt,
          updatedAt: u.updatedAt
        };
      })
    : [];

  var articles = readAllRows_('ARTICLES').map(hydrateArticle_);
  if (!isStaffBuletin) {
    articles = articles.filter(function (a) { return a.status === 'Published'; });
  }

  var announcements = readAllRows_('ANNOUNCEMENTS');
  if (!isAnnouncementMgr) {
    announcements = announcements.filter(function (a) { return a.status === 'Published'; });
  }

  var galleries = readAllRows_('GALLERIES');
  if (!isGalleryMgr) {
    galleries = galleries.filter(function (g) { return g.status === 'Published'; });
  }

  var allJobs = readAllRows_('JOB_VACANCIES').map(function (j) {
    if (j.jurusanDibutuhkanJson && !Array.isArray(j.jurusanDibutuhkan)) {
      try {
        j.jurusanDibutuhkan = JSON.parse(j.jurusanDibutuhkanJson);
      } catch (err) {
        j.jurusanDibutuhkan = [];
      }
    } else if (!j.jurusanDibutuhkan) {
      j.jurusanDibutuhkan = [];
    }
    if ((j.status === 'Active' || j.status === 'Expired') && isJobDeadlinePassed_(j.batasAkhir)) {
      j.status = 'Closed';
    }
    return j;
  });

  var visibleJobs = sortJobsByClosingDate_(
    (actor ? allJobs : allJobs.filter(function (j) {
      return j.status === 'Active' || j.status === 'Closed' || j.status === 'Expired';
    })).map(function (j) { return sanitizeJobForActor_(j, actor); })
  );

  var jobApplications = [];
  if (actor) {
    var rawApps = readAllRows_('JOB_APPLICATIONS');
    if (isAlumniAdmin) {
      jobApplications = rawApps.map(hydrateJobApplication_);
    } else if (isAlumni && actor.alumniId) {
      jobApplications = rawApps
        .filter(function (a) { return String(a.alumniId) === String(actor.alumniId); })
        .map(hydrateJobApplication_);
    } else if (actor.role === 'PERUSAHAAN') {
      var myJobIds = {};
      allJobs.forEach(function (j) {
        if (String(j.companyId) === String(actor.companyId)) myJobIds[j.id] = true;
      });
      jobApplications = rawApps
        .filter(function (a) { return Boolean(myJobIds[a.jobId]); })
        .map(hydrateJobApplication_);
    }
  }

  var alumni = [];
  var alumniEducation = [];
  var alumniEmployment = [];
  var tracerStudies = [];
  if (isAlumniAdmin) {
    alumni = readAllRows_('ALUMNI').map(hydrateAlumni_);
    alumniEducation = readAllRows_('ALUMNI_EDUCATION').map(hydrateAlumniEducation_);
    alumniEmployment = readAllRows_('ALUMNI_EMPLOYMENT').map(hydrateAlumniEmployment_);
    tracerStudies = readAllRows_('TRACER_STUDY').map(hydrateTracer_);
  } else if (isAlumni && actor.alumniId) {
    alumni = readAllRows_('ALUMNI').filter(function (a) { return String(a.id) === String(actor.alumniId); }).map(hydrateAlumni_);
    alumniEducation = readAllRows_('ALUMNI_EDUCATION').filter(function (e) { return String(e.alumniId) === String(actor.alumniId); }).map(hydrateAlumniEducation_);
    alumniEmployment = readAllRows_('ALUMNI_EMPLOYMENT').filter(function (e) { return String(e.alumniId) === String(actor.alumniId); }).map(hydrateAlumniEmployment_);
    tracerStudies = readAllRows_('TRACER_STUDY').filter(function (t) { return String(t.alumniId) === String(actor.alumniId); }).map(hydrateTracer_);
  }

  var careerEvents = readAllRows_('CAREER_EVENTS').map(function (evt) {
    var copy = Object.assign({}, evt);
    if (copy.perusahaanPesertaIdsJson && !Array.isArray(copy.perusahaanPesertaIds)) {
      try { copy.perusahaanPesertaIds = JSON.parse(copy.perusahaanPesertaIdsJson); } catch (err) { copy.perusahaanPesertaIds = []; }
    } else if (!copy.perusahaanPesertaIds) {
      copy.perusahaanPesertaIds = [];
    }
    return copy;
  });

  var roles = isSuperAdmin
    ? readAllRows_('ROLES').map(function (r) {
        var copy = Object.assign({}, r);
        try { copy.permissions = copy.permissionsJson ? JSON.parse(copy.permissionsJson) : []; } catch (e) { copy.permissions = []; }
        return copy;
      })
    : [];

  var comments = readAllRows_('COMMENTS');
  if (!isStaffBuletin) {
    comments = comments.filter(function (c) { return c.status === 'Approved'; });
  }

  return {
    users: users,
    roles: roles,
    userRoles: isSuperAdmin ? readAllRows_('USER_ROLES') : [],
    schoolSettings: getSchoolSettings().data,
    articles: articles,
    categories: readAllRows_('CATEGORIES'),
    tags: readAllRows_('TAGS'),
    articleTags: readAllRows_('ARTICLE_TAGS'),
    announcements: announcements,
    galleries: galleries,
    galleryPhotos: readAllRows_('GALLERY_PHOTOS'),
    pages: readAllRows_('PAGES'),
    comments: comments,
    companies: readAllRows_('COMPANIES').map(function (c) { return sanitizeCompanyForActor_(c, actor); }),
    jobVacancies: visibleJobs,
    jobApplications: jobApplications,
    alumni: alumni,
    alumniEducation: alumniEducation,
    alumniEmployment: alumniEmployment,
    tracerStudies: tracerStudies,
    careerEvents: careerEvents,
    eventRegistrations: isAlumniAdmin ? readAllRows_('EVENT_REGISTRATIONS') : [],
    recruitmentSchedules: readAllRows_('RECRUITMENT_SCHEDULES'),
    jobCategories: readAllRows_('JOB_CATEGORIES'),
    activityLogs: isSuperAdmin ? readAllRows_('ACTIVITY_LOGS') : [],
    notifications: actor ? (getNotifications(null).data || []) : [],
    mediaFiles: isSuperAdmin ? readAllRows_('MEDIA_FILES') : [],
    settings: isSuperAdmin ? readAllRows_('SETTINGS') : []
  };
}

function getDashboardSnapshot(token) {
  try {
    var sess = getSession_(token);
    var actor = sess ? sess.user : null;
    if (!actor) {
      var cachedPub = getCachedChunkedJson_('PUB_SNAP_V2');
      if (cachedPub) {
        return ok_(cachedPub);
      }
      var pubSnap = buildFullDashboardSnapshot_(null);
      putCachedChunkedJson_('PUB_SNAP_V2', pubSnap, 180);
      return ok_(pubSnap);
    }
    var snap = buildFullDashboardSnapshot_(actor);
    snap.notifications = getNotifications(token).data || [];
    return ok_(snap);
  } catch (e) {
    return fail_(e);
  }
}
