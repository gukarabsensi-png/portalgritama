/**
 * TracerService.gs
 * Pengisian Tracer Study yang terintegrasi langsung dengan tabel ALUMNI tunggal dan ALUMNI_EMPLOYMENT.
 */

function normalizeKesesuaianJurusan_(val) {
  if (!val) return '';
  var lower = String(val).trim().toLowerCase();
  if (lower === 'sangat sesuai' || lower === 'sesuai') return 'Sesuai';
  if (lower === 'kurang sesuai' || lower === 'tidak sesuai') return 'Tidak Sesuai';
  return '';
}

function hydrateTracer_(row) {
  if (!row) return row;
  var copy = Object.assign({}, row);
  var strFields = [
    'id', 'alumniId', 'alumniNama', 'kompetensiKeahlian', 'periode',
    'statusPengisian', 'statusSetelahLulus', 'companyId', 'namaPerusahaan',
    'jabatan', 'bidangPekerjaan', 'lokasiKerja', 'kesesuaianJurusan',
    'namaPerguruanTinggi', 'programStudi', 'jenisUsaha',
    'pengalamanPelatihan', 'sertifikasiKompetensi', 'saranUntukSekolah',
    'submittedAt'
  ];
  strFields.forEach(function (f) {
    copy[f] = copy[f] !== undefined && copy[f] !== null ? String(copy[f]) : '';
  });
  copy.tahunLulus = Number(copy.tahunLulus || 0);
  copy.tahunMulaiBekerja = copy.tahunMulaiBekerja ? Number(copy.tahunMulaiBekerja) : undefined;
  try {
    copy.editHistory = copy.editHistoryJson ? JSON.parse(copy.editHistoryJson) : (Array.isArray(copy.editHistory) ? copy.editHistory : []);
  } catch (e) {
    copy.editHistory = [];
  }
  return copy;
}

function getTracerStudies(token) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
    var rows = readAllRows_('TRACER_STUDY').map(hydrateTracer_);
    if (actor.role === 'ALUMNI') {
      rows = rows.filter(function (t) { return String(t.alumniId) === String(actor.alumniId); });
    }
    rows.sort(function (a, b) {
      return String(b.submittedAt || b.createdAt || '').localeCompare(String(a.submittedAt || a.createdAt || ''));
    });
    return ok_(rows);
  } catch (e) {
    return fail_(e);
  }
}

function submitTracerStudy(token, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
    if (actor.role === 'ALUMNI' && String(actor.alumniId) !== String(payload.alumniId)) {
      throw new Error('Anda hanya dapat mengisi tracer study milik sendiri.');
    }

    var alumniRaw = readAllRows_('ALUMNI').filter(function (a) { return String(a.id) === String(payload.alumniId); })[0];
    if (!alumniRaw) throw new Error('Data alumni tidak ditemukan.');
    var alumniHydrated = typeof hydrateAlumni_ === 'function' ? hydrateAlumni_(alumniRaw) : alumniRaw;

    var nextStatus = typeof normalizeAlumniWorkStatus_ === 'function'
      ? (normalizeAlumniWorkStatus_(payload.statusSetelahLulus) || payload.statusSetelahLulus)
      : payload.statusSetelahLulus;
    var isWorking = nextStatus === 'Bekerja';
    var isStudy = nextStatus === 'Melanjutkan pendidikan';
    var isEnt = nextStatus === 'Berwirausaha';

    var namaPerusahaan = isWorking ? sanitizeText_(payload.namaPerusahaan || '') : '';
    var matchedComp = (isWorking && typeof resolveMatchedCompany_ === 'function')
      ? resolveMatchedCompany_(payload.companyId, namaPerusahaan)
      : null;
    if (matchedComp) namaPerusahaan = matchedComp.namaPerusahaan;
    var companyId = isWorking ? (matchedComp ? matchedComp.id : (payload.companyId || '')) : '';
    var jabatan = isWorking ? sanitizeText_(payload.jabatan || '') : '';
    var namaPt = isStudy ? sanitizeText_(payload.namaPerguruanTinggi || '') : '';
    var prodi = isStudy ? sanitizeText_(payload.programStudi || '') : '';
    var jenisUsaha = isEnt ? sanitizeText_(payload.jenisUsaha || '') : '';

    var settingsRow = readAllRows_('SCHOOL_SETTINGS')[0] || {};
    var activePeriod = sanitizeText_(String(settingsRow.tracerActivePeriod || ('Tracer Study ' + new Date().getFullYear())));
    var resolvedPeriode = actor.role !== 'ALUMNI'
      ? (sanitizeText_(String(payload.periode || '').trim()) || activePeriod)
      : activePeriod;

    var existing = readAllRows_('TRACER_STUDY').filter(function (t) {
      return String(t.alumniId) === String(payload.alumniId) && String(t.periode) === String(resolvedPeriode);
    })[0];

    var resultRecord;
    if (existing) {
      var history = [];
      try { history = existing.editHistoryJson ? JSON.parse(existing.editHistoryJson) : []; } catch (e) { history = []; }
      history.unshift({
        editedAt: new Date().toISOString(),
        editedBy: actor.nama,
        ringkasan: 'Diperbarui status: ' + nextStatus
      });
      resultRecord = updateRowById_('TRACER_STUDY', existing.id, {
        statusPengisian: 'Diperbarui',
        statusSetelahLulus: nextStatus,
        tahunMulaiBekerja: isWorking ? (payload.tahunMulaiBekerja || '') : '',
        companyId: companyId,
        namaPerusahaan: namaPerusahaan,
        jabatan: jabatan,
        bidangPekerjaan: isWorking ? sanitizeText_(payload.bidangPekerjaan || '') : '',
        lokasiKerja: (isWorking || isEnt) ? sanitizeText_(payload.lokasiKerja || '') : '',
        kesesuaianJurusan: (isWorking || isEnt) ? normalizeKesesuaianJurusan_(payload.kesesuaianJurusan) : '',
        namaPerguruanTinggi: namaPt,
        programStudi: prodi,
        jenisUsaha: jenisUsaha,
        pengalamanPelatihan: sanitizeText_(payload.pengalamanPelatihan || ''),
        sertifikasiKompetensi: sanitizeText_(payload.sertifikasiKompetensi || ''),
        saranUntukSekolah: sanitizeText_(payload.saranUntukSekolah || ''),
        editHistoryJson: JSON.stringify(history)
      });
    } else {
      resultRecord = insertRow_('TRACER_STUDY', {
        id: 'TRC-' + Utilities.getUuid().slice(0, 8),
        alumniId: payload.alumniId,
        alumniNama: sanitizeText_(payload.alumniNama || alumniRaw.namaLengkap),
        tahunLulus: Number(payload.tahunLulus || alumniRaw.tahunLulus),
        kompetensiKeahlian: sanitizeText_(payload.kompetensiKeahlian || alumniRaw.jurusan),
        periode: resolvedPeriode,
        statusPengisian: 'Terkirim',
        statusSetelahLulus: nextStatus,
        tahunMulaiBekerja: isWorking ? (payload.tahunMulaiBekerja || '') : '',
        waktuTungguBulan: '',
        companyId: companyId,
        namaPerusahaan: namaPerusahaan,
        jabatan: jabatan,
        bidangPekerjaan: isWorking ? sanitizeText_(payload.bidangPekerjaan || '') : '',
        lokasiKerja: (isWorking || isEnt) ? sanitizeText_(payload.lokasiKerja || '') : '',
        kesesuaianJurusan: (isWorking || isEnt) ? normalizeKesesuaianJurusan_(payload.kesesuaianJurusan) : '',
        namaPerguruanTinggi: namaPt,
        programStudi: prodi,
        jenisUsaha: jenisUsaha,
        pengalamanPelatihan: sanitizeText_(payload.pengalamanPelatihan || ''),
        sertifikasiKompetensi: sanitizeText_(payload.sertifikasiKompetensi || ''),
        saranUntukSekolah: sanitizeText_(payload.saranUntukSekolah || ''),
        submittedAt: new Date().toISOString(),
        editHistoryJson: JSON.stringify([])
      });
    }

    var oldStatus = alumniHydrated.statusPekerjaanSaatIni || 'Belum terlacak';
    var riwayat = Array.isArray(alumniHydrated.statusRiwayat) ? alumniHydrated.statusRiwayat.slice() : [];
    riwayat.unshift({
      tanggal: new Date().toISOString().slice(0, 10),
      statusLama: oldStatus,
      statusBaru: nextStatus,
      sumber: 'Tracer Study (' + resolvedPeriode + ')',
      oleh: actor.nama,
      catatan: namaPerusahaan || namaPt || jenisUsaha || ''
    });

    var alumniPatch = {
      statusPekerjaanSaatIni: nextStatus,
      companyIdSaatIni: isWorking ? companyId : '',
      perusahaanSaatIni: isWorking ? namaPerusahaan : (isStudy ? namaPt : (isEnt ? jenisUsaha : '')),
      jabatanSaatIni: isWorking ? jabatan : (isStudy ? (prodi || 'Mahasiswa') : (isEnt ? 'Wirausaha / Pemilik Usaha' : '')),
      sedangMencariKerja: nextStatus === 'Mencari pekerjaan' || nextStatus === 'Belum bekerja',
      sumberVerifikasi: 'Tracer Study (' + resolvedPeriode + ')',
      tanggalVerifikasiStatus: new Date().toISOString().slice(0, 10),
      statusRiwayatJson: JSON.stringify(riwayat)
    };
    updateRowById_('ALUMNI', payload.alumniId, alumniPatch);

    if (isStudy && namaPt && typeof syncStudyToEducation_ === 'function') {
      syncStudyToEducation_(alumniHydrated, namaPt, prodi);
    }
    if (isWorking && namaPerusahaan) {
      insertRow_('ALUMNI_EMPLOYMENT', {
        id: 'EMP-' + Utilities.getUuid().slice(0, 8),
        alumniId: payload.alumniId,
        companyId: companyId,
        namaPerusahaan: namaPerusahaan,
        jabatan: jabatan || '-',
        bidangPekerjaan: sanitizeText_(payload.bidangPekerjaan || '-'),
        lokasiKerja: sanitizeText_(payload.lokasiKerja || '-'),
        tahunMulai: Number(payload.tahunMulaiBekerja || new Date().getFullYear()),
        tahunSelesai: '',
        masihBekerja: true,
        sumberData: 'Tracer Study'
      });
    }
    logActivity_(actor, 'SUBMIT_TRACER', 'Tracer', 'Tracer alumni ' + payload.alumniId + ' -> ' + nextStatus);
    return ok_(hydrateTracer_(resultRecord), 'Tracer Study berhasil dikirim dan tersinkronisasi.');
  } catch (e) {
    return fail_(e);
  }
}

function updateTracerStudy(token, id, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK', 'ALUMNI']);
    var tracers = readAllRows_('TRACER_STUDY');
    var existing = tracers.filter(function (t) { return String(t.id) === String(id); })[0];
    if (!existing) throw new Error('Data tracer study tidak ditemukan.');
    if (actor.role === 'ALUMNI' && String(actor.alumniId) !== String(existing.alumniId)) {
      throw new Error('Anda hanya dapat mengubah tracer study milik sendiri.');
    }

    var rawStatus = payload.statusSetelahLulus || existing.statusSetelahLulus;
    var st = typeof normalizeAlumniWorkStatus_ === 'function'
      ? (normalizeAlumniWorkStatus_(rawStatus) || rawStatus)
      : rawStatus;
    var periode = actor.role !== 'ALUMNI'
      ? (sanitizeText_(String(payload.periode || '').trim()) || existing.periode)
      : String(existing.periode || '');
    var namaPerusahaan = st === 'Bekerja' ? sanitizeText_(payload.namaPerusahaan || '') : '';
    var jabatan = st === 'Bekerja' ? sanitizeText_(payload.jabatan || '') : '';
    var namaPt = st === 'Melanjutkan pendidikan' ? sanitizeText_(payload.namaPerguruanTinggi || '') : '';
    var prodi = st === 'Melanjutkan pendidikan' ? sanitizeText_(payload.programStudi || '') : '';
    var jenisUsaha = st === 'Berwirausaha' ? sanitizeText_(payload.jenisUsaha || '') : '';

    var matchedComp = (st === 'Bekerja' && typeof resolveMatchedCompany_ === 'function')
      ? resolveMatchedCompany_(payload.companyId, namaPerusahaan)
      : null;
    if (matchedComp) namaPerusahaan = matchedComp.namaPerusahaan;

    var updated = updateRowById_('TRACER_STUDY', id, {
      periode: periode,
      statusPengisian: 'Diperbarui',
      statusSetelahLulus: st,
      kesesuaianJurusan: payload.kesesuaianJurusan !== undefined
        ? normalizeKesesuaianJurusan_(payload.kesesuaianJurusan)
        : normalizeKesesuaianJurusan_(existing.kesesuaianJurusan),
      companyId: matchedComp ? matchedComp.id : '',
      namaPerusahaan: namaPerusahaan,
      jabatan: jabatan,
      namaPerguruanTinggi: namaPt,
      programStudi: prodi,
      jenisUsaha: jenisUsaha,
      saranUntukSekolah: sanitizeText_(payload.saranUntukSekolah !== undefined ? payload.saranUntukSekolah : (existing.saranUntukSekolah || ''))
    });

    updateRowById_('ALUMNI', existing.alumniId, {
      statusPekerjaanSaatIni: st,
      companyIdSaatIni: matchedComp ? matchedComp.id : '',
      perusahaanSaatIni: st === 'Bekerja' ? namaPerusahaan : (st === 'Melanjutkan pendidikan' ? namaPt : (st === 'Berwirausaha' ? jenisUsaha : '')),
      jabatanSaatIni: st === 'Bekerja' ? jabatan : (st === 'Melanjutkan pendidikan' ? (prodi || 'Mahasiswa') : (st === 'Berwirausaha' ? 'Wirausaha' : '')),
      sedangMencariKerja: st === 'Mencari pekerjaan' || st === 'Belum bekerja',
      sumberVerifikasi: 'Tracer Study (' + periode + ')',
      tanggalVerifikasiStatus: new Date().toISOString().slice(0, 10)
    });

    logActivity_(actor, 'EDIT_TRACER_STUDY', 'Tracer', 'Edit tracer ' + id + ' -> ' + st);
    return ok_(hydrateTracer_(updated), 'Data Tracer Study berhasil diperbarui.');
  } catch (e) {
    return fail_(e);
  }
}

function deleteTracerStudy(token, id) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    var tracers = readAllRows_('TRACER_STUDY');
    var target = tracers.filter(function (t) { return String(t.id) === String(id); })[0];
    if (!target) throw new Error('Data tracer study tidak ditemukan.');
    deleteRowById_('TRACER_STUDY', id);

    var remaining = tracers.filter(function (t) {
      return String(t.id) !== String(id) && String(t.alumniId) === String(target.alumniId);
    });
    if (remaining.length === 0) {
      updateRowById_('ALUMNI', target.alumniId, {
        statusPekerjaanSaatIni: '',
        companyIdSaatIni: '',
        perusahaanSaatIni: '',
        jabatanSaatIni: '',
        sedangMencariKerja: true,
        sumberVerifikasi: ''
      });
    }
    logActivity_(actor, 'HAPUS_TRACER_STUDY', 'Tracer', 'Hapus tracer ' + id);
    return ok_(null, 'Data Tracer Study berhasil dihapus.');
  } catch (e) {
    return fail_(e);
  }
}

function bulkImportTracerStudy(token, rows, options) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error('Tidak ada baris data tracer study untuk diimpor.');
    }

    var opts = options || {};
    var autoCreate = opts.autoCreateMissingAlumni !== false;
    var settings = readAllRows_('SCHOOL_SETTINGS')[0] || {};
    var activeSettingsPeriod = sanitizeText_(String(settings.tracerActivePeriod || ('Tracer Study ' + new Date().getFullYear())));
    var defaultPeriode = actor.role !== 'ALUMNI'
      ? sanitizeText_(String(opts.defaultPeriode || activeSettingsPeriod))
      : activeSettingsPeriod;
    var defaultPassword = String(opts.defaultPassword || 'Alumni123!');
    if (autoCreate && defaultPassword.length < 8) {
      throw new Error('Kata sandi default minimal 8 karakter.');
    }

    // Baca seluruh sheet yang dibutuhkan SEKALI di awal (eliminasi N+1 reads)
    var alumniRows = readAllRows_('ALUMNI');
    var userRows = readAllRows_('USERS');
    var tracerRows = readAllRows_('TRACER_STUDY');
    var employmentRows = readAllRows_('ALUMNI_EMPLOYMENT');
    var educationRows = readAllRows_('ALUMNI_EDUCATION');
    var companies = readAllRows_('COMPANIES');

    var jurusanList = [];
    if (settings.kompetensiJurusanJson) {
      try { jurusanList = JSON.parse(settings.kompetensiJurusanJson); } catch (err) { jurusanList = []; }
    }
    var fallbackJurusan = (jurusanList && jurusanList[0]) || 'Rekayasa Perangkat Lunak';

    var usedNisn = {};
    var usedEmail = {};
    var alumniByNisn = {};
    var alumniByEmail = {};
    var alumniByNameYear = {};
    var alumniByNameList = {};

    function indexAlumni_(a) {
      if (!a) return;
      var n = String(a.nisn || '').trim();
      var em = String(a.email || '').trim().toLowerCase();
      var nm = String(a.namaLengkap || '').trim().toLowerCase();
      var th = Number(a.tahunLulus || 0);
      if (n) {
        usedNisn[n] = true;
        alumniByNisn[n] = a;
      }
      if (em) {
        usedEmail[em] = true;
        alumniByEmail[em] = a;
      }
      if (nm) {
        if (th > 1950) alumniByNameYear[nm + '|' + th] = a;
        if (!alumniByNameList[nm]) alumniByNameList[nm] = [];
        alumniByNameList[nm].push(a);
      }
    }

    alumniRows.forEach(indexAlumni_);
    userRows.forEach(function (u) {
      if (u.email) usedEmail[String(u.email).trim().toLowerCase()] = true;
    });

    var companyByCleanName = {};
    companies.forEach(function (c) {
      var raw = String(c.namaPerusahaan || '').trim().toLowerCase();
      if (raw) companyByCleanName[raw] = c;
      var clean = raw.replace(/\b(pt|cv|ud|tbk|persero)\.?\s*/g, '$1 ').replace(/\s+/g, ' ').trim();
      if (clean) companyByCleanName[clean] = c;
    });

    var tracerByKey = {};
    tracerRows.forEach(function (t) {
      tracerByKey[String(t.alumniId) + '|' + String(t.periode)] = { isNew: false, record: t };
    });

    var empByKey = {};
    employmentRows.forEach(function (emp) {
      empByKey[String(emp.alumniId) + '|' + String(emp.namaPerusahaan || '').toLowerCase()] = true;
    });

    var eduByKey = {};
    educationRows.forEach(function (ed) {
      eduByKey[String(ed.alumniId) + '|' + String(ed.institusi || '').toLowerCase() + '|' + String(ed.programStudi || '').toLowerCase()] = true;
    });

    function findAlumniMatch_(item) {
      var nisn = String(item.nisn || '').trim();
      if (nisn && alumniByNisn[nisn]) return alumniByNisn[nisn];
      var email = String(item.email || '').trim().toLowerCase();
      if (email && alumniByEmail[email]) return alumniByEmail[email];
      var normName = String(item.namaLengkap || '').trim().toLowerCase();
      if (!normName) return null;
      var th = Number(item.tahunLulus);
      if (th > 1950 && alumniByNameYear[normName + '|' + th]) {
        return alumniByNameYear[normName + '|' + th];
      }
      var list = alumniByNameList[normName];
      return (list && list.length === 1) ? list[0] : null;
    }

    var usersToInsert = [];
    var alumniToInsert = [];
    var alumniNewMap = {};
    var alumniUpdateMap = {};
    var tracersToInsert = [];
    var tracerUpdateMap = {};
    var employmentToInsert = [];
    var educationToInsert = [];

    var insertedTracerCount = 0;
    var updatedTracerCount = 0;
    var createdAlumniCount = 0;
    var updatedAlumniSet = {};
    var skippedCount = 0;
    var errors = [];
    var autoSeq = 1;
    var nowIso = new Date().toISOString();
    var todayIso = nowIso.slice(0, 10);

    rows.forEach(function (item, idx) {
      var rowNumber = idx + 1;
      try {
        var nama = sanitizeText_(String(item.namaLengkap || '').trim());
        var rawStatus = String(item.statusSetelahLulus || '').trim();
        var st = typeof normalizeAlumniWorkStatus_ === 'function'
          ? (normalizeAlumniWorkStatus_(rawStatus) || rawStatus)
          : rawStatus;
        if (!nama || !st) {
          throw new Error('Nama Alumni dan Status Setelah Lulus wajib diisi.');
        }

        var alumni = findAlumniMatch_(item);
        var existedBefore = Boolean(alumni) && !alumniNewMap[alumni.id];

        if (!alumni) {
          if (!autoCreate) {
            throw new Error('Alumni belum terdaftar di Data Alumni Terpadu.');
          }
          var tahunLulus = (Number(item.tahunLulus) >= 1980 && Number(item.tahunLulus) <= 2100)
            ? Number(item.tahunLulus)
            : new Date().getFullYear();
          var jurusan = sanitizeText_(String(item.jurusan || '').trim()) || fallbackJurusan;
          var nisn = String(item.nisn || '').trim();
          while (!nisn || usedNisn[nisn]) {
            nisn = 'TR' + tahunLulus + ('0000' + autoSeq).slice(-4);
            autoSeq += 1;
          }
          var rawEmail = String(item.email || '').trim().toLowerCase();
          var email = (rawEmail && rawEmail.indexOf('@') !== -1 && !usedEmail[rawEmail]) ? rawEmail : '';
          if (!email) {
            var slug = nama.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 24) || 'alumni';
            var candidate = slug + '.' + tahunLulus + '@alumni.sekolah.local';
            var suffix = 1;
            while (usedEmail[candidate]) {
              candidate = slug + '.' + tahunLulus + '.' + suffix + '@alumni.sekolah.local';
              suffix += 1;
            }
            email = candidate;
          }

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
            status: 'Active',
            avatarUrl: '',
            alumniId: alumniId,
            companyId: '',
            failedAttempts: 0,
            createdAt: nowIso,
            updatedAt: nowIso
          });

          alumni = {
            id: alumniId,
            userId: userId,
            namaLengkap: nama,
            nisn: nisn,
            nis: nisn,
            tahunLulus: tahunLulus,
            jurusan: jurusan,
            jenisKelamin: item.jenisKelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
            email: email,
            nomorWhatsapp: sanitizeText_(item.nomorWhatsapp || '-'),
            alamat: sanitizeText_(item.alamat || '-'),
            keahlianJson: JSON.stringify([]),
            sertifikatListJson: JSON.stringify([]),
            verifikasiStatus: 'Terverifikasi',
            sedangMencariKerja: st === 'Mencari pekerjaan' || st === 'Belum bekerja',
            statusRiwayatJson: JSON.stringify([]),
            createdAt: nowIso,
            updatedAt: nowIso
          };
          alumniToInsert.push(alumni);
          alumniNewMap[alumniId] = alumni;
          indexAlumni_(alumni);
          createdAlumniCount += 1;
        }

        var periode = actor.role !== 'ALUMNI'
          ? (sanitizeText_(String(item.periode || '').trim()) || defaultPeriode)
          : defaultPeriode;
        var isWorking = st === 'Bekerja';
        var isStudy = st === 'Melanjutkan pendidikan';
        var isEnt = st === 'Berwirausaha';

        var namaPerusahaan = isWorking ? sanitizeText_(item.namaPerusahaan || '') : '';
        var compKey = namaPerusahaan.toLowerCase();
        var compCleanKey = compKey.replace(/\b(pt|cv|ud|tbk|persero)\.?\s*/g, '$1 ').replace(/\s+/g, ' ').trim();
        var matchedComp = isWorking ? (companyByCleanName[compKey] || companyByCleanName[compCleanKey] || null) : null;
        if (matchedComp) namaPerusahaan = matchedComp.namaPerusahaan;
        var jabatan = isWorking ? sanitizeText_(item.jabatan || '') : '';
        var namaPt = isStudy ? sanitizeText_(item.namaPerguruanTinggi || '') : '';
        var prodi = isStudy ? sanitizeText_(item.programStudi || '') : '';
        var jenisUsaha = isEnt ? sanitizeText_(item.jenisUsaha || '') : '';
        var kesesuaian = (isWorking || isEnt)
          ? (normalizeKesesuaianJurusan_(item.kesesuaianJurusan) || (isWorking ? 'Sesuai' : ''))
          : '';

        var tracerKey = String(alumni.id) + '|' + String(periode);
        var existingEntry = tracerByKey[tracerKey];

        if (existingEntry) {
          var existingTracer = existingEntry.record;
          var tracerPatch = {
            alumniNama: alumni.namaLengkap,
            tahunLulus: Number(alumni.tahunLulus),
            kompetensiKeahlian: alumni.jurusan,
            periode: periode,
            statusPengisian: 'Diperbarui',
            statusSetelahLulus: st,
            companyId: matchedComp ? matchedComp.id : '',
            namaPerusahaan: namaPerusahaan,
            jabatan: jabatan,
            kesesuaianJurusan: kesesuaian,
            namaPerguruanTinggi: namaPt,
            programStudi: prodi,
            jenisUsaha: jenisUsaha,
            saranUntukSekolah: sanitizeText_(item.saranUntukSekolah || existingTracer.saranUntukSekolah || '')
          };
          if (existingEntry.isNew) {
            Object.assign(existingTracer, tracerPatch);
          } else {
            Object.assign(existingTracer, tracerPatch);
            tracerUpdateMap[existingTracer.id] = Object.assign(tracerUpdateMap[existingTracer.id] || {}, tracerPatch);
            updatedTracerCount += 1;
          }
        } else {
          var createdTracer = {
            id: 'TRC-' + Utilities.getUuid().slice(0, 8),
            alumniId: alumni.id,
            alumniNama: alumni.namaLengkap,
            tahunLulus: Number(alumni.tahunLulus),
            kompetensiKeahlian: alumni.jurusan,
            periode: periode,
            statusPengisian: 'Terkirim',
            statusSetelahLulus: st,
            tahunMulaiBekerja: '',
            waktuTungguBulan: '',
            companyId: matchedComp ? matchedComp.id : '',
            namaPerusahaan: namaPerusahaan,
            jabatan: jabatan,
            bidangPekerjaan: '',
            lokasiKerja: '',
            kesesuaianJurusan: kesesuaian,
            namaPerguruanTinggi: namaPt,
            programStudi: prodi,
            jenisUsaha: jenisUsaha,
            saranUntukSekolah: sanitizeText_(item.saranUntukSekolah || ''),
            submittedAt: nowIso,
            editHistoryJson: JSON.stringify([]),
            createdAt: nowIso,
            updatedAt: nowIso
          };
          tracersToInsert.push(createdTracer);
          tracerByKey[tracerKey] = { isNew: true, record: createdTracer };
          insertedTracerCount += 1;
        }

        var alumniPatch = {
          statusPekerjaanSaatIni: st,
          companyIdSaatIni: matchedComp ? matchedComp.id : '',
          perusahaanSaatIni: isWorking ? namaPerusahaan : (isStudy ? namaPt : (isEnt ? jenisUsaha : '')),
          jabatanSaatIni: isWorking ? jabatan : (isStudy ? (prodi || 'Mahasiswa') : (isEnt ? 'Wirausaha / Pemilik Usaha' : '')),
          sedangMencariKerja: st === 'Mencari pekerjaan' || st === 'Belum bekerja',
          sumberVerifikasi: 'Tracer Study (' + periode + ')',
          tanggalVerifikasiStatus: todayIso
        };
        if (alumniNewMap[alumni.id]) {
          Object.assign(alumniNewMap[alumni.id], alumniPatch);
        } else {
          alumniUpdateMap[alumni.id] = Object.assign(alumniUpdateMap[alumni.id] || {}, alumniPatch);
        }
        if (existedBefore) updatedAlumniSet[alumni.id] = true;

        if (isWorking && namaPerusahaan) {
          var empKey = String(alumni.id) + '|' + namaPerusahaan.toLowerCase();
          if (!empByKey[empKey]) {
            empByKey[empKey] = true;
            employmentToInsert.push({
              id: 'EMP-' + Utilities.getUuid().slice(0, 8),
              alumniId: alumni.id,
              companyId: matchedComp ? matchedComp.id : '',
              namaPerusahaan: namaPerusahaan,
              jabatan: jabatan || '-',
              bidangPekerjaan: '-',
              lokasiKerja: '-',
              tahunMulai: new Date().getFullYear(),
              masihBekerja: true,
              sumberData: 'Tracer Study',
              createdAt: nowIso,
              updatedAt: nowIso
            });
          }
        }

        if (isStudy && namaPt) {
          var eduKey = String(alumni.id) + '|' + namaPt.toLowerCase() + '|' + (prodi || '-').toLowerCase();
          if (!eduByKey[eduKey]) {
            eduByKey[eduKey] = true;
            educationToInsert.push({
              id: 'EDU-' + Utilities.getUuid().slice(0, 8),
              alumniId: alumni.id,
              jenjang: 'S1 / D4',
              institusi: namaPt,
              programStudi: prodi || '-',
              tahunMasuk: Number(alumni.tahunLulus) || new Date().getFullYear(),
              tahunLulus: '',
              masihAktif: true,
              createdAt: nowIso,
              updatedAt: nowIso
            });
          }
        }
      } catch (rowErr) {
        skippedCount += 1;
        errors.push({
          rowNumber: rowNumber,
          label: item.namaLengkap || ('Baris ' + rowNumber),
          reason: rowErr.message
        });
      }
    });

    var alumniUpdates = Object.keys(alumniUpdateMap).map(function (id) {
      return { id: id, patch: alumniUpdateMap[id] };
    });
    var tracerUpdates = Object.keys(tracerUpdateMap).map(function (id) {
      return { id: id, patch: tracerUpdateMap[id] };
    });

    // Eksekusi Batch Append & Batch Update (1 panggilan setValues per sheet)
    insertRowsBatch_('USERS', usersToInsert);
    insertRowsBatch_('ALUMNI', alumniToInsert);
    updateRowsBatchById_('ALUMNI', alumniUpdates);
    insertRowsBatch_('TRACER_STUDY', tracersToInsert);
    updateRowsBatchById_('TRACER_STUDY', tracerUpdates);
    insertRowsBatch_('ALUMNI_EMPLOYMENT', employmentToInsert);
    insertRowsBatch_('ALUMNI_EDUCATION', educationToInsert);
    SpreadsheetApp.flush();

    var updatedAlumniCount = Object.keys(updatedAlumniSet).length;
    logActivity_(
      actor,
      'IMPORT_MASSAL_TRACER',
      'Tracer',
      'Upload CSV Tracer Study (Batch): ' + insertedTracerCount + ' baru, ' + updatedTracerCount + ' diperbarui, ' + createdAlumniCount + ' alumni baru, ' + updatedAlumniCount + ' alumni disinkronkan.'
    );
    return ok_(
      {
        insertedTracerCount: insertedTracerCount,
        updatedTracerCount: updatedTracerCount,
        createdAlumniCount: createdAlumniCount,
        updatedAlumniCount: updatedAlumniCount,
        skippedCount: skippedCount,
        errors: errors
      },
      (insertedTracerCount + updatedTracerCount) + ' data Tracer Study berhasil diimpor & terintegrasi ke Data Alumni Terpadu.'
    );
  } catch (e) {
    return fail_(e);
  }
}
