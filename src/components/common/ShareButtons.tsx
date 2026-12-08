import React, { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { SocialPlatformIcon } from './SocialMediaLinks';

interface ShareButtonsProps {
  url: string;
  shareText: string;
  heading?: string;
  compact?: boolean;
}

export function ShareButtons({
  url,
  shareText,
  heading = 'Bagikan Konten Ini',
  compact = false,
}: ShareButtonsProps) {
  const { showToast } = usePortal();
  const [copied, setCopied] = useState(false);

  const encodedUrl = encodeURIComponent(url);
  const encodedText = encodeURIComponent(shareText);

  const channels = [
    {
      key: 'whatsapp' as const,
      label: 'WhatsApp',
      href: `https://wa.me/?text=${encodedText}`,
      className:
        'border-emerald-200 dark:border-emerald-900 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60',
    },
    {
      key: 'facebook' as const,
      label: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`,
      className:
        'border-blue-200 dark:border-blue-900 bg-blue-50/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60',
    },
  ];

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const area = document.createElement('textarea');
        area.value = url;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      setCopied(true);
      showToast('Tautan berhasil disalin!', 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      showToast('Gagal menyalin tautan ke clipboard.', 'error');
    }
  };

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2 no-print">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
          <Share2 className="w-3.5 h-3.5" /> Bagikan:
        </span>
        {channels.map((ch) => (
          <a
            key={ch.key}
            href={ch.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Bagikan ke ${ch.label}`}
            title={`Bagikan ke ${ch.label}`}
            className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors ${ch.className}`}
          >
            <SocialPlatformIcon platform={ch.key} className="w-3.5 h-3.5" />
          </a>
        ))}
        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
            copied
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Tersalin!' : 'Salin Tautan'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="bg-slate-50/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3 no-print">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
          <Share2 className="w-4 h-4 text-[#2563EB]" />
          {heading}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {channels.map((ch) => (
          <a
            key={ch.key}
            href={ch.href}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${ch.className}`}
          >
            <SocialPlatformIcon platform={ch.key} className="w-3.5 h-3.5 shrink-0" />
            <span>{ch.label}</span>
          </a>
        ))}
        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            copied
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          {copied ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
          <span>{copied ? 'Tersalin!' : 'Salin Tautan'}</span>
        </button>
      </div>
    </div>
  );
}
