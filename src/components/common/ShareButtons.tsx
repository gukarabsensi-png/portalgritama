import React, { useState } from 'react';
import { Check, Copy, Image as ImageIcon, Loader2, Share2 } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { SafeImage } from './SafeImage';
import { SocialPlatformIcon } from './SocialMediaLinks';

interface ShareButtonsProps {
  url: string;
  shareText: string;
  heading?: string;
  compact?: boolean;
  title?: string;
  description?: string;
  imageUrl?: string;
  shareFileUrl?: string;
  showPreview?: boolean;
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/i);
  if (!match) return null;
  const mime = match[1];
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function getExtensionFromMime(mime: string): string {
  const lower = mime.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('gif')) return 'gif';
  if (lower.includes('webp')) return 'webp';
  return 'jpg';
}

export function ShareButtons({
  url,
  shareText,
  heading = 'Bagikan Konten Ini',
  compact = false,
  title,
  description,
  imageUrl,
  shareFileUrl,
  showPreview = false,
}: ShareButtonsProps) {
  const { showToast } = usePortal();
  const [copied, setCopied] = useState(false);
  const [sharingNative, setSharingNative] = useState(false);

  const encodedUrl = encodeURIComponent(url);
  const encodedText = encodeURIComponent(shareText);
  const supportsNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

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

  const handleNativeShareWithImage = async () => {
    if (!supportsNativeShare || sharingNative) return;
    setSharingNative(true);
    try {
      let shareFiles: File[] | undefined;
      const fetchCandidates = Array.from(new Set([shareFileUrl, imageUrl].filter(Boolean))) as string[];
      for (const candidateUrl of fetchCandidates) {
        if (shareFiles) break;
        try {
          let blob: Blob | null = null;
          if (candidateUrl.startsWith('data:image/')) {
            blob = dataUrlToBlob(candidateUrl);
          } else {
            const resp = await fetch(candidateUrl);
            if (resp.ok) {
              const fetchedBlob = await resp.blob();
              if (fetchedBlob.type.startsWith('image/') && fetchedBlob.type !== 'image/svg+xml') {
                blob = fetchedBlob;
              }
            }
          }
          if (blob && blob.size > 0) {
            const ext = getExtensionFromMime(blob.type);
            const file = new File([blob], `berita-sekolah.${ext}`, { type: blob.type || 'image/jpeg' });
            if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
              shareFiles = [file];
            }
          }
        } catch {
          // Lanjut ke kandidat URL gambar berikutnya
        }
      }

      if (shareFiles && shareFiles.length > 0) {
        await navigator.share({
          files: shareFiles,
          title: title || heading,
          text: shareText,
        });
      } else {
        await navigator.share({
          title: title || heading,
          text: title ? `${title}${description ? ` — ${description}` : ''}` : shareText,
          url,
        });
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        showToast('Tidak dapat membuka dialog berbagi perangkat.', 'error');
      }
    } finally {
      setSharingNative(false);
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
        {supportsNativeShare && (
          <button
            type="button"
            onClick={handleNativeShareWithImage}
            disabled={sharingNative}
            aria-label="Bagikan dengan Gambar"
            title="Bagikan Berita & Gambar"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors disabled:opacity-60"
          >
            {sharingNative ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
          </button>
        )}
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
    <div className="bg-slate-50/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3.5 no-print">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
          <Share2 className="w-4 h-4 text-[#2563EB]" />
          {heading}
        </p>
      </div>

      {showPreview && (imageUrl || title) && (
        <div className="flex items-center gap-3 p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          {imageUrl && (
            <div className="w-20 h-14 sm:w-24 sm:h-16 rounded-md overflow-hidden shrink-0 border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
              <SafeImage
                src={imageUrl}
                alt={title || heading}
                fallbackTitle={title || heading}
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-0.5">
            {title && (
              <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                {title}
              </p>
            )}
            {description && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                {description}
              </p>
            )}
            <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
              {url}
            </p>
          </div>
        </div>
      )}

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
        {supportsNativeShare && (
          <button
            type="button"
            onClick={handleNativeShareWithImage}
            disabled={sharingNative}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {sharingNative ? (
              <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>Bagikan Gambar &amp; Teks</span>
          </button>
        )}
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
