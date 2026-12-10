/**
 * ReportService.gs
 * Perhitungan statistik Tracer Study (Response Rate, Employment Rate) dan penyusunan laporan.
 */

function normalizeCompanyKey_(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\b(pt|cv|ud|tbk|persero)\.?\s*/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getTracerStatistics(token, filters) {
  try {
    var f = filters || {};
    var isDefaultFilter =
      (!f.tahunLulus || f.tahunLulus === 'ALL') &&
      (!f.jurusan || f.jurusan === 'ALL') &&
      (!f.periode || f.periode === 'ALL') &&
      (!f.status || f.status === 'ALL') &&
      (!f.perusahaan || f.perusahaan === 'ALL');

    if (isDefaultFilter) {
      try {
        var cachedRaw = CacheService.getScriptCache().get('TRACER_STATS_ALL_V2');
        if (cachedRaw) {
          return ok_(JSON.parse(cachedRaw));
        }
      } catch (cacheErr) {}
    }

    var alumni = readAllRows_('ALUMNI');
    var tracers = readAllRows_('TRACER_STUDY');
    var companies = readAllRows_('COMPANIES');

    var companyById = {};
    var companyByNormName = {};
    companies.forEach(function (c) {
      companyById[c.id] = c;
      var norm = normalizeCompanyKey_(c.namaPerusahaan);
      if (norm) companyByNormName[norm] = c;
    });

    var filterCompanyNorm = (f.perusahaan && f.perusahaan !== 'ALL') ? normalizeCompanyKey_(f.perusahaan) : '';
    var filterCompanyObj = filterCompanyNorm ? companyByNormName[filterCompanyNorm] : null;

    var filteredAlumni = alumni.filter(function (a) {
      if (f.tahunLulus && f.tahunLulus !== 'ALL' && Number(a.tahunLulus) !== Number(f.tahunLulus)) return false;
      if (f.jurusan && f.jurusan !== 'ALL' && a.jurusan !== f.jurusan) return false;
      if (f.status && f.status !== 'ALL') {
        var st = a.statusPekerjaanSaatIni || 'Belum terlacak';
        if (st !== f.status) return false;
      }
      if (filterCompanyNorm) {
        var matchesId = Boolean(filterCompanyObj && a.companyIdSaatIni === filterCompanyObj.id);
        var matchesName = normalizeCompanyKey_(a.perusahaanSaatIni) === filterCompanyNorm;
        if (!matchesId && !matchesName) return false;
      }
      return true;
    });

    var alumniIdMap = {};
    filteredAlumni.forEach(function (a) { alumniIdMap[a.id] = true; });
    var filteredTracers = tracers.filter(function (t) {
      if (!alumniIdMap[t.alumniId]) return false;
      if (f.periode && f.periode !== 'ALL' && String(t.periode || '') !== String(f.periode)) return false;
      return true;
    });

    var totalAlumni = filteredAlumni.length;
    var verifiedAlumni = filteredAlumni.filter(function (a) { return a.verifikasiStatus === 'Terverifikasi'; }).length;
    var workingCount = filteredAlumni.filter(function (a) { return a.statusPekerjaanSaatIni === 'Bekerja'; }).length;
    var studyingCount = filteredAlumni.filter(function (a) { return a.statusPekerjaanSaatIni === 'Melanjutkan pendidikan'; }).length;
    var entrepreneurCount = filteredAlumni.filter(function (a) { return a.statusPekerjaanSaatIni === 'Berwirausaha'; }).length;
    var jobSeekingCount = filteredAlumni.filter(function (a) { return a.statusPekerjaanSaatIni === 'Mencari pekerjaan'; }).length;
    var unemployedCount = filteredAlumni.filter(function (a) { return a.statusPekerjaanSaatIni === 'Belum bekerja'; }).length;
    var untrackedCount = filteredAlumni.filter(function (a) { return !a.statusPekerjaanSaatIni; }).length;
    var trackedAlumniCount = totalAlumni - untrackedCount;

    var filledSet = {};
    filteredTracers.forEach(function (t) { filledSet[t.alumniId] = true; });
    var filledTracerCount = Object.keys(filledSet).length;

    var responseRate = totalAlumni > 0 ? Number(((filledTracerCount / totalAlumni) * 100).toFixed(1)) : 0;
    var employmentRate = trackedAlumniCount > 0 ? Number(((workingCount / trackedAlumniCount) * 100).toFixed(1)) : 0;

    var byStatus = [
      { name: 'Bekerja', value: workingCount, color: '#15803D' },
      { name: 'Melanjutkan Pendidikan', value: studyingCount, color: '#2563EB' },
      { name: 'Berwirausaha', value: entrepreneurCount, color: '#0F294A' },
      { name: 'Mencari Pekerjaan', value: jobSeekingCount, color: '#EA580C' },
      { name: 'Belum Bekerja', value: unemployedCount, color: '#DC2626' },
      { name: 'Belum Terlacak', value: untrackedCount, color: '#94A3B8' }
    ];

    var yearSet = {};
    filteredAlumni.forEach(function (a) { yearSet[Number(a.tahunLulus)] = true; });
    var years = Object.keys(yearSet).map(Number).sort(function (a, b) { return a - b; });
    var byYear = years.map(function (tahun) {
      var grp = filteredAlumni.filter(function (a) { return Number(a.tahunLulus) === tahun; });
      return {
        tahun: tahun,
        bekerja: grp.filter(function (a) { return a.statusPekerjaanSaatIni === 'Bekerja'; }).length,
        kuliah: grp.filter(function (a) { return a.statusPekerjaanSaatIni === 'Melanjutkan pendidikan'; }).length,
        wirausaha: grp.filter(function (a) { return a.statusPekerjaanSaatIni === 'Berwirausaha'; }).length,
        mencari: grp.filter(function (a) { return a.statusPekerjaanSaatIni === 'Mencari pekerjaan' || a.statusPekerjaanSaatIni === 'Belum bekerja'; }).length,
        total: grp.length
      };
    });

    var majorSet = {};
    filteredAlumni.forEach(function (a) { if (a.jurusan) majorSet[a.jurusan] = true; });
    var majors = Object.keys(majorSet);
    var byMajor = majors.map(function (jurusan) {
      var grp = filteredAlumni.filter(function (a) { return a.jurusan === jurusan; });
      return {
        jurusan: jurusan,
        bekerja: grp.filter(function (a) { return a.statusPekerjaanSaatIni === 'Bekerja'; }).length,
        kuliah: grp.filter(function (a) { return a.statusPekerjaanSaatIni === 'Melanjutkan pendidikan'; }).length,
        wirausaha: grp.filter(function (a) { return a.statusPekerjaanSaatIni === 'Berwirausaha'; }).length,
        mencari: grp.filter(function (a) { return a.statusPekerjaanSaatIni === 'Mencari pekerjaan' || a.statusPekerjaanSaatIni === 'Belum bekerja'; }).length,
        belumTerlacak: grp.filter(function (a) { return !a.statusPekerjaanSaatIni; }).length
      };
    });

    var latestTracerByAlumni = {};
    filteredTracers.forEach(function (t) {
      var prev = latestTracerByAlumni[t.alumniId];
      if (!prev || String(t.submittedAt) > String(prev.submittedAt)) {
        latestTracerByAlumni[t.alumniId] = t;
      }
    });

    var linearityByMajor = majors.map(function (jurusan) {
      var grp = filteredAlumni.filter(function (a) { return a.jurusan === jurusan; });
      var s = 0, ts = 0;
      grp.forEach(function (a) {
        var tr = latestTracerByAlumni[a.id];
        if (!tr) return;
        if (tr.kesesuaianJurusan === 'Sangat Sesuai' || tr.kesesuaianJurusan === 'Sesuai') s++;
        else if (tr.kesesuaianJurusan === 'Kurang Sesuai' || tr.kesesuaianJurusan === 'Tidak Sesuai') ts++;
      });
      return { jurusan: jurusan, sesuai: s, tidakSesuai: ts };
    });

    var partnerMap = {};
    companies.forEach(function (c) {
      if (c.statusKemitraan !== 'Nonaktif' && (!filterCompanyNorm || normalizeCompanyKey_(c.namaPerusahaan) === filterCompanyNorm)) {
        var key = normalizeCompanyKey_(c.namaPerusahaan);
        if (key && !partnerMap[key]) {
          partnerMap[key] = { perusahaan: c.namaPerusahaan, jumlah: 0 };
        }
      }
    });
    filteredAlumni.forEach(function (a) {
      var latestTr = latestTracerByAlumni[a.id];
      var effectiveStatus = a.statusPekerjaanSaatIni || (latestTr ? latestTr.statusSetelahLulus : '');
      if (effectiveStatus !== 'Bekerja') return;

      var compId = a.companyIdSaatIni || (latestTr ? latestTr.companyId : '');
      var rawName = String(a.perusahaanSaatIni || (latestTr ? latestTr.namaPerusahaan : '') || '').trim();
      var matched = (compId && companyById[compId]) ||
        (rawName && companyByNormName[normalizeCompanyKey_(rawName)]);

      var displayName = matched ? matched.namaPerusahaan : (rawName && rawName !== '-' ? rawName : '');
      var key = normalizeCompanyKey_(displayName);
      if (!key) return;
      if (filterCompanyNorm && key !== filterCompanyNorm) return;

      if (partnerMap[key]) {
        partnerMap[key].jumlah += 1;
      } else {
        partnerMap[key] = { perusahaan: displayName, jumlah: 1 };
      }
    });
    var byCompany = Object.keys(partnerMap).map(function (k) {
      return partnerMap[k];
    }).sort(function (a, b) {
      return b.jumlah - a.jumlah || a.perusahaan.localeCompare(b.perusahaan);
    });

    var resultStats = {
      totalAlumni: totalAlumni,
      verifiedAlumni: verifiedAlumni,
      filledTracerCount: filledTracerCount,
      trackedAlumniCount: trackedAlumniCount,
      workingCount: workingCount,
      studyingCount: studyingCount,
      entrepreneurCount: entrepreneurCount,
      jobSeekingCount: jobSeekingCount,
      unemployedCount: unemployedCount,
      untrackedCount: untrackedCount,
      responseRate: responseRate,
      employmentRate: employmentRate,
      byStatus: byStatus,
      byYear: byYear,
      byMajor: byMajor,
      linearityByMajor: linearityByMajor,
      byCompany: byCompany
    };
    if (isDefaultFilter) {
      try {
        CacheService.getScriptCache().put('TRACER_STATS_ALL_V2', JSON.stringify(resultStats), 180);
      } catch (cacheWriteErr) {}
    }
    return ok_(resultStats);
  } catch (e) {
    return fail_(e);
  }
}

function generateTracerReport(token, filters) {
  requireAuth_(token, ['SUPER_ADMIN', 'ADMIN_UTAMA', 'ADMIN_BKK']);
  return getTracerStatistics(token, filters);
}
