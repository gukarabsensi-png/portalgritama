/**
 * Setup.gs
 * Inisialisasi otomatis 28 sheet Google Spreadsheet, folder Google Drive SCHOOL_PORTAL/,
 * dan akun Super Admin awal (menggunakan Script Property ADMIN_INITIAL_PASSWORD).
 */

function initializeSystem() {
  var ss = getSpreadsheet_();
  Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
    getOrCreateSheet_(sheetName);
  });

  ensureDriveFolderTree_();

  var existingUsers = readAllRows_('USERS');
  if (existingUsers.length === 0) {
    var initialPass = getScriptConfig_('ADMIN_INITIAL_PASSWORD', '');
    if (!initialPass) {
      throw new Error('Set Script Property ADMIN_INITIAL_PASSWORD terlebih dahulu sebelum menjalankan initializeSystem().');
    }
    var salt = generateSalt_();
    insertRow_('USERS', {
      id: 'USR-ADMIN-001',
      nama: 'Super Admin Sekolah',
      email: Session.getEffectiveUser().getEmail() || 'admin@sekolah.sch.id',
      passwordHash: hashPassword_(initialPass, salt),
      salt: salt,
      role: 'SUPER_ADMIN',
      status: 'Active',
      failedAttempts: 0
    });
  }

  var existingSchool = readAllRows_('SCHOOL_SETTINGS');
  if (existingSchool.length === 0) {
    insertRow_('SCHOOL_SETTINGS', {
      id: 'SCH-001',
      namaSekolah: 'Nama Sekolah Anda',
      headline: 'Portal Berita, Informasi Sekolah & Pusat Karir Vokasi',
      heroHeadline: 'Menghubungkan Prestasi Akademik, Karir Industri & Jejaring Alumni',
      heroTagline: 'Pusat publikasi resmi sekolah, lowongan kerja BKK terverifikasi, serta pendataan Tracer Study lulusan secara terpadu.',
      npsn: '00000000',
      logoUrl: '',
      bannerUrl: '',
      alamat: 'Alamat Sekolah',
      email: 'info@sekolah.sch.id',
      telepon: '-',
      website: 'https://sekolah.sch.id',
      kepalaSekolah: '-',
      wakaHubinmas: '-',
      kepalaBkk: '-',
      pengelolaBuletin: '-',
      visi: 'Visi sekolah...',
      misiJson: JSON.stringify(['Misi 1']),
      kompetensiJurusanJson: JSON.stringify(['Rekayasa Perangkat Lunak', 'Teknik Komputer dan Jaringan']),
      warnaIdentitas: '#0F294A',
      warnaAksenBkk: '#15803D',
      warnaAksenInfo: '#EA580C',
      tagline: 'Portal Informasi Sekolah Terpadu — Buletin, Bursa Kerja Khusus & Jejaring Alumni',
      bkkAutoApproveCompanyJobs: false,
      bkkContactEmail: 'bkk@smkpgri1taman.sch.id',
      bkkContactWhatsapp: '6281220004455',
      tracerActivePeriod: 'Periode ' + new Date().getFullYear() + ' Semester Ganjil',
      tracerAllowEdit: true,
      socialMediaJson: JSON.stringify(defaultSocialMediaSettings_())
    });
  }

  if (readAllRows_('CATEGORIES').length === 0) {
    [
      { id: 'CAT-01', nama: 'Berita Sekolah', slug: 'berita-sekolah', deskripsi: 'Kabar terkini kegiatan dan kebijakan sekolah', status: 'Active' },
      { id: 'CAT-02', nama: 'Prestasi', slug: 'prestasi', deskripsi: 'Kejuaraan dan capaian akademik maupun non-akademik', status: 'Active' },
      { id: 'CAT-03', nama: 'Karya Ilmiah & Artikel', slug: 'karya-ilmiah-artikel', deskripsi: 'Opini dan tulisan edukatif guru serta siswa', status: 'Active' },
      { id: 'CAT-04', nama: 'Info BKK & Karir', slug: 'info-bkk-karir', deskripsi: 'Informasi bursa kerja, pelatihan, dan magang', status: 'Active' }
    ].forEach(function (c) { insertRow_('CATEGORIES', c); });
  }

  if (readAllRows_('JOB_CATEGORIES').length === 0) {
    [
      { id: 'JCAT-01', nama: 'Teknologi Informasi & RPL', deskripsi: 'Software developer, IT support, jaringan' },
      { id: 'JCAT-02', nama: 'Teknik & Manufaktur', deskripsi: 'Operator produksi, teknisi CNC, otomasi' },
      { id: 'JCAT-03', nama: 'Akuntansi & Administrasi', deskripsi: 'Staf keuangan, administrasi perkantoran' },
      { id: 'JCAT-04', nama: 'Pemasaran & Layanan', deskripsi: 'Digital marketing, customer service, retail' }
    ].forEach(function (jc) { insertRow_('JOB_CATEGORIES', jc); });
  }

  if (readAllRows_('TAGS').length === 0) {
    [
      { id: 'TAG-01', nama: 'Prestasi', slug: 'prestasi' },
      { id: 'TAG-02', nama: 'Job Fair', slug: 'job-fair' },
      { id: 'TAG-03', nama: 'Vokasi', slug: 'vokasi' },
      { id: 'TAG-04', nama: 'Alumni Sukses', slug: 'alumni-sukses' }
    ].forEach(function (tg) { insertRow_('TAGS', tg); });
  }

  return ok_({ spreadsheetId: ss.getId(), sheets: Object.keys(SHEET_SCHEMAS).length }, 'Sistem siap digunakan.');
}
