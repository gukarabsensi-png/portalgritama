import React from 'react';
import { sanitizeUrl } from '../../utils/security';

interface SchoolLogoMarkProps {
  logoUrl?: string;
  schoolName: string;
  accentColor?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function SchoolLogoMark({
  logoUrl,
  schoolName,
  accentColor = '#0F294A',
  size = 'md',
}: SchoolLogoMarkProps) {
  const safeLogo = sanitizeUrl(logoUrl);
  const dim = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-14 h-14' : 'w-9 h-9';

  if (safeLogo) {
    return (
      <img
        src={safeLogo}
        alt={`Logo ${schoolName}`}
        referrerPolicy="no-referrer"
        className={`${dim} rounded-lg object-contain bg-white border border-slate-200 p-0.5 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${dim} rounded-lg flex items-center justify-center text-white shrink-0 shadow-xs`}
      style={{ backgroundColor: accentColor }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 3L2 8l10 5 10-5-10-5z" />
        <path d="M6 10.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-5.5" />
      </svg>
    </div>
  );
}
