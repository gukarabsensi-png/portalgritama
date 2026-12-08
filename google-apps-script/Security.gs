/**
 * Security.gs
 * Hashing kata sandi (SHA-256 + salt), manajemen session token di CacheService,
 * sanitasi XSS, dan validasi RBAC di sisi server.
 */

function generateSalt_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 24);
}

function hashPassword_(password, salt) {
  var raw = salt + ':' + password;
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  return digest.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function sanitizeText_(input) {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, '')
    .trim();
}

function createSession_(userRow) {
  var token = 'sess_' + Utilities.getUuid().replace(/-/g, '');
  var normalizedRole = String(userRow.role || '') === 'ADMIN_ALUMNI' ? 'ADMIN_BKK' : userRow.role;
  var safeUser = {
    id: userRow.id,
    nama: userRow.nama,
    email: userRow.email,
    role: normalizedRole,
    status: userRow.status,
    avatarUrl: userRow.avatarUrl || '',
    alumniId: userRow.alumniId || '',
    companyId: userRow.companyId || ''
  };
  var payload = {
    token: token,
    user: safeUser,
    expiresAt: new Date(Date.now() + CONFIG.SESSION_TTL_SECONDS * 1000).toISOString()
  };
  CacheService.getScriptCache().put('SESSION_' + token, JSON.stringify(payload), CONFIG.SESSION_TTL_SECONDS);
  return payload;
}

function getSession_(token) {
  if (!token) return null;
  var raw = CacheService.getScriptCache().get('SESSION_' + token);
  if (!raw) return null;
  var parsed = JSON.parse(raw);
  if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
    revokeSession_(token);
    return null;
  }
  return parsed;
}

function revokeSession_(token) {
  if (token) {
    CacheService.getScriptCache().remove('SESSION_' + token);
  }
}

function requireAuth_(token, allowedRoles) {
  var sess = getSession_(token);
  if (!sess) {
    throw new Error('Sesi tidak valid atau telah kedaluwarsa. Silakan login kembali.');
  }
  if (allowedRoles && allowedRoles.indexOf(sess.user.role) === -1) {
    throw new Error('Akses ditolak untuk peran ' + sess.user.role);
  }
  return sess.user;
}

function ok_(data, message) {
  return { success: true, data: data, message: message || '' };
}

function fail_(err) {
  return { success: false, error: typeof err === 'string' ? err : err.message };
}

function jsonOutput_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
