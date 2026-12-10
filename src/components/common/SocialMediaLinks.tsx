import React from 'react';
import { SocialMediaSettings, SocialPlatformKey } from '../../types/portal';
import {
  buildWhatsappHref,
  normalizeSocialMediaSettings,
  SOCIAL_PLATFORM_META,
  validateSocialUrl,
  validateWhatsappNumber,
} from '../../utils/security';

export function SocialPlatformIcon({
  platform,
  className = 'w-4 h-4',
}: {
  platform: SocialPlatformKey | 'whatsapp';
  className?: string;
}) {
  switch (platform) {
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
        </svg>
      );
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.531.078-1.203.109-1.938-.125-.453-.141-1.031-.344-1.766-.656-3.094-1.328-5.109-4.453-5.266-4.656-.156-.203-1.266-1.688-1.266-3.219s.797-2.281 1.078-2.594c.281-.313.625-.391.828-.391.203 0 .422.016.609.016.188 0 .453-.078.703.531.266.641.891 2.188.969 2.344.078.156.125.344.031.547-.109.203-.156.344-.313.516-.156.188-.328.406-.469.547-.156.156-.313.328-.141.641.188.313.813 1.344 1.75 2.172 1.203 1.078 2.219 1.406 2.531 1.563.313.156.5.125.688-.078.188-.219.797-.922 1.016-1.234.203-.313.422-.266.703-.156.281.094 1.797.844 2.109 1 .313.156.516.234.594.359.078.141.078.797-.172 1.5z" />
        </svg>
      );
  }
}

export interface ActiveSocialItem {
  key: SocialPlatformKey;
  label: string;
  url: string;
}

export function getActiveSocialLinks(socialMedia?: Partial<SocialMediaSettings> | null): ActiveSocialItem[] {
  const normalized = normalizeSocialMediaSettings(socialMedia);
  return SOCIAL_PLATFORM_META.flatMap((meta) => {
    const entry = normalized[meta.key];
    if (!entry || !entry.enabled) return [];
    const check = validateSocialUrl(entry.url, meta.label);
    if (!check.valid || !check.normalized) return [];
    return [{ key: meta.key, label: meta.label, url: check.normalized }];
  });
}

export function getActiveWhatsappContact(
  socialMedia?: Partial<SocialMediaSettings> | null
): { href: string; number: string; label: string } | null {
  const normalized = normalizeSocialMediaSettings(socialMedia);
  const wa = normalized.whatsapp;
  if (!wa.enabled || !wa.number) return null;
  const check = validateWhatsappNumber(wa.number);
  if (!check.valid || !check.normalized) return null;
  const href = buildWhatsappHref(check.normalized, wa.defaultMessage);
  if (!href) return null;
  return {
    href,
    number: check.normalized,
    label: wa.label || 'WhatsApp Admin / Humas',
  };
}

export function SocialMediaIconBar({
  socialMedia,
  variant = 'footer',
  includeWhatsapp = false,
}: {
  socialMedia?: Partial<SocialMediaSettings> | null;
  variant?: 'topbar' | 'footer' | 'card';
  includeWhatsapp?: boolean;
}) {
  const activeLinks = getActiveSocialLinks(socialMedia);
  const activeWa = includeWhatsapp ? getActiveWhatsappContact(socialMedia) : null;

  if (activeLinks.length === 0 && !activeWa) {
    return null;
  }

  const itemClass =
    variant === 'topbar'
      ? 'inline-flex items-center justify-center w-6 h-6 rounded text-slate-300 hover:text-white hover:bg-white/10 transition-colors'
      : variant === 'footer'
      ? 'inline-flex items-center justify-center w-9 h-9 rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:text-white hover:bg-white/15 transition-colors'
      : 'inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#2563EB] hover:text-[#2563EB] transition-colors';

  const iconSize = variant === 'topbar' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <div className="flex flex-wrap items-center gap-2">
      {activeLinks.map((item) => (
        <a
          key={item.key}
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Kunjungi ${item.label} resmi`}
          title={item.label}
          className={itemClass}
        >
          <SocialPlatformIcon platform={item.key} className={iconSize} />
        </a>
      ))}
      {activeWa && (
        <a
          href={activeWa.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Hubungi ${activeWa.label} via WhatsApp`}
          title={activeWa.label}
          className={
            variant === 'topbar'
              ? 'inline-flex items-center gap-1 px-2 h-6 rounded text-[11px] font-medium text-emerald-300 hover:text-white hover:bg-emerald-700/40 transition-colors whitespace-nowrap'
              : variant === 'footer'
              ? 'inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-emerald-400/30 bg-emerald-600/20 text-emerald-200 hover:text-white hover:bg-emerald-600/35 text-xs font-medium transition-colors whitespace-nowrap'
              : 'inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-xs font-semibold transition-colors whitespace-nowrap'
          }
        >
          <SocialPlatformIcon platform="whatsapp" className={iconSize} />
          {variant !== 'topbar' && <span>WhatsApp</span>}
        </a>
      )}
    </div>
  );
}

export function FloatingWhatsAppButton({
  socialMedia,
}: {
  socialMedia?: Partial<SocialMediaSettings> | null;
}) {
  const activeWa = getActiveWhatsappContact(socialMedia);
  if (!activeWa) return null;

  return (
    <a
      href={activeWa.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Hubungi ${activeWa.label} melalui WhatsApp`}
      className="fixed bottom-5 right-5 z-40 no-print inline-flex items-center gap-2.5 h-11 px-4 rounded-xl bg-[#15803D] hover:bg-emerald-800 text-white shadow-xl border border-emerald-600/40 transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
    >
      <SocialPlatformIcon platform="whatsapp" className="w-5 h-5 shrink-0" />
      <span className="hidden sm:inline text-xs font-semibold whitespace-nowrap">
        {activeWa.label}
      </span>
    </a>
  );
}
