/**
 * NotificationService.gs
 * Pencatatan log aktivitas (audit trail) dan notifikasi pengguna.
 */

function logActivity_(actor, aksi, modul, detail) {
  try {
    insertRow_('ACTIVITY_LOGS', {
      id: 'LOG-' + Utilities.getUuid().slice(0, 8),
      userId: actor ? actor.id : 'SYSTEM',
      userName: actor ? actor.nama : 'System',
      userRole: actor ? actor.role : 'SYSTEM',
      aksi: aksi,
      modul: modul,
      detail: sanitizeText_(detail)
    });
  } catch (e) {
    // Jangan gagalkan operasi utama bila pencatatan log mengalami gangguan
  }
}

function createNotification_(targetUserId, targetRole, judul, pesan, link) {
  insertRow_('NOTIFICATIONS', {
    id: 'NTF-' + Utilities.getUuid().slice(0, 8),
    targetUserId: targetUserId || '',
    targetRole: targetRole || '',
    judul: sanitizeText_(judul),
    pesan: sanitizeText_(pesan),
    dibaca: false,
    link: link || ''
  });
}

function getNotifications(token) {
  try {
    var sess = getSession_(token);
    var actor = sess ? sess.user : null;
    if (!actor) return ok_([]);
    var rows = readAllRows_('NOTIFICATIONS').filter(function (n) {
      return (
        String(n.targetUserId) === String(actor.id) ||
        String(n.targetRole) === String(actor.role) ||
        ((actor.role === 'SUPER_ADMIN' || actor.role === 'ADMIN_UTAMA') && Boolean(n.targetRole))
      );
    }).map(function (n) {
      var copy = Object.assign({}, n);
      copy.dibaca = copy.dibaca === true || copy.dibaca === 'true';
      return copy;
    });
    rows.sort(function (a, b) {
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
    return ok_(rows);
  } catch (e) {
    return fail_(e);
  }
}

function markNotificationRead(token, id) {
  try {
    var sess = getSession_(token);
    if (!sess) return ok_(null);
    updateRowById_('NOTIFICATIONS', id, { dibaca: true });
    return ok_(null);
  } catch (e) {
    return fail_(e);
  }
}

function getActivityLogs(token) {
  try {
    requireAuth_(token, ['SUPER_ADMIN']);
    var rows = readAllRows_('ACTIVITY_LOGS');
    rows.sort(function (a, b) {
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
    return ok_(rows);
  } catch (e) {
    return fail_(e);
  }
}
