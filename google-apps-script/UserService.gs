/**
 * UserService.gs
 * Manajemen pengguna dan kontrol peran (Super Admin).
 */

var VALID_USER_ROLES_ = [
  'SUPER_ADMIN',
  'ADMIN_UTAMA',
  'ADMIN_BULETIN',
  'EDITOR',
  'PENULIS',
  'ADMIN_BKK',
  'GURU',
  'SISWA',
  'ALUMNI',
  'PERUSAHAAN'
];

var VALID_USER_STATUSES_ = ['Active', 'Pending', 'Suspended'];

function sanitizeUserOutput_(u) {
  return {
    id: u.id,
    nama: u.nama,
    email: u.email,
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
}

function syncUserRoleRow_(userId, roleCode) {
  var rows = readAllRows_('USER_ROLES');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].userId) === String(userId)) {
      updateRowById_('USER_ROLES', rows[i].id, { roleCode: roleCode });
      return;
    }
  }
  insertRow_('USER_ROLES', {
    id: 'UR-' + Utilities.getUuid().slice(0, 8),
    userId: userId,
    roleCode: roleCode
  });
}

function getUsers(token) {
  try {
    requireAuth_(token, ['SUPER_ADMIN']);
    var users = readAllRows_('USERS').map(sanitizeUserOutput_);
    return ok_(users);
  } catch (e) {
    return fail_(e);
  }
}

function createUser(token, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN']);
    var email = validateEmail_(payload && payload.email);
    var nama = sanitizeText_(requireNonEmpty_(payload && payload.nama, 'Nama'));
    var password = requireNonEmpty_(payload && payload.password, 'Kata sandi');
    if (password.length < 8) throw new Error('Kata sandi minimal 8 karakter.');

    var role = String((payload && payload.role) || '');
    if (VALID_USER_ROLES_.indexOf(role) === -1) {
      throw new Error('Role pengguna tidak valid.');
    }

    var status = (payload && payload.status) ? String(payload.status) : 'Active';
    if (VALID_USER_STATUSES_.indexOf(status) === -1) {
      throw new Error('Status akun tidak valid.');
    }

    var users = readAllRows_('USERS');
    var dup = users.some(function (u) { return String(u.email).toLowerCase() === email; });
    if (dup) throw new Error('Email sudah terdaftar.');

    var salt = generateSalt_();
    var created = insertRow_('USERS', {
      id: 'USR-' + Utilities.getUuid().slice(0, 8),
      nama: nama,
      email: email,
      passwordHash: hashPassword_(password, salt),
      salt: salt,
      role: role,
      status: status,
      failedAttempts: 0,
      lockedUntil: ''
    });
    syncUserRoleRow_(created.id, role);
    logActivity_(actor, 'TAMBAH_PENGGUNA', 'Pengaturan', 'Menambahkan akun ' + email + ' (' + role + ' / ' + status + ')');
    return ok_(sanitizeUserOutput_(created), 'Pengguna baru berhasil ditambahkan.');
  } catch (e) {
    return fail_(e);
  }
}

function updateUser(token, id, payload) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN']);
    var users = readAllRows_('USERS');
    var target = null;
    for (var i = 0; i < users.length; i++) {
      if (String(users[i].id) === String(id)) {
        target = users[i];
        break;
      }
    }
    if (!target) throw new Error('Pengguna tidak ditemukan.');

    var nextNama = payload && payload.nama !== undefined
      ? sanitizeText_(requireNonEmpty_(payload.nama, 'Nama'))
      : target.nama;
    var nextEmail = payload && payload.email !== undefined
      ? validateEmail_(payload.email)
      : String(target.email).toLowerCase();

    var emailDup = users.some(function (u) {
      return String(u.id) !== String(id) && String(u.email).toLowerCase() === nextEmail;
    });
    if (emailDup) throw new Error('Email sudah digunakan oleh akun lain.');

    var nextRole = (payload && payload.role !== undefined) ? String(payload.role) : String(target.role);
    if (VALID_USER_ROLES_.indexOf(nextRole) === -1) {
      throw new Error('Role pengguna tidak valid.');
    }

    var nextStatus = (payload && payload.status !== undefined) ? String(payload.status) : String(target.status);
    if (VALID_USER_STATUSES_.indexOf(nextStatus) === -1) {
      throw new Error('Status akun tidak valid.');
    }

    if (String(target.id) === String(actor.id) && (nextRole !== 'SUPER_ADMIN' || nextStatus !== 'Active')) {
      throw new Error('Anda tidak dapat menurunkan role atau menonaktifkan akun Super Admin yang sedang digunakan.');
    }

    if (String(target.role) === 'SUPER_ADMIN' && String(target.status) === 'Active' && (nextRole !== 'SUPER_ADMIN' || nextStatus !== 'Active')) {
      var otherActiveSuperAdmins = users.filter(function (u) {
        return String(u.id) !== String(id) && String(u.role) === 'SUPER_ADMIN' && String(u.status) === 'Active';
      });
      if (otherActiveSuperAdmins.length === 0) {
        throw new Error('Minimal harus terdapat satu akun Super Admin yang aktif.');
      }
    }

    var patch = {
      nama: nextNama,
      email: nextEmail,
      role: nextRole,
      status: nextStatus
    };

    if (payload && payload.newPassword !== undefined && String(payload.newPassword).trim() !== '') {
      if (String(target.role) === 'SUPER_ADMIN') {
        throw new Error('Akun Super Admin dilarang di-reset kata sandinya. Gunakan menu Ganti Sandi pada akun masing-masing.');
      }
      var newPwd = String(payload.newPassword);
      if (newPwd.length < 8) throw new Error('Kata sandi baru minimal 8 karakter.');
      var newSalt = generateSalt_();
      patch.salt = newSalt;
      patch.passwordHash = hashPassword_(newPwd, newSalt);
    }

    if (payload && payload.unlockAccount) {
      patch.failedAttempts = 0;
      patch.lockedUntil = '';
    }

    var updated = updateRowById_('USERS', id, patch);
    syncUserRoleRow_(id, nextRole);
    logActivity_(actor, 'UBAH_PENGGUNA', 'Pengaturan', 'Memperbarui akun ' + nextEmail + ' (' + nextRole + ' / ' + nextStatus + ')');
    return ok_(sanitizeUserOutput_(updated), 'Data akun pengguna berhasil diperbarui.');
  } catch (e) {
    return fail_(e);
  }
}

function updateUserRoleAndStatus(token, id, role, status) {
  var res = updateUser(token, id, { role: role, status: status });
  if (!res.success) return res;
  return ok_(null, 'Hak akses pengguna diperbarui.');
}

function deleteUser(token, id) {
  try {
    var actor = requireAuth_(token, ['SUPER_ADMIN']);
    var users = readAllRows_('USERS');
    var target = null;
    for (var i = 0; i < users.length; i++) {
      if (String(users[i].id) === String(id)) {
        target = users[i];
        break;
      }
    }
    if (!target) throw new Error('Pengguna tidak ditemukan.');

    if (String(target.id) === String(actor.id)) {
      throw new Error('Anda tidak dapat menghapus akun Super Admin yang sedang digunakan.');
    }

    if (String(target.role) === 'SUPER_ADMIN') {
      var otherActiveSuperAdmins = users.filter(function (u) {
        return String(u.id) !== String(id) && String(u.role) === 'SUPER_ADMIN' && String(u.status) === 'Active';
      });
      if (otherActiveSuperAdmins.length === 0) {
        throw new Error('Tidak dapat menghapus satu-satunya akun Super Admin yang aktif.');
      }
    }

    deleteRowById_('USERS', id);

    var userRoles = readAllRows_('USER_ROLES');
    for (var j = 0; j < userRoles.length; j++) {
      if (String(userRoles[j].userId) === String(id)) {
        deleteRowById_('USER_ROLES', userRoles[j].id);
      }
    }

    var alumniRows = readAllRows_('ALUMNI');
    for (var k = 0; k < alumniRows.length; k++) {
      if (String(alumniRows[k].userId) === String(id)) {
        updateRowById_('ALUMNI', alumniRows[k].id, { userId: '' });
      }
    }

    logActivity_(actor, 'HAPUS_PENGGUNA', 'Pengaturan', 'Menghapus akun ' + target.email);
    return ok_(null, 'Akun pengguna berhasil dihapus.');
  } catch (e) {
    return fail_(e);
  }
}

function changeOwnPassword(token, currentPassword, newPassword) {
  try {
    var actor = requireAuth_(token);
    var curPwd = String(currentPassword || '');
    var nextPwd = String(newPassword || '');
    if (!curPwd) throw new Error('Kata sandi saat ini wajib diisi.');
    if (nextPwd.trim().length < 8) throw new Error('Kata sandi baru minimal 8 karakter.');

    var users = readAllRows_('USERS');
    var target = null;
    for (var i = 0; i < users.length; i++) {
      if (String(users[i].id) === String(actor.id)) {
        target = users[i];
        break;
      }
    }
    if (!target) throw new Error('Akun pengguna tidak ditemukan.');
    if (String(target.status) !== 'Active') throw new Error('Akun Anda tidak aktif.');

    if (hashPassword_(curPwd, target.salt) !== target.passwordHash) {
      throw new Error('Kata sandi saat ini tidak sesuai.');
    }
    if (nextPwd === curPwd) {
      throw new Error('Kata sandi baru harus berbeda dari kata sandi saat ini.');
    }

    var newSalt = generateSalt_();
    updateRowById_('USERS', target.id, {
      salt: newSalt,
      passwordHash: hashPassword_(nextPwd, newSalt)
    });

    logActivity_(actor, 'GANTI_KATA_SANDI', 'Auth', actor.nama + ' memperbarui kata sandi akunnya.');
    return ok_(null, 'Kata sandi Anda berhasil diperbarui.');
  } catch (e) {
    return fail_(e);
  }
}
