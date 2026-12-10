/**
 * AlumniService.gs
 * Sumber data tunggal ALUMNI, validasi registrasi tanpa duplikasi, verifikasi admin, dan proteksi data lulusan.
 */

function normalizeAlumniWorkStatus_(val) {
  if (!val) return '';
  var cleaned = String(val).trim().toLowerCase();
  if (!cleaned) return '';
  if (cleaned === 'bekerja' || cleaned.indexOf('kerja') !== -1) {
    if (cleaned.indexOf('mencari') !== -1 || cleaned.indexOf('cari') !== -1 || cleaned.indexOf('belum') !== -1) {
      return 'Mencari pekerjaan';
    }
    return 'Bekerja';
  }
  if (cleaned.indexOf('kuliah') !== -1 || cleaned.indexOf('studi') !== -1 || cleaned.indexOf('pendidikan') !== -1) {
    return 'Melanjutkan pendidikan';
  }
  if (cleaned.indexOf('wirausaha') !== -1 || cleaned.indexOf('usaha') !== -1) return 'Berwirausaha';
  if (cleaned.indexOf('cari') !== -1 || cleaned.indexOf('belum') !== -1 || cleaned.indexOf('lain') !== -1) {
    return 'Mencari pekerjaan';
  }
  return String(val).trim();
}

function hydrateAlumni_(row) {
  if (!row) return row;
  var copy = Object.assign({}, row);
  var strFields = [
    'id', 'userId', 'namaLengkap', 'nisn', 'nis', 'jurusan', 'jenisKelamin',
    'tempatLahir', 'tanggalLahir', 'email', 'nomorWhatsapp', 'alamat',
    'fotoProfil', 'cvUrl', 'cvFileName', 'verifikasiStatus', 'catatanVerifikasi',
    'statusPekerjaanSaatIni', 'perusahaanSaatIni', 'companyIdSaatIni',
    'jabatanSaatIni', 'sumberVerifikasi', 'tanggalVerifikasiStatus'
  ];
  strFields.forEach(function (f) {
    copy[f] = copy[f] !== undefined && copy[f] !== null ? String(copy[f]) : '';
  });
  copy.tahunLulus = Number(copy.tahunLulus || 0);
  copy.sedangMencariKerja = copy.sedangMencariKerja === true || copy.sedangMencariKerja === 'true';
  try {
    copy.keahlian = copy.keahlianJson ? JSON.parse(copy.keahlianJson) : (Array.isArray(copy.keahlian) ? copy.keahlian : []);
  } catch (e) {
    copy.keahlian = [];
  }
  try {
    copy.sertifikatList = copy.sertifikatListJson ? JSON.parse(copy.sertifikatListJson) : (Array.isArray(copy.sertifikatList) ? copy.sertifikatList : []);
  } catch (e2) {
    copy.sertifikatList = [];
  }
  try {
    copy.statusRiwayat = copy.statusRiwayatJson ? JSON.parse(copy.statusRiwayatJson) : (Array.isArray(copy.statusRiwayat) ? copy.statusRiwayat : []);
  } catch (e3) {
    copy.statusRiwayat = [];
  }
  return copy;
}

function hydrateAlumniEducation_(row) {
  if (!row) return row;
  var copy = Object.assign({}, row);
  ['id', 'alumniId', 'jenjang', 'institusi', 'programStudi'].forEach(function (f) {
    copy[f] = copy[f] !== undefined && copy[f] !== null ? String(copy[f]) : '';
  });
  copy.tahunMasuk = Number(copy.tahunMasuk || 0);
  copy.tahunLulus = copy.tahunLulus ? Number(copy.tahunLulus) : undefined;
  copy.masihAktif = copy.masihAktif === true || copy.masihAktif === 'true';
  return copy;
}

function hydrateAlumniEmployment_(row) {
  if (!row) return row;
  var copy = Object.assign({}, row);
  ['id', 'alumniId', 'companyId', 'namaPerusahaan', 'jabatan', 'bidangPekerjaan', 'lokasiKerja', 'sumberData'].forEach(function (f) {
    copy[f] = copy[f] !== undefined && copy[f] !== null ? String(copy[f]) : '';
  });
  copy.tahunMulai = Number(copy.tahunMulai || 0);
  copy.tahunSelesai = copy.tahunSelesai ? Number(copy.tahunSelesai) : undefined;
  copy.masihBekerja = copy.masihBekerja === true || copy.masihBekerja === 'true';
  return copy;
}

function syncStudyToEducation_(alumniObj, institusi, programStudi, jenjang) {
  var cleanInst = String(institusi || '').trim();
  if (!cleanInst || !alumniObj || !alumniObj.id) return false;
  var cleanProdi = String(programStudi || '').trim();
  var normInst = cleanInst.toLowerCase();
  var existingList = readAllRows_('ALUMNI_EDUCATION');
  var existing = existingList.filter(function (ed) {
    return String(ed.alumniId) === String(alumniObj.id) && String(ed.institusi || '').trim().toLowerCase() === normInst;
  })[0];
  if (existing) {
    var patch = {};
    if (cleanProdi && cleanProdi !== 'Mahasiswa' && existing.programStudi !== cleanProdi) {
      patch.programStudi = cleanProdi;
    }
    if (!existing.masihAktif || existing.masihAktif === 'false') {
      patch.masihAktif = true;
    }
    if (Object.keys(patch).length > 0) {
      updateRowById_('ALUMNI_EDUCATION', existing.id, patch);
      return true;
    }
    return false;
  }
  insertRow_('ALUMNI_EDUCATION', {
    id: 'EDU-' + Utilities.getUuid().slice(0, 8),
    alumniId: alumniObj.id,
    jenjang: String(jenjang || 'S1 / D4').trim(),
    institusi: cleanInst,
    programStudi: cleanProdi && cleanProdi !== 'Mahasiswa' ? cleanProdi : '-',
    tahunMasuk: Number(alumniObj.tahunLulus) || new Date().getFullYear(),
    tahunLulus: '',
    masihAktif: true
  });
  return true;
}

function getAlumni(token) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
    var rows = readAllRows_('ALUMNI').map(hydrateAlumni_);
    if (actor.role === 'ALUMNI') {
      rows = rows.filter(function (a) { return String(a.id) === String(actor.alumniId); });
    }
    return ok_(rows);
  } catch (e) {
    return fail_(e);
  }
}

function registerAlumni(payload) {
  try {
    var email = validateEmail_(payload.email);
    var nisn = requireNonEmpty_(payload.nisn, 'NISN');
    var nis = requireNonEmpty_(payload.nis, 'NIS');
    var namaLengkap = sanitizeText_(requireNonEmpty_(payload.namaLengkap, 'Nama lengkap'));
    var password = requireNonEmpty_(payload.password, 'Kata sandi');
    if (password.length < 8) throw new Error('Kata sandi minimal 8 karakter.');

    var existingAlumni = readAllRows_('ALUMNI');
    var dup = existingAlumni.some(function (a) {
      return String(a.nisn) === nisn || String(a.nis) === nis || String(a.email).toLowerCase() === email;
    });
    if (dup) throw new Error('NISN, NIS, atau Email sudah terdaftar. Duplikasi tidak diizinkan.');

    var alumniId = 'ALM-' + Utilities.getUuid().slice(0, 8);
    var userId = 'USR-' + Utilities.getUuid().slice(0, 8);
    var salt = generateSalt_();

    insertRow_('USERS', {
      id: userId,
      nama: namaLengkap,
      email: email,
      passwordHash: hashPassword_(password, salt),
      salt: salt,
      role: 'ALUMNI',
      status: 'Pending',
      alumniId: alumniId,
      failedAttempts: 0
    });

    var created = insertRow_('ALUMNI', {
      id: alumniId,
      userId: userId,
      namaLengkap: namaLengkap,
      nisn: nisn,
      nis: nis,
      tahunLulus: Number(payload.tahunLulus),
      jurusan: sanitizeText_(payload.jurusan),
      jenisKelamin: payload.jenisKelamin,
      tempatLahir: sanitizeText_(payload.tempatLahir || ''),
      tanggalLahir: payload.tanggalLahir || '',
      email: email,
      nomorWhatsapp: sanitizeText_(payload.nomorWhatsapp),
      alamat: sanitizeText_(payload.alamat),
      keahlianJson: JSON.stringify([]),
      sertifikatListJson: JSON.stringify([]),
      verifikasiStatus: 'Menunggu',
      sedangMencariKerja: true,
      statusRiwayatJson: JSON.stringify([{
        tanggal: new Date().toISOString().slice(0, 10),
        statusLama: 'Baru mendaftar',
        statusBaru: 'Menunggu verifikasi admin',
        sumber: 'Registrasi Portal Alumni',
        oleh: namaLengkap
      }])
    });

    createNotification_('', 'ADMIN_BKK', 'Verifikasi Alumni Baru', namaLengkap + ' (NISN: ' + nisn + ') mendaftar dan menunggu verifikasi.', '/dashboard/alumni');
    return ok_(hydrateAlumni_(created), 'Pendaftaran berhasil dan menunggu verifikasi Admin BKK & Alumni.');
  } catch (e) {
    return fail_(e);
  }
}

function verifyAlumni(token, id, status, catatan) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    var existing = readAllRows_('ALUMNI').filter(function (a) { return String(a.id) === String(id); })[0];
    if (!existing) throw new Error('Data alumni tidak ditemukan.');
    var hydrated = hydrateAlumni_(existing);
    var riwayat = Array.isArray(hydrated.statusRiwayat) ? hydrated.statusRiwayat.slice() : [];
    riwayat.unshift({
      tanggal: new Date().toISOString().slice(0, 10),
      statusLama: 'Menunggu verifikasi',
      statusBaru: 'Verifikasi: ' + status,
      sumber: 'Admin BKK & Alumni',
      oleh: actor.nama,
      catatan: sanitizeText_(catatan || '')
    });
    var alumni = updateRowById_('ALUMNI', id, {
      verifikasiStatus: status,
      catatanVerifikasi: sanitizeText_(catatan || ''),
      statusRiwayatJson: JSON.stringify(riwayat)
    });
    if (alumni.userId) {
      updateRowById_('USERS', alumni.userId, {
        status: status === 'Terverifikasi' ? 'Active' : (status === 'Ditolak' ? 'Suspended' : 'Pending')
      });
    }
    logActivity_(actor, 'VERIFIKASI_ALUMNI', 'Alumni', 'Alumni ' + id + ' -> ' + status);
    return ok_(hydrateAlumni_(alumni));
  } catch (e) {
    return fail_(e);
  }
}

function sanitizeAlumniAssetUrl_(url) {
  var raw = String(url || '').trim();
  if (!raw) return '';
  var lower = raw.toLowerCase();
  if (lower.indexOf('javascript:') === 0) return '';
  if (raw.indexOf('#') === 0) return raw;
  if (typeof sanitizeMediaOrPdfUrl_ === 'function') {
    return sanitizeMediaOrPdfUrl_(raw);
  }
  if (
    lower.indexOf('https://') === 0 ||
    lower.indexOf('http://') === 0 ||
    raw.indexOf('/') === 0 ||
    /^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,/i.test(raw) ||
    /^data:application\/pdf;base64,/i.test(raw)
  ) {
    return raw;
  }
  return '';
}

function updateAlumniProfile(token, id, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
    if (actor.role === 'ALUMNI' && String(actor.alumniId) !== String(id)) {
      throw new Error('Anda hanya dapat mengubah profil Anda sendiri.');
    }
    var existing = readAllRows_('ALUMNI').filter(function (a) { return String(a.id) === String(id); })[0];
    if (!existing) throw new Error('Alumni tidak ditemukan.');

    var safePatch = Object.assign({}, payload || {});
    if (actor.role === 'ALUMNI' && existing.verifikasiStatus === 'Terverifikasi') {
      delete safePatch.namaLengkap;
      delete safePatch.nisn;
      delete safePatch.nis;
      delete safePatch.tahunLulus;
      delete safePatch.jurusan;
      delete safePatch.verifikasiStatus;
    }
    if (safePatch.fotoProfil !== undefined) {
      safePatch.fotoProfil = sanitizeAlumniAssetUrl_(safePatch.fotoProfil);
    }
    if (safePatch.cvUrl !== undefined) {
      safePatch.cvUrl = sanitizeAlumniAssetUrl_(safePatch.cvUrl);
    }
    if (safePatch.cvFileName !== undefined) {
      safePatch.cvFileName = sanitizeText_(safePatch.cvFileName || '');
    }
    if (Array.isArray(safePatch.keahlian)) {
      safePatch.keahlianJson = JSON.stringify(safePatch.keahlian.map(function (k) { return sanitizeText_(k); }));
      delete safePatch.keahlian;
    }
    if (Array.isArray(safePatch.sertifikatList)) {
      var cleanCerts = safePatch.sertifikatList.map(function (c) {
        return {
          id: String(c.id || ('CRT-' + Utilities.getUuid().slice(0, 8))),
          nama: sanitizeText_(c.nama || ''),
          penerbit: sanitizeText_(c.penerbit || ''),
          tahun: Number(c.tahun) || new Date().getFullYear(),
          fileUrl: sanitizeAlumniAssetUrl_(c.fileUrl),
          fileName: sanitizeText_(c.fileName || ''),
          uploadedAt: c.uploadedAt || ''
        };
      });
      safePatch.sertifikatListJson = JSON.stringify(cleanCerts);
      delete safePatch.sertifikatList;
    }
    if (safePatch.statusPekerjaanSaatIni !== undefined) {
      safePatch.statusPekerjaanSaatIni = normalizeAlumniWorkStatus_(safePatch.statusPekerjaanSaatIni);
    }
    var updated = updateRowById_('ALUMNI', id, safePatch);
    if (safePatch.fotoProfil !== undefined && updated.userId) {
      updateRowById_('USERS', updated.userId, { avatarUrl: safePatch.fotoProfil });
    }
    syncAlumniToTracer_(updated, actor);
    logActivity_(actor, 'UPDATE_PROFIL_ALUMNI', 'Alumni', 'Profil alumni ' + updated.namaLengkap + ' diperbarui.');
    return ok_(hydrateAlumni_(updated), 'Profil alumni berhasil diperbarui.');
  } catch (e) {
    return fail_(e);
  }
}

function bulkImportAlumni(token, rows, options) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error('Data impor alumni kosong.');
    }

    var opts = options || {};
    var autoVerify = opts.autoVerify !== false;
    var defaultPassword = String(opts.defaultPassword || 'Alumni123!');
    if (defaultPassword.length < 8) {
      throw new Error('Kata sandi default minimal 8 karakter.');
    }

    // Baca seluruh sheet referensi SEKALI di awal (hindari N+1 read di dalam loop)
    var existingAlumni = readAllRows_('ALUMNI');
    var existingUsers = readAllRows_('USERS');
    var companies = readAllRows_('COMPANIES');
    var settings = readAllRows_('SCHOOL_SETTINGS')[0] || {};
    var existingEdu = readAllRows_('ALUMNI_EDUCATION');
    var activePeriod = settings.tracerActivePeriod || String(new Date().getFullYear());

    var usedNisn = {};
    var usedNis = {};
    var usedEmail = {};
    existingAlumni.forEach(function (a) {
      if (a.nisn) usedNisn[String(a.nisn).trim()] = true;
      if (a.nis && String(a.nis).trim() !== '-') usedNis[String(a.nis).trim()] = true;
      if (a.email) usedEmail[String(a.email).trim().toLowerCase()] = true;
    });
    existingUsers.forEach(function (u) {
      if (u.email) usedEmail[String(u.email).trim().toLowerCase()] = true;
    });

    var companyByCleanName = {};
    companies.forEach(function (c) {
      var raw = String(c.namaPerusahaan || '').trim().toLowerCase();
      if (raw) companyByCleanName[raw] = c;
      var clean = raw.replace(/\b(pt|cv|ud|tbk|persero)\.?\s*/g, '$1 ').replace(/\s+/g, ' ').trim();
      if (clean) companyByCleanName[clean] = c;
    });

    var eduByKey = {};
    existingEdu.forEach(function (e) {
      eduByKey[String(e.alumniId) + '|' + String(e.institusi || '').toLowerCase() + '|' + String(e.programStudi || '').toLowerCase()] = true;
    });

    var usersToInsert = [];
    var alumniToInsert = [];
    var tracersToInsert = [];
    var eduToInsert = [];
    var insertedCount = 0;
    var skippedCount = 0;
    var errors = [];
    var todayIso = new Date().toISOString().slice(0, 10);
    var nowIso = new Date().toISOString();

    rows.forEach(function (item, idx) {
      var rowNumber = idx + 1;
      try {
        var nisn = String(item.nisn || '').trim();
        var nis = String(item.nis || '').trim() || nisn;
        var nama = sanitizeText_(String(item.namaLengkap || '').trim());
        var rawEmail = String(item.email || '').trim().toLowerCase();
        var email = validateEmail_(rawEmail || ((nisn.replace(/[^a-zA-Z0-9]/g, '') || ('alumni' + rowNumber)) + '@alumni.sekolah.local'));
        if (!nama || !nisn) {
          throw new Error('Nama dan NISN wajib diisi.');
        }
        if (usedNisn[nisn] || (nis !== '-' && usedNis[nis]) || usedEmail[email]) {
          throw new Error('NISN, NIS, atau Email sudah terdaftar.');
        }

        var verStatus = item.verifikasiStatus || (autoVerify ? 'Terverifikasi' : 'Menunggu');
        var alumniId = 'ALM-' + Utilities.getUuid().slice(0, 8);
        var userId = 'USR-' + Utilities.getUuid().slice(0, 8);
        var salt = generateSalt_();

        usersToInsert.push({
          id: userId,
          nama: nama,
          email: email,
          passwordHash: hashPassword_(defaultPassword, salt),
          salt: salt,
          role: 'ALUMNI',
          status: verStatus === 'Terverifikasi' ? 'Active' : (verStatus === 'Ditolak' ? 'Suspended' : 'Pending'),
          avatarUrl: '',
          alumniId: alumniId,
          companyId: '',
          failedAttempts: 0,
          createdAt: nowIso,
          updatedAt: nowIso
        });

        var statusKerja = normalizeAlumniWorkStatus_(item.statusPekerjaanSaatIni || '');
        var rawPerusahaan = sanitizeText_(item.perusahaanSaatIni || '');
        var compKey = rawPerusahaan.toLowerCase();
        var compCleanKey = compKey.replace(/\b(pt|cv|ud|tbk|persero)\.?\s*/g, '$1 ').replace(/\s+/g, ' ').trim();
        var matchedCompany = statusKerja === 'Bekerja' ? (companyByCleanName[compKey] || companyByCleanName[compCleanKey] || null) : null;
        var perusahaanFinal = statusKerja ? (matchedCompany ? matchedCompany.namaPerusahaan : rawPerusahaan) : '';
        var jabatanFinal = statusKerja ? sanitizeText_(item.jabatanSaatIni || '') : '';
        var seeking = statusKerja ? (statusKerja === 'Mencari pekerjaan' || statusKerja === 'Belum bekerja') : true;
        var tahunLulus = Number(item.tahunLulus) || new Date().getFullYear();
        var jurusan = sanitizeText_(item.jurusan || '');

        alumniToInsert.push({
          id: alumniId,
          userId: userId,
          namaLengkap: nama,
          nisn: nisn,
          nis: nis,
          tahunLulus: tahunLulus,
          jurusan: jurusan,
          jenisKelamin: item.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
          tempatLahir: sanitizeText_(item.tempatLahir || ''),
          tanggalLahir: item.tanggalLahir || '',
          email: email,
          nomorWhatsapp: sanitizeText_(item.nomorWhatsapp || '-'),
          alamat: sanitizeText_(item.alamat || '-'),
          keahlianJson: JSON.stringify([]),
          sertifikatListJson: JSON.stringify([]),
          verifikasiStatus: verStatus,
          statusPekerjaanSaatIni: statusKerja,
          perusahaanSaatIni: perusahaanFinal,
          companyIdSaatIni: matchedCompany ? matchedCompany.id : '',
          jabatanSaatIni: jabatanFinal,
          sedangMencariKerja: seeking,
          sumberVerifikasi: statusKerja ? 'Impor Massal Admin' : '',
          tanggalVerifikasiStatus: statusKerja ? todayIso : '',
          statusRiwayatJson: JSON.stringify([{
            tanggal: todayIso,
            statusLama: 'Baru ditambahkan',
            statusBaru: statusKerja || ('Verifikasi: ' + verStatus),
            sumber: 'Impor Massal CSV',
            oleh: actor.nama,
            catatan: perusahaanFinal ? ('Instansi: ' + perusahaanFinal) : ''
          }]),
          createdAt: nowIso,
          updatedAt: nowIso
        });

        if (statusKerja) {
          var isWorking = statusKerja === 'Bekerja';
          var isStudy = statusKerja === 'Melanjutkan pendidikan';
          var isEnt = statusKerja === 'Berwirausaha';
          var namaPt = isStudy ? perusahaanFinal : '';
          var prodi = isStudy ? (jabatanFinal && jabatanFinal !== 'Mahasiswa' ? jabatanFinal : '') : '';

          tracersToInsert.push({
            id: 'TRC-' + Utilities.getUuid().slice(0, 8),
            alumniId: alumniId,
            alumniNama: nama,
            tahunLulus: tahunLulus,
            kompetensiKeahlian: jurusan,
            periode: activePeriod,
            statusPengisian: verStatus === 'Terverifikasi' ? 'Terverifikasi' : 'Terkirim',
            statusSetelahLulus: statusKerja,
            companyId: isWorking && matchedCompany ? matchedCompany.id : '',
            namaPerusahaan: isWorking ? perusahaanFinal : '',
            jabatan: isWorking ? jabatanFinal : '',
            namaPerguruanTinggi: namaPt,
            programStudi: prodi,
            jenisUsaha: isEnt ? perusahaanFinal : '',
            submittedAt: nowIso,
            editHistoryJson: JSON.stringify([]),
            createdAt: nowIso,
            updatedAt: nowIso
          });

          if (isStudy && namaPt) {
            var eduKey = alumniId + '|' + namaPt.toLowerCase() + '|' + (prodi || '-').toLowerCase();
            if (!eduByKey[eduKey]) {
              eduByKey[eduKey] = true;
              eduToInsert.push({
                id: 'EDU-' + Utilities.getUuid().slice(0, 8),
                alumniId: alumniId,
                jenjang: 'S1 / D4',
                institusi: namaPt,
                programStudi: prodi || '-',
                tahunMasuk: tahunLulus,
                tahunLulus: '',
                masihAktif: true,
                createdAt: nowIso,
                updatedAt: nowIso
              });
            }
          }
        }

        usedNisn[nisn] = true;
        if (nis && nis !== '-') usedNis[nis] = true;
        usedEmail[email] = true;
        insertedCount += 1;
      } catch (rowErr) {
        skippedCount += 1;
        errors.push({
          rowNumber: rowNumber,
          label: item.namaLengkap || item.nisn || ('Baris ' + rowNumber),
          reason: rowErr.message
        });
      }
    });

    // Eksekusi Batch Append ke masing-masing sheet (1 panggilan setValues per sheet)
    insertRowsBatch_('USERS', usersToInsert);
    insertRowsBatch_('ALUMNI', alumniToInsert);
    insertRowsBatch_('TRACER_STUDY', tracersToInsert);
    insertRowsBatch_('ALUMNI_EDUCATION', eduToInsert);
    SpreadsheetApp.flush();

    logActivity_(actor, 'IMPORT_MASSAL_ALUMNI', 'Alumni', 'Impor massal batch: ' + insertedCount + ' berhasil, ' + skippedCount + ' dilewati.');
    return ok_(
      { insertedCount: insertedCount, skippedCount: skippedCount, errors: errors },
      'Berhasil mengimpor ' + insertedCount + ' data alumni.'
    );
  } catch (e) {
    return fail_(e);
  }
}

function syncAlumniToTracer_(alumniObj, actor) {
  if (!alumniObj || !alumniObj.id) return;
  var settings = readAllRows_('SCHOOL_SETTINGS')[0] || {};
  var activePeriod = settings.tracerActivePeriod || String(new Date().getFullYear());
  var tracers = readAllRows_('TRACER_STUDY');
  tracers.forEach(function (t) {
    if (String(t.alumniId) === String(alumniObj.id)) {
      updateRowById_('TRACER_STUDY', t.id, {
        alumniNama: alumniObj.namaLengkap,
        tahunLulus: Number(alumniObj.tahunLulus),
        kompetensiKeahlian: alumniObj.jurusan
      });
    }
  });
  var st = normalizeAlumniWorkStatus_(alumniObj.statusPekerjaanSaatIni);
  if (!st) return;
  var existing = tracers.filter(function (t) {
    return String(t.alumniId) === String(alumniObj.id) && String(t.periode) === String(activePeriod);
  })[0];
  var namaPerusahaan = st === 'Bekerja' ? (alumniObj.perusahaanSaatIni || '') : '';
  var jabatan = st === 'Bekerja' ? (alumniObj.jabatanSaatIni || '') : '';
  var namaPt = st === 'Melanjutkan pendidikan' ? (alumniObj.perusahaanSaatIni || (existing ? existing.namaPerguruanTinggi : '') || '') : '';
  var prodi = st === 'Melanjutkan pendidikan'
    ? (alumniObj.jabatanSaatIni && alumniObj.jabatanSaatIni !== 'Mahasiswa'
        ? alumniObj.jabatanSaatIni
        : ((existing && existing.programStudi) || alumniObj.jabatanSaatIni || ''))
    : '';
  var jenisUsaha = st === 'Berwirausaha' ? (alumniObj.perusahaanSaatIni || (existing ? existing.jenisUsaha : '') || '') : '';

  if (st === 'Melanjutkan pendidikan' && namaPt) {
    syncStudyToEducation_(alumniObj, namaPt, prodi);
  }

  var tracerPatch = {
    alumniNama: alumniObj.namaLengkap,
    tahunLulus: Number(alumniObj.tahunLulus),
    kompetensiKeahlian: alumniObj.jurusan,
    statusSetelahLulus: st,
    companyId: st === 'Bekerja' ? (alumniObj.companyIdSaatIni || '') : '',
    namaPerusahaan: namaPerusahaan,
    jabatan: jabatan,
    namaPerguruanTinggi: namaPt,
    programStudi: prodi,
    jenisUsaha: jenisUsaha,
    statusPengisian: alumniObj.verifikasiStatus === 'Terverifikasi' ? 'Terverifikasi' : 'Terkirim'
  };
  if (existing) {
    updateRowById_('TRACER_STUDY', existing.id, tracerPatch);
  } else {
    insertRow_('TRACER_STUDY', Object.assign({
      id: 'TRC-' + Utilities.getUuid().slice(0, 8),
      alumniId: alumniObj.id,
      periode: activePeriod,
      submittedAt: new Date().toISOString(),
      editHistoryJson: JSON.stringify([])
    }, tracerPatch));
  }
}

function resolveMatchedCompany_(companyId, companyName) {
  var companies = readAllRows_('COMPANIES');
  if (companyId) {
    var byId = companies.filter(function (c) { return c.id === companyId; })[0];
    if (byId) return byId;
  }
  var clean = String(companyName || '').trim().toLowerCase().replace(/\b(pt|cv|ud|tbk|persero)\.?\s*/g, '$1 ').replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  return companies.filter(function (c) {
    var cClean = String(c.namaPerusahaan || '').trim().toLowerCase().replace(/\b(pt|cv|ud|tbk|persero)\.?\s*/g, '$1 ').replace(/\s+/g, ' ').trim();
    return cClean === clean;
  })[0] || null;
}

function createAlumni(token, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    var nisn = requireNonEmpty_(payload.nisn, 'NISN');
    var nis = String(payload.nis || '').trim() || nisn;
    var nama = sanitizeText_(requireNonEmpty_(payload.namaLengkap, 'Nama lengkap'));
    var rawEmail = String(payload.email || '').trim().toLowerCase();
    var email = validateEmail_(rawEmail || (nisn.replace(/[^a-zA-Z0-9]/g, '') + '@alumni.sekolah.local'));
    var alumniId = 'ALM-' + Utilities.getUuid().slice(0, 8);
    var userId = 'USR-' + Utilities.getUuid().slice(0, 8);
    var salt = generateSalt_();
    insertRow_('USERS', {
      id: userId,
      nama: nama,
      email: email,
      passwordHash: hashPassword_(payload.password || 'Alumni123!', salt),
      salt: salt,
      role: 'ALUMNI',
      status: payload.verifikasiStatus === 'Terverifikasi' ? 'Active' : 'Pending',
      alumniId: alumniId,
      failedAttempts: 0
    });
    var st = normalizeAlumniWorkStatus_(payload.statusPekerjaanSaatIni || '');
    var matchedComp = st === 'Bekerja' ? resolveMatchedCompany_(payload.companyIdSaatIni, payload.perusahaanSaatIni) : null;
    var perusahaanNama = st ? sanitizeText_(matchedComp ? matchedComp.namaPerusahaan : (payload.perusahaanSaatIni || '')) : '';
    var created = insertRow_('ALUMNI', {
      id: alumniId,
      userId: userId,
      namaLengkap: nama,
      nisn: nisn,
      nis: nis,
      tahunLulus: Number(payload.tahunLulus),
      jurusan: sanitizeText_(payload.jurusan),
      jenisKelamin: payload.jenisKelamin,
      tempatLahir: sanitizeText_(payload.tempatLahir || ''),
      tanggalLahir: payload.tanggalLahir || '',
      email: email,
      nomorWhatsapp: sanitizeText_(payload.nomorWhatsapp || '-'),
      alamat: sanitizeText_(payload.alamat || '-'),
      keahlianJson: JSON.stringify([]),
      sertifikatListJson: JSON.stringify([]),
      verifikasiStatus: payload.verifikasiStatus || 'Terverifikasi',
      statusPekerjaanSaatIni: st,
      companyIdSaatIni: matchedComp ? matchedComp.id : '',
      perusahaanSaatIni: perusahaanNama,
      jabatanSaatIni: st ? sanitizeText_(payload.jabatanSaatIni || '') : '',
      sedangMencariKerja: st ? (st === 'Mencari pekerjaan' || st === 'Belum bekerja') : true,
      sumberVerifikasi: st ? ('Input ' + actor.role) : '',
      tanggalVerifikasiStatus: st ? new Date().toISOString().slice(0, 10) : '',
      statusRiwayatJson: JSON.stringify([{
        tanggal: new Date().toISOString().slice(0, 10),
        statusLama: 'Baru ditambahkan',
        statusBaru: st || ('Verifikasi: ' + (payload.verifikasiStatus || 'Terverifikasi')),
        sumber: 'Data Alumni Terpadu',
        oleh: actor.nama,
        catatan: perusahaanNama ? ('Instansi: ' + perusahaanNama) : ''
      }])
    });
    syncAlumniToTracer_(created, actor);
    logActivity_(actor, 'TAMBAH_ALUMNI', 'Alumni', 'Tambah alumni ' + nama);
    return ok_(hydrateAlumni_(created), 'Data alumni berhasil ditambahkan.');
  } catch (e) {
    return fail_(e);
  }
}

function updateAlumni(token, id, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    var currentRaw = readAllRows_('ALUMNI').filter(function (a) { return String(a.id) === String(id); })[0];
    if (!currentRaw) throw new Error('Data alumni tidak ditemukan.');
    var current = hydrateAlumni_(currentRaw);
    var oldStatus = current.statusPekerjaanSaatIni || 'Belum terlacak';
    var st = normalizeAlumniWorkStatus_(payload.statusPekerjaanSaatIni || '');
    var matchedComp = st === 'Bekerja' ? resolveMatchedCompany_(payload.companyIdSaatIni, payload.perusahaanSaatIni) : null;
    var perusahaanNama = st ? sanitizeText_(matchedComp ? matchedComp.namaPerusahaan : (payload.perusahaanSaatIni || '')) : '';
    var riwayat = Array.isArray(current.statusRiwayat) ? current.statusRiwayat.slice() : [];
    if (oldStatus !== (st || 'Belum terlacak')) {
      riwayat.unshift({
        tanggal: new Date().toISOString().slice(0, 10),
        statusLama: oldStatus,
        statusBaru: st || 'Belum terlacak',
        sumber: 'Edit Data Alumni Terpadu',
        oleh: actor.nama,
        catatan: perusahaanNama || ''
      });
    }
    var updated = updateRowById_('ALUMNI', id, {
      namaLengkap: sanitizeText_(payload.namaLengkap),
      nisn: String(payload.nisn || '').trim(),
      nis: String(payload.nis || '').trim() || String(payload.nisn || '').trim(),
      tahunLulus: Number(payload.tahunLulus),
      jurusan: sanitizeText_(payload.jurusan),
      jenisKelamin: payload.jenisKelamin,
      tempatLahir: sanitizeText_(payload.tempatLahir || ''),
      tanggalLahir: payload.tanggalLahir || '',
      email: validateEmail_(payload.email),
      nomorWhatsapp: sanitizeText_(payload.nomorWhatsapp || '-'),
      alamat: sanitizeText_(payload.alamat || '-'),
      verifikasiStatus: payload.verifikasiStatus || 'Terverifikasi',
      statusPekerjaanSaatIni: st,
      companyIdSaatIni: matchedComp ? matchedComp.id : '',
      perusahaanSaatIni: perusahaanNama,
      jabatanSaatIni: st ? sanitizeText_(payload.jabatanSaatIni || '') : '',
      sedangMencariKerja: st ? (st === 'Mencari pekerjaan' || st === 'Belum bekerja') : true,
      sumberVerifikasi: st ? ('Edit ' + actor.role) : '',
      tanggalVerifikasiStatus: st ? new Date().toISOString().slice(0, 10) : '',
      statusRiwayatJson: JSON.stringify(riwayat)
    });
    if (updated.userId) {
      updateRowById_('USERS', updated.userId, {
        nama: updated.namaLengkap,
        email: updated.email,
        status: updated.verifikasiStatus === 'Terverifikasi' ? 'Active' : (updated.verifikasiStatus === 'Ditolak' ? 'Suspended' : 'Pending')
      });
    }
    syncAlumniToTracer_(updated, actor);
    logActivity_(actor, 'EDIT_ALUMNI', 'Alumni', 'Edit alumni ' + id);
    return ok_(hydrateAlumni_(updated), 'Data alumni berhasil diperbarui & disinkronkan dengan Tracer Study.');
  } catch (e) {
    return fail_(e);
  }
}

function addAlumniEducation(token, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
    if (actor.role === 'ALUMNI' && String(actor.alumniId) !== String(payload && payload.alumniId)) {
      throw new Error('Akses ditolak.');
    }
    var jenjang = sanitizeText_((payload && payload.jenjang) || 'S1 / D4');
    var institusi = sanitizeText_(requireNonEmpty_(payload && payload.institusi, 'Nama perguruan tinggi/institusi'));
    var programStudi = sanitizeText_((payload && payload.programStudi) || '-');
    var masihAktif = Boolean(payload && payload.masihAktif);
    var created = insertRow_('ALUMNI_EDUCATION', {
      id: 'EDU-' + Utilities.getUuid().slice(0, 8),
      alumniId: payload.alumniId,
      jenjang: jenjang,
      institusi: institusi,
      programStudi: programStudi,
      tahunMasuk: Number((payload && payload.tahunMasuk) || new Date().getFullYear()),
      tahunLulus: (payload && payload.tahunLulus) ? Number(payload.tahunLulus) : '',
      masihAktif: masihAktif
    });

    var jenjangLower = jenjang.toLowerCase();
    var isHigherEd = jenjangLower.indexOf('smk') !== 0 && jenjangLower.indexOf('sma') !== 0 && jenjangLower.indexOf('ma') !== 0;
    var syncedToTracer = false;
    if (masihAktif && isHigherEd) {
      var alumniRaw = readAllRows_('ALUMNI').filter(function (a) { return String(a.id) === String(payload.alumniId); })[0];
      if (alumniRaw) {
        var alumni = hydrateAlumni_(alumniRaw);
        var oldStatus = alumni.statusPekerjaanSaatIni || 'Belum terlacak';
        var riwayat = Array.isArray(alumni.statusRiwayat) ? alumni.statusRiwayat.slice() : [];
        if (oldStatus !== 'Melanjutkan pendidikan' || alumni.perusahaanSaatIni !== institusi) {
          riwayat.unshift({
            tanggal: new Date().toISOString().slice(0, 10),
            statusLama: oldStatus,
            statusBaru: 'Melanjutkan pendidikan',
            sumber: 'Riwayat Pendidikan Lanjutan',
            oleh: actor.nama,
            catatan: jenjang + ' · ' + institusi + ' (' + programStudi + ')'
          });
        }
        var updatedAlumni = updateRowById_('ALUMNI', alumni.id, {
          statusPekerjaanSaatIni: 'Melanjutkan pendidikan',
          perusahaanSaatIni: institusi,
          companyIdSaatIni: '',
          jabatanSaatIni: programStudi || jenjang,
          sedangMencariKerja: false,
          sumberVerifikasi: 'Riwayat Pendidikan Lanjutan',
          tanggalVerifikasiStatus: new Date().toISOString().slice(0, 10),
          statusRiwayatJson: JSON.stringify(riwayat)
        });
        syncAlumniToTracer_(updatedAlumni, actor);
        syncedToTracer = true;
      }
    }

    return ok_(
      hydrateAlumniEducation_(created),
      syncedToTracer
        ? 'Riwayat pendidikan ditambahkan & disinkronkan ke Data Alumni serta Tracer Study (Melanjutkan pendidikan).'
        : 'Riwayat pendidikan ditambahkan.'
    );
  } catch (e) {
    return fail_(e);
  }
}

function addAlumniEmployment(token, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
    if (actor.role === 'ALUMNI' && String(actor.alumniId) !== String(payload && payload.alumniId)) {
      throw new Error('Akses ditolak.');
    }
    var created = insertRow_('ALUMNI_EMPLOYMENT', {
      id: 'EMP-' + Utilities.getUuid().slice(0, 8),
      alumniId: payload.alumniId,
      companyId: (payload && payload.companyId) || '',
      namaPerusahaan: sanitizeText_(requireNonEmpty_(payload && payload.namaPerusahaan, 'Nama perusahaan')),
      jabatan: sanitizeText_((payload && payload.jabatan) || '-'),
      bidangPekerjaan: sanitizeText_((payload && payload.bidangPekerjaan) || '-'),
      lokasiKerja: sanitizeText_((payload && payload.lokasiKerja) || '-'),
      tahunMulai: Number((payload && payload.tahunMulai) || new Date().getFullYear()),
      tahunSelesai: (payload && payload.tahunSelesai) ? Number(payload.tahunSelesai) : '',
      masihBekerja: payload && payload.masihBekerja !== undefined ? Boolean(payload.masihBekerja) : true,
      sumberData: (payload && payload.sumberData) || 'Update Profil'
    });
    return ok_(hydrateAlumniEmployment_(created), 'Riwayat pekerjaan ditambahkan.');
  } catch (e) {
    return fail_(e);
  }
}

function updateAlumniEmploymentStatusByBkk(token, alumniId, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    var existingRaw = readAllRows_('ALUMNI').filter(function (a) { return String(a.id) === String(alumniId); })[0];
    if (!existingRaw) throw new Error('Data alumni tidak ditemukan.');
    var existing = hydrateAlumni_(existingRaw);
    var oldStatus = existing.statusPekerjaanSaatIni || 'Belum terlacak';
    var nextStatus = normalizeAlumniWorkStatus_(payload && payload.statusBaru) || (payload && payload.statusBaru);
    var isWorking = nextStatus === 'Bekerja';
    var matchedComp = isWorking ? resolveMatchedCompany_(payload && payload.companyId, payload && payload.perusahaan) : null;
    var instansiNama = matchedComp ? matchedComp.namaPerusahaan : sanitizeText_((payload && payload.perusahaan) || '');

    var riwayat = Array.isArray(existing.statusRiwayat) ? existing.statusRiwayat.slice() : [];
    riwayat.unshift({
      tanggal: new Date().toISOString().slice(0, 10),
      statusLama: oldStatus,
      statusBaru: nextStatus,
      sumber: 'Verifikasi ' + actor.role,
      oleh: actor.nama,
      catatan: sanitizeText_((payload && payload.catatan) || '')
    });

    var updated = updateRowById_('ALUMNI', alumniId, {
      statusPekerjaanSaatIni: nextStatus,
      perusahaanSaatIni: instansiNama,
      companyIdSaatIni: isWorking ? (matchedComp ? matchedComp.id : ((payload && payload.companyId) || '')) : '',
      jabatanSaatIni: sanitizeText_((payload && payload.jabatan) || ''),
      sedangMencariKerja: nextStatus === 'Mencari pekerjaan' || nextStatus === 'Belum bekerja',
      sumberVerifikasi: 'Pembaruan ' + actor.role,
      tanggalVerifikasiStatus: new Date().toISOString().slice(0, 10),
      statusRiwayatJson: JSON.stringify(riwayat)
    });

    syncAlumniToTracer_(updated, actor);
    logActivity_(actor, 'UPDATE_PENYALURAN_ALUMNI', 'BKK', 'Status alumni ' + existing.namaLengkap + ' diperbarui: ' + oldStatus + ' -> ' + nextStatus + '.');
    return ok_(hydrateAlumni_(updated), 'Status alumni berhasil diperbarui & tersinkronisasi dengan Tracer Study.');
  } catch (e) {
    return fail_(e);
  }
}

function deleteAlumni(token, id) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    deleteRowById_('ALUMNI', id);
    ['TRACER_STUDY', 'ALUMNI_EDUCATION', 'ALUMNI_EMPLOYMENT', 'JOB_APPLICATIONS', 'EVENT_REGISTRATIONS'].forEach(function (sh) {
      readAllRows_(sh).forEach(function (r) {
        if (String(r.alumniId) === String(id)) deleteRowById_(sh, r.id);
      });
    });
    logActivity_(actor, 'HAPUS_ALUMNI', 'Alumni', 'Hapus alumni ' + id);
    return ok_(null, 'Data alumni berhasil dihapus.');
  } catch (e) {
    return fail_(e);
  }
}

function deleteAllAlumni(token) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    ['ALUMNI', 'TRACER_STUDY', 'ALUMNI_EDUCATION', 'ALUMNI_EMPLOYMENT', 'JOB_APPLICATIONS', 'EVENT_REGISTRATIONS'].forEach(function (name) {
      var sh = getOrCreateSheet_(name);
      if (sh && sh.getLastRow() > 1) {
        sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
      }
      invalidateSheetCache_(name);
    });
    logActivity_(actor, 'HAPUS_SEMUA_ALUMNI', 'Alumni', 'Seluruh data alumni & tracer dihapus.');
    return ok_(null, 'Seluruh data alumni berhasil dihapus.');
  } catch (e) {
    return fail_(e);
  }
}


