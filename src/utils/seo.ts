import { GENERATED_MEDIA_PATHS } from '../config/appConfig';
import { SchoolSettings } from '../types/portal';
import { isVideoMediaUrl, sanitizeUrl } from './security';

export interface DynamicSeoMetaOptions {
  title: string;
  description: string;
  image?: string;
  url?: string;
  type?: 'website' | 'article';
  siteName?: string;
  jsonLd?: Record<string, unknown> | null;
}

function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      return id || null;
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

function normalizeExternalImageUrl(raw: string): string {
  const ytId = extractYouTubeId(raw);
  if (ytId) {
    return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
  }
  const driveMatch =
    raw.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
    raw.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i) ||
    raw.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i);
  if (driveMatch && driveMatch[1]) {
    return `https://drive.google.com/thumbnail?id=${driveMatch[1]}&sz=w1200`;
  }
  return raw;
}

export function extractFirstImageFromHtml(html?: string): string {
  if (!html) return '';
  const match = String(html).match(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
  if (!match) return '';
  return sanitizeUrl(match[1] || match[2] || match[3] || '');
}

export function resolveAbsoluteMediaUrl(
  rawUrl?: string,
  fallbackPath: string = GENERATED_MEDIA_PATHS.heroCampus
): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const toAbsolute = (val: string) => {
    if (!val) return '';
    if (/^https?:\/\//i.test(val)) return val;
    if (val.startsWith('/')) return origin ? `${origin}${val}` : val;
    return val;
  };

  const clean = sanitizeUrl(rawUrl);
  if (clean && !clean.startsWith('data:')) {
    const normalized = normalizeExternalImageUrl(clean);
    if (!isVideoMediaUrl(normalized)) {
      return toAbsolute(normalized);
    }
  }
  if (!fallbackPath) return '';
  const cleanFallback = sanitizeUrl(fallbackPath);
  if (cleanFallback && !cleanFallback.startsWith('data:')) {
    return toAbsolute(cleanFallback);
  }
  return '';
}

export function resolveArticleShareImageUrl(
  articleMediaUrl?: string,
  schoolLogoUrl?: string,
  apiShareImgUrl?: string,
  articleBodyHtml?: string
): string {
  const bodyImg = extractFirstImageFromHtml(articleBodyHtml);
  const primaryMedia = articleMediaUrl || bodyImg;
  const direct = resolveAbsoluteMediaUrl(primaryMedia, '');
  const cleanMedia = sanitizeUrl(primaryMedia);
  const hasArticleImage = Boolean(direct || (cleanMedia && cleanMedia.startsWith('data:image/')));
  if (apiShareImgUrl) return apiShareImgUrl;
  if (direct) return direct;
  if (cleanMedia && cleanMedia.startsWith('data:image/')) {
    return cleanMedia;
  }
  if (!hasArticleImage && bodyImg) {
    const bodyDirect = resolveAbsoluteMediaUrl(bodyImg, '');
    if (bodyDirect) return bodyDirect;
  }
  return resolveAbsoluteMediaUrl(schoolLogoUrl, '');
}

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMetaTag(attrName: 'name' | 'property', attrValue: string) {
  if (typeof document === 'undefined') return;
  const el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (el) el.remove();
}

function upsertCanonicalLink(href: string) {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertJsonLd(data: Record<string, unknown> | null | undefined) {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('dynamic-json-ld');
  if (!data) {
    if (existing) existing.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'dynamic-json-ld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

export function updateDocumentMeta(options: DynamicSeoMetaOptions) {
  if (typeof document === 'undefined') return;

  const cleanTitle = options.title.trim() || 'Portal Informasi Sekolah Terpadu';
  const cleanDesc = options.description.trim().slice(0, 160);
  const currentUrl =
    options.url ||
    (typeof window !== 'undefined' ? window.location.href : '');
  const ogType = options.type || 'website';
  const resolvedImage =
    ogType === 'article'
      ? resolveAbsoluteMediaUrl(options.image, '')
      : resolveAbsoluteMediaUrl(options.image);
  const siteName = options.siteName || 'Portal Informasi Sekolah Terpadu';

  document.title = cleanTitle;

  upsertMetaTag('name', 'description', cleanDesc);
  upsertMetaTag('property', 'og:type', ogType);
  upsertMetaTag('property', 'og:site_name', siteName);
  upsertMetaTag('property', 'og:title', cleanTitle);
  upsertMetaTag('property', 'og:description', cleanDesc);
  if (resolvedImage) {
    upsertMetaTag('property', 'og:image', resolvedImage);
    upsertMetaTag('name', 'twitter:image', resolvedImage);
  } else {
    removeMetaTag('property', 'og:image');
    removeMetaTag('name', 'twitter:image');
  }
  if (currentUrl) {
    upsertMetaTag('property', 'og:url', currentUrl);
    upsertCanonicalLink(currentUrl);
  }
  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:title', cleanTitle);
  upsertMetaTag('name', 'twitter:description', cleanDesc);

  if (options.jsonLd !== undefined) {
    upsertJsonLd(options.jsonLd);
  }
}

export function applyDefaultSchoolMeta(schoolSettings: SchoolSettings) {
  const siteTitle = `${schoolSettings.namaSekolah} — Portal Informasi Sekolah Terpadu`;
  const description =
    [schoolSettings.headline, schoolSettings.tagline].filter(Boolean).join(' — ') ||
    'Berita sekolah, informasi lowongan kerja BKK, perusahaan mitra, dan Tracer Study alumni dalam satu sistem terintegrasi.';
  const url =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : schoolSettings.website || '';

  updateDocumentMeta({
    title: siteTitle,
    description,
    image: schoolSettings.logoUrl || schoolSettings.bannerUrl || GENERATED_MEDIA_PATHS.heroCampus,
    url,
    type: 'website',
    siteName: schoolSettings.namaSekolah,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'EducationalOrganization',
      name: schoolSettings.namaSekolah,
      description,
      url: schoolSettings.website || url,
    },
  });
}
