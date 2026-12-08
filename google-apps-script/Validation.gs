/**
 * Validation.gs
 * Validasi seluruh input sebelum operasi tulis Spreadsheet dan Drive.
 */

function requireNonEmpty_(val, fieldLabel) {
  if (val === null || val === undefined || String(val).trim() === '') {
    throw new Error(fieldLabel + ' wajib diisi.');
  }
  return String(val).trim();
}

function validateEmail_(email) {
  var clean = requireNonEmpty_(email, 'Email').toLowerCase();
  var re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!re.test(clean)) {
    throw new Error('Format email tidak valid.');
  }
  return clean;
}

function validateUploadFile_(mimeType, sizeBytes, category) {
  if (sizeBytes > CONFIG.MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran file melebihi batas maksimum ' + Math.round(CONFIG.MAX_UPLOAD_BYTES / (1024 * 1024)) + ' MB.');
  }
  var cleanMime = String(mimeType || '').toLowerCase().trim();
  var allowedImages = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
  var allowedDocs = ['application/pdf'];
  var allowedVideos = ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'];
  if (category === 'CV' || category === 'CERTIFICATES' || category === 'MAGAZINES') {
    if (allowedDocs.indexOf(cleanMime) === -1) {
      throw new Error('Hanya berkas PDF yang diizinkan.');
    }
  } else if (
    allowedImages.indexOf(cleanMime) === -1 &&
    allowedDocs.indexOf(cleanMime) === -1 &&
    allowedVideos.indexOf(cleanMime) === -1
  ) {
    throw new Error('Tipe berkas tidak diizinkan (' + cleanMime + ').');
  }
}

function validateSocialUrl_(rawUrl, label) {
  var trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  var lower = trimmed.toLowerCase();
  if (lower.indexOf('javascript:') === 0 || lower.indexOf('data:') === 0 || lower.indexOf('vbscript:') === 0) {
    throw new Error((label || 'Tautan media sosial') + ': skema URL tidak diizinkan.');
  }
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    trimmed = 'https://' + trimmed.replace(/^\/+/, '');
  }
  if (!/^https?:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}([:/?#].*)?$/i.test(trimmed) || /\s/.test(trimmed)) {
    throw new Error((label || 'Tautan media sosial') + ': format URL harus diawali https:// atau http:// dan memiliki domain yang valid.');
  }
  return trimmed;
}

function normalizeWhatsappDigits_(raw) {
  var digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.charAt(0) === '0') {
    return '62' + digits.slice(1);
  }
  return digits;
}

function defaultSocialMediaSettings_() {
  return {
    instagram: { url: '', enabled: true },
    facebook: { url: '', enabled: true },
    youtube: { url: '', enabled: true },
    tiktok: { url: '', enabled: true },
    whatsapp: {
      number: '',
      enabled: false,
      label: 'Humas & Layanan Sekolah',
      defaultMessage: 'Halo Admin/Humas, saya ingin menanyakan informasi terkait sekolah dan BKK.'
    }
  };
}

function normalizeSocialMediaSettings_(raw, strictValidation) {
  var defaults = defaultSocialMediaSettings_();
  var src = (raw && typeof raw === 'object') ? raw : {};
  var platforms = [
    { key: 'instagram', label: 'Instagram' },
    { key: 'facebook', label: 'Facebook' },
    { key: 'youtube', label: 'YouTube' },
    { key: 'tiktok', label: 'TikTok' }
  ];
  var out = {};
  platforms.forEach(function (p) {
    var entry = src[p.key] && typeof src[p.key] === 'object' ? src[p.key] : {};
    var cleanUrl = '';
    if (strictValidation) {
      cleanUrl = validateSocialUrl_(entry.url || '', p.label);
    } else {
      try {
        cleanUrl = validateSocialUrl_(entry.url || '', p.label);
      } catch (e) {
        cleanUrl = '';
      }
    }
    out[p.key] = {
      url: cleanUrl,
      enabled: entry.enabled !== false && entry.enabled !== 'false'
    };
  });

  var waRaw = src.whatsapp && typeof src.whatsapp === 'object' ? src.whatsapp : {};
  var waDigits = normalizeWhatsappDigits_(waRaw.number || '');
  if (strictValidation && waDigits && (waDigits.length < 9 || waDigits.length > 16)) {
    throw new Error('WhatsApp Admin/Humas harus berisi 9–16 digit angka (contoh: 6281234567890).');
  }
  out.whatsapp = {
    number: waDigits,
    enabled: waRaw.enabled === true || waRaw.enabled === 'true',
    label: sanitizeText_(waRaw.label || defaults.whatsapp.label),
    defaultMessage: sanitizeText_(waRaw.defaultMessage || defaults.whatsapp.defaultMessage)
  };
  return out;
}

