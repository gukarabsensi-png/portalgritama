interface ReqLike {
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
}

interface ResLike {
  status: (code: number) => ResLike;
  setHeader: (name: string, value: string) => void;
  send: (body: unknown) => void;
  end: (body?: unknown) => void;
  redirect?: (statusOrUrl: number | string, url?: string) => void;
}

interface ArticleRecord {
  id?: string;
  judul?: string;
  slug?: string;
  subjudul?: string;
  gambarUtama?: string;
  gambarTambahan?: string[];
  firstBodyImageUrl?: string;
  isiBerita?: string;
  isiSnippet?: string;
  metaTitle?: string;
  metaDescription?: string;
  tanggalPublikasi?: string;
  createdAt?: string;
  penulisNama?: string;
}

interface SchoolSettingsRecord {
  namaSekolah?: string;
  headline?: string;
  tagline?: string;
  logoUrl?: string;
  bannerUrl?: string;
  warnaIdentitas?: string;
}

interface PublicArticleShareData {
  school?: SchoolSettingsRecord | null;
  article?: ArticleRecord | null;
}

interface PublicShareImageData {
  mimeType?: string;
  base64?: string;
}

function getQueryString(
  req: ReqLike,
  key: string
): string {
  const val = req.query?.[key];
  if (Array.isArray(val)) return String(val[0] || '').trim();
  if (val !== undefined && val !== null && String(val).trim() !== '') {
    return String(val).trim();
  }
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'https://localhost');
      return String(parsed.searchParams.get(key) || '').trim();
    } catch {
      return '';
    }
  }
  return '';
}

function getHeaderString(
  headers: Record<string, string | string[] | undefined> | undefined,
  key: string
): string {
  if (!headers) return '';
  const direct = headers[key] ?? headers[key.toLowerCase()];
  if (Array.isArray(direct)) return String(direct[0] || '').trim();
  return String(direct || '').trim();
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHtmlTags(raw: string): string {
  return String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function generateSlugSimple(text: string): string {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function extractFirstImageFromHtml(html?: string): string {
  if (!html) return '';
  const match = String(html).match(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
  if (!match) return '';
  return String(match[1] || match[2] || match[3] || '').trim();
}

function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'youtu.be') {
      return u.pathname.split('/').filter(Boolean)[0] || null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (u.pathname.startsWith('/watch')) return u.searchParams.get('v');
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') {
        return parts[1] || null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function extractDriveFileId(url: string): string | null {
  const m =
    url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
    url.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i) ||
    url.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i);
  return m && m[1] ? m[1] : null;
}

function isDirectVideoUrl(url: string): boolean {
  const clean = url.toLowerCase().split('?')[0].split('#')[0];
  return (
    clean.startsWith('data:video/') ||
    /\.(mp4|webm|ogg|mov|m4v)$/.test(clean) ||
    (url.toLowerCase().includes('drive.google.com/') && url.toLowerCase().includes('ext=mp4'))
  );
}

function buildImageCandidateUrls(
  article: ArticleRecord | null,
  school: SchoolSettingsRecord | null,
  origin: string
): string[] {
  const rawSources: string[] = [];
  if (article) {
    if (article.gambarUtama) rawSources.push(String(article.gambarUtama).trim());
    if (Array.isArray(article.gambarTambahan)) {
      for (const extra of article.gambarTambahan) {
        if (extra) rawSources.push(String(extra).trim());
      }
    }
    if (article.firstBodyImageUrl) rawSources.push(String(article.firstBodyImageUrl).trim());
    const extracted = extractFirstImageFromHtml(article.isiBerita);
    if (extracted) rawSources.push(extracted);
  }
  if (school?.logoUrl) rawSources.push(String(school.logoUrl).trim());
  if (school?.bannerUrl) rawSources.push(String(school.bannerUrl).trim());

  const resolved: string[] = [];
  const pushUnique = (u: string) => {
    if (u && !resolved.includes(u)) resolved.push(u);
  };

  for (const item of rawSources) {
    if (!item) continue;
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(item)) {
      pushUnique(item);
      continue;
    }
    if (item.startsWith('/') && origin) {
      pushUnique(`${origin}${item}`);
      continue;
    }
    if (/^https?:\/\//i.test(item)) {
      const ytId = extractYouTubeId(item);
      if (ytId) {
        pushUnique(`https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`);
        pushUnique(`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`);
        continue;
      }
      const driveId = extractDriveFileId(item);
      if (driveId) {
        if (!item.toLowerCase().includes('ext=mp4')) {
          pushUnique(`https://lh3.googleusercontent.com/d/${driveId}=w1200`);
          pushUnique(`https://drive.google.com/thumbnail?id=${driveId}&sz=w1200`);
          pushUnique(`https://drive.usercontent.google.com/download?id=${driveId}&export=view`);
          pushUnique(`https://drive.google.com/uc?export=download&id=${driveId}`);
        }
        continue;
      }
      if (!isDirectVideoUrl(item)) {
        pushUnique(item);
      }
    }
  }
  return resolved;
}

function decodeBase64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  const globalBuf = (globalThis as { Buffer?: { from: (s: string, enc: string) => Uint8Array } }).Buffer;
  if (globalBuf) {
    return globalBuf.from(clean, 'base64');
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toNodeBufferOrBytes(bytes: Uint8Array): Uint8Array {
  const globalBuf = (globalThis as { Buffer?: { from: (arr: Uint8Array) => Uint8Array } }).Buffer;
  return globalBuf ? globalBuf.from(bytes) : bytes;
}

function inferImageMimeFromCandidates(candidates: string[]): string {
  const first = candidates[0];
  if (!first) return 'image/jpeg';
  const dataMatch = first.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/i);
  if (dataMatch) {
    const mime = dataMatch[1].toLowerCase();
    return mime === 'image/jpg' ? 'image/jpeg' : mime;
  }
  const clean = first.toLowerCase().split('?')[0];
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i += 1) {
    out[4 + i] = type.charCodeAt(i);
  }
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return out;
}

/**
 * Menghasilkan PNG raster 300x158 (rasio 1.9:1) murni tanpa dependensi eksternal
 * sebagai fallback terakhir apabila artikel & pengaturan sekolah sama sekali tidak memiliki gambar.
 */
function renderSolidCardPng(accentHex: string): Uint8Array {
  const width = 300;
  const height = 158;
  const hex = /^#[0-9a-fA-F]{6}$/.test(accentHex) ? accentHex.slice(1) : '0F294A';
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);

  const rowStride = 1 + width * 3;
  const raw = new Uint8Array(rowStride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * rowStride;
    raw[rowStart] = 0;
    const isBand = y >= 18 && y <= 24;
    for (let x = 0; x < width; x += 1) {
      const p = rowStart + 1 + x * 3;
      raw[p] = isBand ? 37 : r;
      raw[p + 1] = isBand ? 99 : g;
      raw[p + 2] = isBand ? 235 : b;
    }
  }

  const blocks: Uint8Array[] = [new Uint8Array([0x78, 0x01])];
  const maxBlock = 65535;
  for (let offset = 0; offset < raw.length; offset += maxBlock) {
    const len = Math.min(maxBlock, raw.length - offset);
    const isFinal = offset + len >= raw.length ? 1 : 0;
    const header = new Uint8Array(5);
    header[0] = isFinal;
    header[1] = len & 0xff;
    header[2] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    header[3] = nlen & 0xff;
    header[4] = (nlen >>> 8) & 0xff;
    blocks.push(header);
    blocks.push(raw.subarray(offset, offset + len));
  }
  const adlerBuf = new Uint8Array(4);
  new DataView(adlerBuf.buffer).setUint32(0, adler32(raw), false);
  blocks.push(adlerBuf);

  let compressedLen = 0;
  for (const part of blocks) compressedLen += part.length;
  const compressed = new Uint8Array(compressedLen);
  let pos = 0;
  for (const part of blocks) {
    compressed.set(part, pos);
    pos += part.length;
  }

  const ihdrData = new Uint8Array(13);
  const ihdrView = new DataView(ihdrData.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdrData[8] = 8;
  ihdrData[9] = 2;
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = makePngChunk('IHDR', ihdrData);
  const idat = makePngChunk('IDAT', compressed);
  const iend = makePngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(signature.length + ihdr.length + idat.length + iend.length);
  let cursor = 0;
  for (const seg of [signature, ihdr, idat, iend]) {
    png.set(seg, cursor);
    cursor += seg.length;
  }
  return png;
}

async function callGasPublic<T>(gasUrl: string, fn: string, args: unknown[]): Promise<T | null> {
  if (!gasUrl || !/^https?:\/\//i.test(gasUrl)) return null;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 7500) : null;
  try {
    const resp = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ fn, args }),
      redirect: 'follow',
      signal: controller ? controller.signal : undefined,
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { success?: boolean; data?: T };
    if (json && json.success && json.data !== undefined) {
      return json.data;
    }
    return null;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function matchArticleBySlug(articles: ArticleRecord[], rawSlug: string): ArticleRecord | null {
  if (!rawSlug || !Array.isArray(articles)) return null;
  let decoded = rawSlug.trim();
  try {
    decoded = decodeURIComponent(decoded).trim();
  } catch {
    // Gunakan slug mentah jika decode gagal
  }
  const lower = decoded.toLowerCase();
  return (
    articles.find((a) => String(a.slug || '').trim() === decoded || String(a.slug || '').trim() === rawSlug) ||
    articles.find((a) => String(a.slug || '').trim().toLowerCase() === lower) ||
    articles.find((a) => generateSlugSimple(a.judul || '') === lower || String(a.id || '').trim() === decoded) ||
    null
  );
}

async function fetchPublicSharePayload(
  gasUrl: string,
  type: string,
  slug: string
): Promise<{ school: SchoolSettingsRecord | null; article: ArticleRecord | null }> {
  if (slug && type === 'berita') {
    const fast = await callGasPublic<PublicArticleShareData>(gasUrl, 'getPublicArticleShareData', [slug]);
    if (fast && (fast.article || fast.school)) {
      return {
        school: fast.school || null,
        article: fast.article || null,
      };
    }
  }

  const [articles, school] = await Promise.all([
    slug && type === 'berita'
      ? callGasPublic<ArticleRecord[]>(gasUrl, 'getArticles', [null, true])
      : Promise.resolve(null),
    callGasPublic<SchoolSettingsRecord>(gasUrl, 'getSchoolSettings', []),
  ]);

  return {
    school: school || null,
    article: Array.isArray(articles) && slug ? matchArticleBySlug(articles, slug) : null,
  };
}

async function fetchImageBytesFromUrl(url: string): Promise<{ mimeType: string; bytes: Uint8Array } | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 7000) : null;
  try {
    const imgResp = await fetch(url, {
      redirect: 'follow',
      headers: {
        // Jangan iklankan image/webp agar Google Drive / CDN mengembalikan JPEG/PNG yang kompatibel WhatsApp
        Accept: 'image/jpeg,image/png,image/gif,image/*;q=0.5',
        'User-Agent': 'Mozilla/5.0 (compatible; PortalSharePreview/1.0)',
      },
      signal: controller ? controller.signal : undefined,
    });
    const rawContentType = (imgResp.headers.get('content-type') || '').toLowerCase();
    const mimeType = rawContentType.split(';')[0].trim();
    if (!imgResp.ok || !mimeType.startsWith('image/') || mimeType === 'image/svg+xml') {
      return null;
    }
    const buf = new Uint8Array(await imgResp.arrayBuffer());
    if (buf.byteLength < 64) {
      return null;
    }
    return { mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType, bytes: buf };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export default async function handler(req: ReqLike, res: ResLike) {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env || {};
  const gasUrl = String(env.GAS_API_URL || env.VITE_GAS_API_URL || '').trim();

  const type = getQueryString(req, 'type') || 'berita';
  const slug = getQueryString(req, 'slug');
  const wantImage = getQueryString(req, 'img') === '1';

  const proto = getHeaderString(req.headers, 'x-forwarded-proto') || 'https';
  const host =
    getHeaderString(req.headers, 'x-forwarded-host') ||
    getHeaderString(req.headers, 'host') ||
    'localhost';
  const origin = `${proto}://${host}`;

  const { school, article } = await fetchPublicSharePayload(gasUrl, type, slug);
  const schoolName = String(school?.namaSekolah || 'Portal Informasi Sekolah').trim();
  const candidates = buildImageCandidateUrls(article, school, origin);

  if (wantImage) {
    for (const source of candidates) {
      if (source.startsWith('data:image/')) {
        const match = source.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i);
        if (match) {
          const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
          const bytes = decodeBase64ToBytes(match[2]);
          if (bytes.byteLength > 0) {
            res.status(200);
            res.setHeader('Content-Type', mime);
            res.setHeader('Content-Length', String(bytes.byteLength));
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
            res.end(toNodeBufferOrBytes(bytes));
            return;
          }
        }
        continue;
      }

      if (/^https?:\/\//i.test(source)) {
        const fetched = await fetchImageBytesFromUrl(source);
        if (fetched) {
          res.status(200);
          res.setHeader('Content-Type', fetched.mimeType);
          res.setHeader('Content-Length', String(fetched.bytes.byteLength));
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
          res.end(toNodeBufferOrBytes(fetched.bytes));
          return;
        }
      }
    }

    if (slug && type === 'berita' && gasUrl) {
      const driveFallback = await callGasPublic<PublicShareImageData | null>(
        gasUrl,
        'getPublicArticleShareImage',
        [slug]
      );
      if (driveFallback?.base64 && driveFallback?.mimeType?.startsWith('image/')) {
        const bytes = decodeBase64ToBytes(driveFallback.base64);
        if (bytes.byteLength > 0) {
          const mime = driveFallback.mimeType === 'image/jpg' ? 'image/jpeg' : driveFallback.mimeType;
          res.status(200);
          res.setHeader('Content-Type', mime);
          res.setHeader('Content-Length', String(bytes.byteLength));
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
          res.end(toNodeBufferOrBytes(bytes));
          return;
        }
      }
    }

    const fallbackPng = renderSolidCardPng(String(school?.warnaIdentitas || '#0F294A'));
    res.status(200);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Length', String(fallbackPng.byteLength));
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store');
    res.end(toNodeBufferOrBytes(fallbackPng));
    return;
  }

  const resolvedSlug = article?.slug || slug;
  const targetHashPath = resolvedSlug ? `/#/berita/${encodeURIComponent(resolvedSlug)}` : '/#/berita';
  const destinationUrl = `${origin}${targetHashPath}`;
  const shareSelfUrl = resolvedSlug
    ? `${origin}/api/share?type=berita&slug=${encodeURIComponent(resolvedSlug)}`
    : `${origin}/`;

  const ogTitle = article
    ? `${article.metaTitle || article.judul || schoolName} — ${schoolName}`
    : `${schoolName}${school?.headline ? ` — ${school.headline}` : ''}`;
  const ogDescription = article
    ? (
        article.metaDescription ||
        article.subjudul ||
        article.isiSnippet ||
        stripHtmlTags(article.isiBerita || '')
      ).slice(0, 160)
    : [school?.headline, school?.tagline].filter(Boolean).join(' · ') || 'Portal Informasi Sekolah Terpadu';
  const ogImageUrl = resolvedSlug
    ? `${origin}/api/share?type=berita&slug=${encodeURIComponent(resolvedSlug)}&img=1`
    : `${origin}/api/share?type=berita&img=1`;
  const ogImageType = inferImageMimeFromCandidates(candidates);

  const html = `<!doctype html>
<html lang="id" prefix="og: https://ogp.me/ns#">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(ogTitle)}</title>
    <meta name="description" content="${escapeHtml(ogDescription)}" />
    <meta property="og:type" content="${article ? 'article' : 'website'}" />
    <meta property="og:site_name" content="${escapeHtml(schoolName)}" />
    <meta property="og:title" content="${escapeHtml(ogTitle)}" />
    <meta property="og:description" content="${escapeHtml(ogDescription)}" />
    <meta property="og:url" content="${escapeHtml(shareSelfUrl)}" />
    <meta property="og:image" content="${escapeHtml(ogImageUrl)}" />
    <meta property="og:image:secure_url" content="${escapeHtml(ogImageUrl)}" />
    <meta property="og:image:type" content="${escapeHtml(ogImageType)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(article?.judul || schoolName)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(ogTitle)}" />
    <meta name="twitter:description" content="${escapeHtml(ogDescription)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImageUrl)}" />
    <meta name="twitter:image:src" content="${escapeHtml(ogImageUrl)}" />
    <link rel="image_src" href="${escapeHtml(ogImageUrl)}" />
    <link rel="canonical" href="${escapeHtml(destinationUrl)}" />
  </head>
  <body style="font-family:sans-serif;padding:24px;color:#0F172A;max-width:640px;margin:0 auto;">
    <h1 style="font-size:18px;margin-bottom:8px;">${escapeHtml(ogTitle)}</h1>
    <p style="font-size:14px;color:#475569;margin-bottom:16px;">${escapeHtml(ogDescription)}</p>
    <p><a href="${escapeHtml(destinationUrl)}" style="color:#1D4ED8;font-weight:600;">Buka berita selengkapnya</a></p>
    <noscript><meta http-equiv="refresh" content="1;url=${escapeHtml(destinationUrl)}" /></noscript>
    <script>window.location.replace(${JSON.stringify(destinationUrl)});</script>
  </body>
</html>`;

  res.status(200);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', article ? 'public, max-age=120, s-maxage=300' : 'no-store');
  res.send(html);
}
