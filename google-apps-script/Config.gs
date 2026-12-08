/**
 * Config.gs
 * Konfigurasi pusat backend Google Apps Script.
 * Simpan Spreadsheet ID dan Secret melalui PropertiesService (Script Properties), jangan hardcode rahasia produksi.
 */

var CONFIG = {
  APP_NAME: 'Integrated School Information Portal',
  SESSION_TTL_SECONDS: 8 * 60 * 60, // 8 jam
  MAX_LOGIN_ATTEMPTS: 5,
  LOCKOUT_MINUTES: 5,
  MAX_UPLOAD_BYTES: 12 * 1024 * 1024, // 12 MB
  DRIVE_ROOT_FOLDER: 'SCHOOL_PORTAL',
  DRIVE_SUBFOLDERS: [
    'LOGO',
    'ARTICLES',
    'ANNOUNCEMENTS',
    'GALLERIES',
    'COMPANIES',
    'ALUMNI',
    'CV',
    'CERTIFICATES',
    'MAGAZINES',
    'REPORTS',
    'BACKUPS'
  ],
  PRIVATE_FOLDERS: ['CV', 'CERTIFICATES', 'BACKUPS', 'REPORTS']
};

function getScriptConfig_(key, defaultValue) {
  var props = PropertiesService.getScriptProperties();
  var val = props.getProperty(key);
  return val !== null && val !== '' ? val : defaultValue;
}

function setScriptConfig_(key, value) {
  PropertiesService.getScriptProperties().setProperty(key, String(value));
}
