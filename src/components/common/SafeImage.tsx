import React, { useState } from 'react';
import { Film, Image as ImageIcon, PlayCircle } from 'lucide-react';
import {
  extractYouTubeVideoId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  isVideoMediaUrl,
  sanitizeUrl,
} from '../../utils/security';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function SafeImage({ src, alt, className = '', fallbackTitle }: SafeImageProps) {
  const [hasError, setHasError] = useState(false);
  const safeSrc = sanitizeUrl(src);

  if (!safeSrc || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0F294A] via-[#1E3A8A] to-[#1E40AF] text-white/90 p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageIcon className="w-8 h-8 opacity-75 mb-2" />
        <span className="text-xs font-medium line-clamp-2 max-w-[220px]">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}

interface SafeMediaProps extends SafeImageProps {
  controls?: boolean;
  muted?: boolean;
  autoPlay?: boolean;
}

export function SafeMedia({
  src,
  alt,
  className = '',
  fallbackTitle,
  controls = false,
  muted = true,
  autoPlay = false,
}: SafeMediaProps) {
  const safeSrc = sanitizeUrl(src);
  const ytId = extractYouTubeVideoId(safeSrc);
  const isVideo = isVideoMediaUrl(safeSrc);

  if (ytId && safeSrc) {
    if (controls) {
      const embedUrl = getYouTubeEmbedUrl(safeSrc, { autoPlay, muted, controls: true });
      return (
        <div className="relative w-full h-full bg-slate-950">
          <iframe
            src={embedUrl}
            title={alt}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="w-full h-full border-0"
          />
        </div>
      );
    }

    return (
      <div className="relative w-full h-full bg-slate-950">
        <img
          src={getYouTubeThumbnailUrl(safeSrc)}
          alt={alt}
          referrerPolicy="no-referrer"
          className={className}
        />
        <span className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-600/90 text-white text-[10px] font-semibold">
          <Film className="w-3 h-3" /> Video YouTube
        </span>
        <div className="pointer-events-none absolute inset-0 bg-slate-950/20 flex items-center justify-center">
          <PlayCircle className="w-11 h-11 text-white/95 drop-shadow" />
        </div>
      </div>
    );
  }

  const drivePreviewMatch = safeSrc.match(/^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)\/preview/i);
  if (drivePreviewMatch && isVideo) {
    const driveId = drivePreviewMatch[1];
    if (controls) {
      return (
        <div className="relative w-full h-full bg-slate-950">
          <iframe
            src={`https://drive.google.com/file/d/${driveId}/preview`}
            title={alt}
            allow="autoplay"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
      );
    }
    return (
      <div className="relative w-full h-full bg-slate-950">
        <img
          src={`https://drive.google.com/thumbnail?id=${driveId}&sz=w1200`}
          alt={alt}
          referrerPolicy="no-referrer"
          className={className}
        />
        <span className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-950/75 text-white text-[10px] font-semibold">
          <Film className="w-3 h-3" /> Video
        </span>
        <div className="pointer-events-none absolute inset-0 bg-slate-950/20 flex items-center justify-center">
          <PlayCircle className="w-11 h-11 text-white/95 drop-shadow" />
        </div>
      </div>
    );
  }

  if (isVideo && safeSrc) {
    return (
      <div className="relative w-full h-full bg-slate-950">
        <video
          src={safeSrc}
          controls={controls}
          autoPlay={autoPlay}
          muted={muted}
          playsInline
          preload="metadata"
          className={className}
        />
        {!controls && (
          <>
            <span className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-950/75 text-white text-[10px] font-semibold">
              <Film className="w-3 h-3" /> Video
            </span>
            <div className="pointer-events-none absolute inset-0 bg-slate-950/20 flex items-center justify-center">
              <PlayCircle className="w-11 h-11 text-white/95 drop-shadow" />
            </div>
          </>
        )}
      </div>
    );
  }

  return <SafeImage src={src} alt={alt} className={className} fallbackTitle={fallbackTitle} />;
}
