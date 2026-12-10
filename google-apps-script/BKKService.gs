/**
 * BKKService.gs
 * Layanan Bursa Kerja Khusus: Perusahaan mitra, lowongan, verifikasi lowongan, dan seleksi lamaran kerja.
 */

function canViewCompanyContact_(actor, companyId) {
  if (!actor) return false;
  if (actor.role === 'SUPER_ADMIN' || actor.role === 'ADMIN_UTAMA' || actor.role === 'ADMIN_BKK') {
    return true;
  }
  if (actor.role === 'PERUSAHAAN') {
    return !companyId || String(actor.companyId) === String(companyId);
  }
  return false;
}

function sanitizeCompanyForActor_(company, actor) {
  if (canViewCompanyContact_(actor, company.id)) return company;
  var copy = Object.assign({}, company);
  copy.namaHrd = '';
  copy.emailHrd = '';
  copy.nomorWhatsapp = '';
  return copy;
}

function sanitizeJobForActor_(job, actor) {
  if (canViewCompanyContact_(actor, job.companyId)) return job;
  var copy = Object.assign({}, job);
  copy.kontakHrd = '';
  return copy;
}

function isJobDeadlinePassed_(batasAkhir) {
  if (!batasAkhir) return false;
  var trimmed = String(batasAkhir).trim();
  if (!trimmed) return false;
  if (trimmed.indexOf('T') !== -1 || /\d{2}:\d{2}/.test(trimmed)) {
    var dt = new Date(trimmed).getTime();
    return !isNaN(dt) && Date.now() > dt;
  }
  var dateOnly = trimmed.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) {
    var parsed = new Date(trimmed).getTime();
    return !isNaN(parsed) && Date.now() > parsed;
  }
  var todayJakarta = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  return todayJakarta > dateOnly;
}

function getJobClosingTimestamp_(batasAkhir) {
  if (!batasAkhir) return 9007199254740991;
  var trimmed = String(batasAkhir).trim();
  if (!trimmed) return 9007199254740991;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    var t = new Date(trimmed + 'T23:59:59').getTime();
    return isNaN(t) ? 9007199254740991 : t;
  }
  var parsed = new Date(trimmed).getTime();
  return isNaN(parsed) ? 9007199254740991 : parsed;
}

function sortJobsByClosingDate_(rows) {
  var rank = function (status) {
    if (status === 'Active') return 0;
    if (status === 'Closed' || status === 'Expired') return 1;
    return 2;
  };
  return rows.slice().sort(function (a, b) {
    var rankDiff = rank(a.status) - rank(b.status);
    if (rankDiff !== 0) return rankDiff;
    var timeA = getJobClosingTimestamp_(a.batasAkhir);
    var timeB = getJobClosingTimestamp_(b.batasAkhir);
    if (a.status === 'Closed' || a.status === 'Expired') {
      if (timeB !== timeA) return timeB - timeA;
    } else if (timeA !== timeB) {
      return timeA - timeB;
    }
    return String(b.tanggalPublikasi || '').localeCompare(String(a.tanggalPublikasi || ''));
  });
}

function getCompanies(token) {
  try {
    var sess = getSession_(token);
    var actor = sess ? sess.user : null;
    var rows = readAllRows_('COMPANIES').map(function (c) {
      return sanitizeCompanyForActor_(c, actor);
    });
    return ok_(rows);
  } catch (e) {
    return fail_(e);
  }
}

function createCompany(token, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    var created = insertRow_('COMPANIES', {
      id: 'CMP-' + Utilities.getUuid().slice(0, 8),
      namaPerusahaan: sanitizeText_(requireNonEmpty_(payload.namaPerusahaan, 'Nama perusahaan')),
      bidangUsaha: sanitizeText_(payload.bidangUsaha),
      alamat: sanitizeText_(payload.alamat),
      website: sanitizeText_(payload.website),
      logoUrl: sanitizeText_(payload.logoUrl || ''),
      namaHrd: sanitizeText_(payload.namaHrd),
      emailHrd: validateEmail_(payload.emailHrd),
      nomorWhatsapp: sanitizeText_(payload.nomorWhatsapp),
      statusKemitraan: payload.statusKemitraan || 'Mitra Aktif',
      deskripsi: sanitizeText_(payload.deskripsi)
    });
    logActivity_(actor, 'TAMBAH_PERUSAHAAN', 'BKK', 'Menambah mitra: ' + created.namaPerusahaan);
    return ok_(created, 'Perusahaan mitra berhasil ditambahkan.');
  } catch (e) {
    return fail_(e);
  }
}

function updateCompany(token, id, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
    if (actor.role === 'PERUSAHAAN' && String(actor.companyId) !== String(id)) {
      throw new Error('Anda hanya dapat mengubah profil perusahaan Anda sendiri.');
    }
    var patch = {};
    if (payload.namaPerusahaan !== undefined) patch.namaPerusahaan = sanitizeText_(payload.namaPerusahaan);
    if (payload.bidangUsaha !== undefined) patch.bidangUsaha = sanitizeText_(payload.bidangUsaha);
    if (payload.alamat !== undefined) patch.alamat = sanitizeText_(payload.alamat);
    if (payload.website !== undefined) patch.website = sanitizeText_(payload.website);
    if (payload.logoUrl !== undefined) patch.logoUrl = sanitizeText_(payload.logoUrl);
    if (payload.namaHrd !== undefined) patch.namaHrd = sanitizeText_(payload.namaHrd);
    if (payload.emailHrd !== undefined) patch.emailHrd = validateEmail_(payload.emailHrd);
    if (payload.nomorWhatsapp !== undefined) patch.nomorWhatsapp = sanitizeText_(payload.nomorWhatsapp);
    if (payload.statusKemitraan !== undefined) patch.statusKemitraan = payload.statusKemitraan;
    if (payload.deskripsi !== undefined) patch.deskripsi = sanitizeText_(payload.deskripsi);
    var updated = updateRowById_('COMPANIES', id, patch);
    logActivity_(actor, 'EDIT_PERUSAHAAN', 'BKK', 'Memperbarui mitra: ' + updated.namaPerusahaan);
    return ok_(updated, 'Data perusahaan berhasil diperbarui.');
  } catch (e) {
    return fail_(e);
  }
}

function deleteCompany(token, id) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    deleteRowById_('COMPANIES', id);
    logActivity_(actor, 'HAPUS_PERUSAHAAN', 'BKK', 'Menghapus perusahaan ID ' + id);
    return ok_(null, 'Perusahaan berhasil dihapus.');
  } catch (e) {
    return fail_(e);
  }
}

function getJobCategories() {
  try {
    return ok_(readAllRows_('JOB_CATEGORIES'));
  } catch (e) {
    return fail_(e);
  }
}

function getJobVacancies(token, publicOnly) {
  try {
    var sess = getSession_(token);
    var actor = sess ? sess.user : null;
    var rows = readAllRows_('JOB_VACANCIES').map(function (j) {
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
    if (publicOnly) {
      rows = rows.filter(function (j) {
        return j.status === 'Active' || j.status === 'Closed' || j.status === 'Expired';
      });
    }
    rows = sortJobsByClosingDate_(rows).map(function (j) {
      return sanitizeJobForActor_(j, actor);
    });
    return ok_(rows);
  } catch (e) {
    return fail_(e);
  }
}

function createJobVacancy(token, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
    var settings = readAllRows_('SCHOOL_SETTINGS')[0] || {};
    var autoApprove = settings.bkkAutoApproveCompanyJobs === true || settings.bkkAutoApproveCompanyJobs === 'true';
    var enforcedStatus = (actor.role === 'PERUSAHAAN' && !autoApprove) ? 'Pending' : (payload.status || 'Active');
    if (enforcedStatus === 'Active' && isJobDeadlinePassed_(payload.batasAkhir)) {
      enforcedStatus = 'Closed';
    }
    var created = insertRow_('JOB_VACANCIES', {
      id: 'JOB-' + Utilities.getUuid().slice(0, 8),
      companyId: actor.role === 'PERUSAHAAN' ? actor.companyId : payload.companyId,
      namaPerusahaan: sanitizeText_(payload.namaPerusahaan),
      logoUrl: sanitizeText_(payload.logoUrl || ''),
      posisi: sanitizeText_(requireNonEmpty_(payload.posisi, 'Posisi pekerjaan')),
      categoryId: payload.categoryId,
      kategoriNama: sanitizeText_(payload.kategoriNama),
      deskripsi: sanitizeText_(payload.deskripsi),
      kualifikasi: sanitizeText_(payload.kualifikasi),
      persyaratan: sanitizeText_(payload.persyaratan),
      jurusanDibutuhkanJson: JSON.stringify(payload.jurusanDibutuhkan || []),
      lokasiKerja: sanitizeText_(payload.lokasiKerja),
      jenisPekerjaan: payload.jenisPekerjaan,
      gajiOpsional: sanitizeText_(payload.gajiOpsional || ''),
      tanggalPublikasi: payload.tanggalPublikasi,
      batasAkhir: payload.batasAkhir,
      linkPendaftaran: sanitizeText_(payload.linkPendaftaran || ''),
      kontakHrd: sanitizeText_(payload.kontakHrd),
      status: enforcedStatus,
      kuota: payload.kuota ? Number(payload.kuota) : ''
    });
    created.jurusanDibutuhkan = payload.jurusanDibutuhkan || [];
    if (enforcedStatus === 'Pending') {
      createNotification_('', 'ADMIN_BKK', 'Verifikasi Lowongan Baru', created.namaPerusahaan + ' mengajukan lowongan "' + created.posisi + '".', '/dashboard/lowongan');
    }
    logActivity_(actor, 'TAMBAH_LOWONGAN', 'BKK', created.posisi + ' (' + enforcedStatus + ')');
    return ok_(created, enforcedStatus === 'Pending' ? 'Lowongan dikirim dan menunggu verifikasi Admin BKK.' : 'Lowongan kerja berhasil diterbitkan.');
  } catch (e) {
    return fail_(e);
  }
}

function updateJobVacancy(token, id, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
    var existing = readAllRows_('JOB_VACANCIES').filter(function (j) { return String(j.id) === String(id); })[0];
    if (!existing) throw new Error('Lowongan tidak ditemukan.');
    if (actor.role === 'PERUSAHAAN' && String(existing.companyId) !== String(actor.companyId)) {
      throw new Error('Anda hanya dapat mengubah lowongan perusahaan Anda sendiri.');
    }
    var patch = {};
    if (actor.role !== 'PERUSAHAAN' && payload.companyId !== undefined) patch.companyId = payload.companyId;
    if (payload.namaPerusahaan !== undefined) patch.namaPerusahaan = sanitizeText_(payload.namaPerusahaan);
    if (payload.logoUrl !== undefined) patch.logoUrl = sanitizeText_(payload.logoUrl);
    if (payload.posisi !== undefined) patch.posisi = sanitizeText_(payload.posisi);
    if (payload.categoryId !== undefined) patch.categoryId = payload.categoryId;
    if (payload.kategoriNama !== undefined) patch.kategoriNama = sanitizeText_(payload.kategoriNama);
    if (payload.deskripsi !== undefined) patch.deskripsi = sanitizeText_(payload.deskripsi);
    if (payload.kualifikasi !== undefined) patch.kualifikasi = sanitizeText_(payload.kualifikasi);
    if (payload.persyaratan !== undefined) patch.persyaratan = sanitizeText_(payload.persyaratan);
    if (Array.isArray(payload.jurusanDibutuhkan)) {
      patch.jurusanDibutuhkanJson = JSON.stringify(payload.jurusanDibutuhkan);
    }
    if (payload.lokasiKerja !== undefined) patch.lokasiKerja = sanitizeText_(payload.lokasiKerja);
    if (payload.jenisPekerjaan !== undefined) patch.jenisPekerjaan = payload.jenisPekerjaan;
    if (payload.tanggalPublikasi !== undefined) patch.tanggalPublikasi = payload.tanggalPublikasi;
    if (payload.batasAkhir !== undefined) patch.batasAkhir = payload.batasAkhir;
    if (payload.linkPendaftaran !== undefined) patch.linkPendaftaran = sanitizeText_(payload.linkPendaftaran);
    if (payload.kontakHrd !== undefined) patch.kontakHrd = sanitizeText_(payload.kontakHrd);
    var nextBatasAkhir = patch.batasAkhir !== undefined ? patch.batasAkhir : existing.batasAkhir;
    var nextStatus = existing.status;
    if (payload.status !== undefined) {
      nextStatus = actor.role === 'PERUSAHAAN'
        ? (payload.status === 'Closed' ? 'Closed' : existing.status)
        : payload.status;
    }
    if ((nextStatus === 'Active' || nextStatus === 'Expired') && isJobDeadlinePassed_(nextBatasAkhir)) {
      nextStatus = 'Closed';
    }
    patch.status = nextStatus;
    var updated = updateRowById_('JOB_VACANCIES', id, patch);
    updated.jurusanDibutuhkan = updated.jurusanDibutuhkanJson ? JSON.parse(updated.jurusanDibutuhkanJson) : [];
    logActivity_(actor, 'EDIT_LOWONGAN', 'BKK', 'Memperbarui lowongan ' + updated.posisi);
    return ok_(updated, 'Lowongan kerja berhasil diperbarui.');
  } catch (e) {
    return fail_(e);
  }
}

function verifyJobVacancy(token, id, approve, catatan) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    var existing = readAllRows_('JOB_VACANCIES').filter(function (j) { return String(j.id) === String(id); })[0];
    if (!existing) throw new Error('Lowongan tidak ditemukan.');
    var passed = isJobDeadlinePassed_(existing.batasAkhir);
    var nextStatus = approve ? (passed ? 'Closed' : 'Active') : 'Rejected';
    var updated = updateRowById_('JOB_VACANCIES', id, {
      status: nextStatus,
      catatanVerifikasi: sanitizeText_(catatan || '')
    });
    logActivity_(actor, 'VERIFIKASI_LOWONGAN', 'BKK', 'Lowongan ' + id + ' -> ' + updated.status);
    return ok_(updated);
  } catch (e) {
    return fail_(e);
  }
}

function deleteJobVacancy(token, id) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
    var existing = readAllRows_('JOB_VACANCIES').filter(function (j) { return String(j.id) === String(id); })[0];
    if (!existing) throw new Error('Lowongan tidak ditemukan.');
    if (actor.role === 'PERUSAHAAN' && String(existing.companyId) !== String(actor.companyId)) {
      throw new Error('Anda hanya dapat menghapus lowongan perusahaan Anda sendiri.');
    }
    deleteRowById_('JOB_VACANCIES', id);
    logActivity_(actor, 'HAPUS_LOWONGAN', 'BKK', 'Menghapus lowongan ' + existing.posisi);
    return ok_(null, 'Lowongan kerja berhasil dihapus.');
  } catch (e) {
    return fail_(e);
  }
}

function hydrateJobApplication_(app) {
  if (!app) return app;
  var copy = Object.assign({}, app);
  if (copy.alumniKeahlianJson && !Array.isArray(copy.alumniKeahlian)) {
    try {
      copy.alumniKeahlian = JSON.parse(copy.alumniKeahlianJson);
    } catch (err) {
      copy.alumniKeahlian = [];
    }
  } else if (!Array.isArray(copy.alumniKeahlian)) {
    copy.alumniKeahlian = [];
  }
  if (copy.attachedCertificatesJson && !Array.isArray(copy.attachedCertificates)) {
    try {
      copy.attachedCertificates = JSON.parse(copy.attachedCertificatesJson);
    } catch (err2) {
      copy.attachedCertificates = [];
    }
  } else if (!Array.isArray(copy.attachedCertificates)) {
    copy.attachedCertificates = [];
  }
  return copy;
}

function getJobApplications(token) {
  try {
    var actor = requireAuth_(token);
    var rows = readAllRows_('JOB_APPLICATIONS');
    if (actor.role === 'ALUMNI') {
      rows = actor.alumniId
        ? rows.filter(function (a) { return String(a.alumniId) === String(actor.alumniId); })
        : [];
    } else if (actor.role === 'PERUSAHAAN') {
      var myJobIds = {};
      readAllRows_('JOB_VACANCIES').forEach(function (j) {
        if (String(j.companyId) === String(actor.companyId)) myJobIds[j.id] = true;
      });
      rows = rows.filter(function (a) { return Boolean(myJobIds[a.jobId]); });
    } else if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'ADMIN_UTAMA' && actor.role !== 'ADMIN_BKK') {
      rows = [];
    }
    return ok_(rows.map(hydrateJobApplication_));
  } catch (e) {
    return fail_(e);
  }
}

function createJobApplication(token, payload) {
  try {
    var actor = requireAuth_(token, ['ALUMNI']);
    var alumni = readAllRows_('ALUMNI').filter(function (a) { return String(a.id) === String(actor.alumniId); })[0];
    if (!alumni) throw new Error('Data profil alumni tidak ditemukan.');
    if (alumni.verifikasiStatus !== 'Terverifikasi') {
      throw new Error('Akun alumni Anda harus terverifikasi Admin sebelum melamar.');
    }
    var job = readAllRows_('JOB_VACANCIES').filter(function (j) { return String(j.id) === String(payload.jobId); })[0];
    if (!job || job.status !== 'Active' || isJobDeadlinePassed_(job.batasAkhir)) {
      if (job && job.status === 'Active' && isJobDeadlinePassed_(job.batasAkhir)) {
        updateRowById_('JOB_VACANCIES', job.id, { status: 'Closed' });
      }
      throw new Error('Lowongan tidak tersedia atau sudah ditutup.');
    }
    var duplicate = readAllRows_('JOB_APPLICATIONS').filter(function (app) {
      return String(app.jobId) === String(job.id) && String(app.alumniId) === String(alumni.id);
    })[0];
    if (duplicate) {
      throw new Error('Anda sudah melamar pada lowongan ini sebelumnya.');
    }

    var safeAssetFn = typeof sanitizeAlumniAssetUrl_ === 'function'
      ? sanitizeAlumniAssetUrl_
      : function (u) { return sanitizeText_(u || ''); };
    var rawCv = payload.cvUrl || alumni.cvUrl || '#cv-uploaded.pdf';
    var keahlianList = Array.isArray(payload.keahlian)
      ? payload.keahlian
      : (alumni.keahlianJson ? JSON.parse(alumni.keahlianJson || '[]') : []);
    var certList = Array.isArray(payload.attachedCertificates)
      ? payload.attachedCertificates
      : (alumni.sertifikatListJson ? JSON.parse(alumni.sertifikatListJson || '[]') : []);

    var created = insertRow_('JOB_APPLICATIONS', {
      id: 'APP-' + Utilities.getUuid().slice(0, 8),
      jobId: job.id,
      alumniId: alumni.id,
      alumniNama: alumni.namaLengkap,
      alumniNisn: alumni.nisn,
      alumniJurusan: alumni.jurusan,
      alumniTahunLulus: alumni.tahunLulus,
      posisiDilamar: job.posisi,
      namaPerusahaan: job.namaPerusahaan,
      cvUrl: safeAssetFn(rawCv),
      cvFileName: sanitizeText_(payload.cvFileName || alumni.cvFileName || 'CV_Alumni.pdf'),
      suratLamaran: sanitizeText_(requireNonEmpty_(payload.suratLamaran, 'Surat lamaran')),
      tanggalPendaftaran: Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd'),
      statusSeleksi: 'Diajukan',
      catatanAdmin: '',
      buktiPenyaluran: '',
      penyaluranTerverifikasi: false,
      alumniEmail: sanitizeText_(payload.email || alumni.email || ''),
      alumniWhatsapp: sanitizeText_(payload.nomorWhatsapp || alumni.nomorWhatsapp || ''),
      alumniAlamat: sanitizeText_(payload.alamat || alumni.alamat || ''),
      alumniKeahlianJson: JSON.stringify(keahlianList),
      attachedCertificatesJson: JSON.stringify(certList.map(function (c) {
        return {
          id: String(c.id || ''),
          nama: sanitizeText_(c.nama || ''),
          penerbit: sanitizeText_(c.penerbit || ''),
          tahun: Number(c.tahun) || new Date().getFullYear(),
          fileUrl: safeAssetFn(c.fileUrl),
          fileName: sanitizeText_(c.fileName || '')
        };
      }))
    });
    logActivity_(actor, 'KIRIM_LAMARAN', 'BKK', alumni.namaLengkap + ' melamar ' + job.posisi);
    return ok_(hydrateJobApplication_(created), 'Lamaran berhasil dikirim ke BKK & Perusahaan.');
  } catch (e) {
    return fail_(e);
  }
}

function updateApplicationStatus(token, id, statusSeleksi, catatanAdmin, verifikasiPenyaluran, buktiPenyaluran) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
    var patch = {
      statusSeleksi: statusSeleksi,
      catatanAdmin: sanitizeText_(catatanAdmin || ''),
      buktiPenyaluran: sanitizeText_(buktiPenyaluran || '')
    };
    var isBkk = actor.role === 'SUPER_ADMIN' || actor.role === 'ADMIN_UTAMA' || actor.role === 'ADMIN_BKK';
    if (isBkk && statusSeleksi === 'Diterima' && verifikasiPenyaluran) {
      patch.penyaluranTerverifikasi = true;
    }
    var updated = updateRowById_('JOB_APPLICATIONS', id, patch);

    if (patch.penyaluranTerverifikasi) {
      var jobRows = readAllRows_('JOB_VACANCIES');
      var matchedJob = jobRows.filter(function (j) { return j.id === updated.jobId; })[0];
      var updatedAlumni = updateRowById_('ALUMNI', updated.alumniId, {
        statusPekerjaanSaatIni: 'Bekerja',
        perusahaanSaatIni: updated.namaPerusahaan,
        companyIdSaatIni: matchedJob ? matchedJob.companyId : '',
        jabatanSaatIni: updated.posisiDilamar,
        sedangMencariKerja: false,
        sumberVerifikasi: 'Penyaluran BKK (' + (buktiPenyaluran || 'Terverifikasi') + ')',
        tanggalVerifikasiStatus: new Date().toISOString().slice(0, 10)
      });
      if (typeof syncAlumniToTracer_ === 'function') {
        syncAlumniToTracer_(updatedAlumni, actor);
      }
    }
    logActivity_(actor, 'UPDATE_LAMARAN', 'BKK', 'Lamaran ' + id + ' -> ' + statusSeleksi);
    return ok_(hydrateJobApplication_(updated));
  } catch (e) {
    return fail_(e);
  }
}

function deleteJobApplication(token, id) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    deleteRowById_('JOB_APPLICATIONS', id);
    logActivity_(actor, 'HAPUS_LAMARAN', 'BKK', 'Menghapus lamaran ID ' + id);
    return ok_(null, 'Data lamaran berhasil dihapus.');
  } catch (e) {
    return fail_(e);
  }
}

function getCareerEvents() {
  try {
    var rows = readAllRows_('CAREER_EVENTS').map(function (evt) {
      if (evt.perusahaanPesertaIdsJson && !Array.isArray(evt.perusahaanPesertaIds)) {
        try {
          evt.perusahaanPesertaIds = JSON.parse(evt.perusahaanPesertaIdsJson);
        } catch (err) {
          evt.perusahaanPesertaIds = [];
        }
      } else if (!evt.perusahaanPesertaIds) {
        evt.perusahaanPesertaIds = [];
      }
      return evt;
    });
    return ok_(rows);
  } catch (e) {
    return fail_(e);
  }
}

function createCareerEvent(token, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    var created = insertRow_('CAREER_EVENTS', {
      id: 'EVT-' + Utilities.getUuid().slice(0, 8),
      judul: sanitizeText_(requireNonEmpty_(payload.judul, 'Judul agenda')),
      jenis: payload.jenis || 'Job Fair',
      tanggal: payload.tanggal,
      waktu: sanitizeText_(payload.waktu || ''),
      lokasi: sanitizeText_(payload.lokasi || ''),
      perusahaanPesertaIdsJson: JSON.stringify(payload.perusahaanPesertaIds || []),
      deskripsi: sanitizeText_(payload.deskripsi || ''),
      kuota: payload.kuota ? Number(payload.kuota) : '',
      dokumentasiUrl: sanitizeText_(payload.dokumentasiUrl || ''),
      laporanRingkas: sanitizeText_(payload.laporanRingkas || ''),
      status: payload.status || 'Akan Datang'
    });
    created.perusahaanPesertaIds = payload.perusahaanPesertaIds || [];
    logActivity_(actor, 'TAMBAH_JOB_FAIR', 'BKK', 'Menambah agenda: ' + created.judul);
    return ok_(created, 'Agenda karir berhasil ditambahkan.');
  } catch (e) {
    return fail_(e);
  }
}

function updateCareerEvent(token, id, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    var patch = {};
    if (payload.judul !== undefined) patch.judul = sanitizeText_(payload.judul);
    if (payload.jenis !== undefined) patch.jenis = payload.jenis;
    if (payload.tanggal !== undefined) patch.tanggal = payload.tanggal;
    if (payload.waktu !== undefined) patch.waktu = sanitizeText_(payload.waktu);
    if (payload.lokasi !== undefined) patch.lokasi = sanitizeText_(payload.lokasi);
    if (Array.isArray(payload.perusahaanPesertaIds)) {
      patch.perusahaanPesertaIdsJson = JSON.stringify(payload.perusahaanPesertaIds);
    }
    if (payload.deskripsi !== undefined) patch.deskripsi = sanitizeText_(payload.deskripsi);
    if (payload.kuota !== undefined) patch.kuota = payload.kuota ? Number(payload.kuota) : '';
    if (payload.dokumentasiUrl !== undefined) patch.dokumentasiUrl = sanitizeText_(payload.dokumentasiUrl);
    if (payload.laporanRingkas !== undefined) patch.laporanRingkas = sanitizeText_(payload.laporanRingkas);
    if (payload.status !== undefined) patch.status = payload.status;
    var updated = updateRowById_('CAREER_EVENTS', id, patch);
    updated.perusahaanPesertaIds = updated.perusahaanPesertaIdsJson ? JSON.parse(updated.perusahaanPesertaIdsJson) : [];
    logActivity_(actor, 'EDIT_JOB_FAIR', 'BKK', 'Memperbarui agenda: ' + updated.judul);
    return ok_(updated, 'Agenda karir berhasil diperbarui.');
  } catch (e) {
    return fail_(e);
  }
}

function deleteCareerEvent(token, id) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    deleteRowById_('CAREER_EVENTS', id);
    readAllRows_('EVENT_REGISTRATIONS').forEach(function (reg) {
      if (String(reg.eventId) === String(id)) {
        deleteRowById_('EVENT_REGISTRATIONS', reg.id);
      }
    });
    logActivity_(actor, 'HAPUS_JOB_FAIR', 'BKK', 'Menghapus agenda ID ' + id);
    return ok_(null, 'Agenda karir berhasil dihapus.');
  } catch (e) {
    return fail_(e);
  }
}

function registerForEvent(token, eventId) {
  try {
    var actor = requireAuth_(token, ['ALUMNI', 'SISWA']);
    var regs = readAllRows_('EVENT_REGISTRATIONS');
    var dup = regs.some(function (r) {
      return String(r.eventId) === String(eventId) && String(r.email).toLowerCase() === String(actor.email).toLowerCase();
    });
    if (dup) throw new Error('Anda sudah terdaftar pada kegiatan ini.');
    insertRow_('EVENT_REGISTRATIONS', {
      id: 'EVR-' + Utilities.getUuid().slice(0, 8),
      eventId: eventId,
      alumniId: actor.alumniId || actor.id,
      namaPeserta: actor.nama,
      email: actor.email,
      nomorWhatsapp: '-',
      statusHadir: 'Terdaftar'
    });
    return ok_(null, 'Pendaftaran kegiatan BKK berhasil.');
  } catch (e) {
    return fail_(e);
  }
}

function getRecruitmentSchedules() {
  try {
    return ok_(readAllRows_('RECRUITMENT_SCHEDULES'));
  } catch (e) {
    return fail_(e);
  }
}

function createRecruitmentSchedule(token, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
    var companyId = actor.role === 'PERUSAHAAN' ? actor.companyId : payload.companyId;
    var created = insertRow_('RECRUITMENT_SCHEDULES', {
      id: 'REC-' + Utilities.getUuid().slice(0, 8),
      jobId: payload.jobId || '',
      companyId: companyId || '',
      namaPerusahaan: sanitizeText_(payload.namaPerusahaan || ''),
      posisi: sanitizeText_(requireNonEmpty_(payload.posisi, 'Posisi rekrutmen')),
      tahap: sanitizeText_(requireNonEmpty_(payload.tahap, 'Tahap rekrutmen')),
      tanggal: payload.tanggal,
      waktu: sanitizeText_(payload.waktu || ''),
      lokasi: sanitizeText_(payload.lokasi || ''),
      pic: sanitizeText_(payload.pic || ''),
      status: payload.status || 'Terjadwal'
    });
    logActivity_(actor, 'TAMBAH_JADWAL_REKRUTMEN', 'BKK', 'Menambah jadwal rekrutmen: ' + created.posisi);
    return ok_(created, 'Jadwal rekrutmen berhasil ditambahkan.');
  } catch (e) {
    return fail_(e);
  }
}

function updateRecruitmentSchedule(token, id, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
    var existing = readAllRows_('RECRUITMENT_SCHEDULES').filter(function (s) { return String(s.id) === String(id); })[0];
    if (!existing) throw new Error('Jadwal rekrutmen tidak ditemukan.');
    if (actor.role === 'PERUSAHAAN' && String(existing.companyId) !== String(actor.companyId)) {
      throw new Error('Anda hanya dapat mengubah jadwal perusahaan Anda sendiri.');
    }
    var patch = {};
    if (payload.jobId !== undefined) patch.jobId = payload.jobId;
    if (actor.role !== 'PERUSAHAAN' && payload.companyId !== undefined) patch.companyId = payload.companyId;
    if (payload.namaPerusahaan !== undefined) patch.namaPerusahaan = sanitizeText_(payload.namaPerusahaan);
    if (payload.posisi !== undefined) patch.posisi = sanitizeText_(payload.posisi);
    if (payload.tahap !== undefined) patch.tahap = sanitizeText_(payload.tahap);
    if (payload.tanggal !== undefined) patch.tanggal = payload.tanggal;
    if (payload.waktu !== undefined) patch.waktu = sanitizeText_(payload.waktu);
    if (payload.lokasi !== undefined) patch.lokasi = sanitizeText_(payload.lokasi);
    if (payload.pic !== undefined) patch.pic = sanitizeText_(payload.pic);
    if (payload.status !== undefined) patch.status = payload.status;
    var updated = updateRowById_('RECRUITMENT_SCHEDULES', id, patch);
    logActivity_(actor, 'EDIT_JADWAL_REKRUTMEN', 'BKK', 'Memperbarui jadwal rekrutmen: ' + updated.posisi);
    return ok_(updated, 'Jadwal rekrutmen berhasil diperbarui.');
  } catch (e) {
    return fail_(e);
  }
}

function deleteRecruitmentSchedule(token, id) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'PERUSAHAAN']);
    var existing = readAllRows_('RECRUITMENT_SCHEDULES').filter(function (s) { return String(s.id) === String(id); })[0];
    if (!existing) throw new Error('Jadwal rekrutmen tidak ditemukan.');
    if (actor.role === 'PERUSAHAAN' && String(existing.companyId) !== String(actor.companyId)) {
      throw new Error('Anda hanya dapat menghapus jadwal perusahaan Anda sendiri.');
    }
    deleteRowById_('RECRUITMENT_SCHEDULES', id);
    logActivity_(actor, 'HAPUS_JADWAL_REKRUTMEN', 'BKK', 'Menghapus jadwal rekrutmen ID ' + id);
    return ok_(null, 'Jadwal rekrutmen berhasil dihapus.');
  } catch (e) {
    return fail_(e);
  }
}
