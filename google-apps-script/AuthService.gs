/**
 * AuthService.gs
 * Autentikasi terpadu, pembatasan percobaan login, dan manajemen session.
 */

function loginUser(email, password) {
  try {
    var cleanEmail = validateEmail_(email);
    requireNonEmpty_(password, 'Kata sandi');

    var users = readAllRows_('USERS');
    var user = null;
    for (var i = 0; i < users.length; i++) {
      if (String(users[i].email).toLowerCase() === cleanEmail) {
        user = users[i];
        break;
      }
    }
    if (!user) return fail_('Email atau kata sandi tidak valid.');

    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
      return fail_('Akun sementara dikunci karena terlalu banyak percobaan login gagal.');
    }
    if (user.status !== 'Active') {
      return fail_('Akun berstatus ' + user.status + '. Hubungi Admin.');
    }

    var hashed = hashPassword_(password, user.salt);
    if (hashed !== user.passwordHash) {
      var attempts = Number(user.failedAttempts || 0) + 1;
      var patch = { failedAttempts: attempts };
      if (attempts >= CONFIG.MAX_LOGIN_ATTEMPTS) {
        patch.lockedUntil = new Date(Date.now() + CONFIG.LOCKOUT_MINUTES * 60000).toISOString();
      }
      updateRowById_('USERS', user.id, patch);
      return fail_('Email atau kata sandi tidak valid.');
    }

    updateRowById_('USERS', user.id, { failedAttempts: 0, lockedUntil: '' });
    var session = createSession_(user);
    logActivity_(session.user, 'LOGIN', 'Auth', 'Pengguna masuk ke portal.');
    return ok_(session, 'Login berhasil.');
  } catch (e) {
    return fail_(e);
  }
}

function logoutUser(token) {
  try {
    var sess = getSession_(token);
    if (sess) {
      logActivity_(sess.user, 'LOGOUT', 'Auth', 'Pengguna keluar dari portal.');
      revokeSession_(token);
    }
    return ok_(null, 'Logout berhasil.');
  } catch (e) {
    return fail_(e);
  }
}

function getCurrentUser(token) {
  try {
    return ok_(getSession_(token));
  } catch (e) {
    return fail_(e);
  }
}
