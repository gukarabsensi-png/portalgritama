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
  if (clean && !clean.startsWith('data:') && !isVideoMediaUrl(clean)) {
    return toAbsolute(clean);
  }
  const cleanFallback = sanitizeUrl(fallbackPath);
  if (cleanFallback && !cleanFallback.startsWith('data:')) {
    return toAbsolute(cleanFallback);
  }
  return origin ? `${origin}${GENERATED_MEDIA_PATHS.heroCampus}` : GENERATED_MEDIA_PATHS.heroCampus;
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
  const resolvedImage = resolveAbsoluteMediaUrl(options.image);
  const ogType = options.type || 'website';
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
    schoolSettings.tagline ||
    'Berita sekolah, informasi lowongan kerja BKK, perusahaan mitra, dan Tracer Study alumni dalam satu sistem terintegrasi.';
  const url =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : schoolSettings.website || '';

  updateDocumentMeta({
    title: siteTitle,
    description,
    image: schoolSettings.bannerUrl || schoolSettings.logoUrl || GENERATED_MEDIA_PATHS.heroCampus,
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
