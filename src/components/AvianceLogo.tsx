import React, { useEffect, useState } from 'react';

export const OFFICIAL_AVIANCE_LOGO_URL = '/assets/aistudio/AVIANCEGHANA_4662d3c8.jpg';
export const OFFICIAL_AVIANCE_MARK_URL = '/aviance-wing-mark.png';

interface AvianceLogoProps {
  logoUrl?: string | null;
  companyName?: string;
  subtitle?: string;
  variant?: 'header' | 'light' | 'compact';
  collapsed?: boolean;
  className?: string;
}

export const AvianceLogo: React.FC<AvianceLogoProps> = ({
  logoUrl,
  companyName = 'Aviance Ghana',
  subtitle,
  variant = 'header',
  collapsed = false,
  className = '',
}) => {
  const effectiveLogoUrl = logoUrl || OFFICIAL_AVIANCE_LOGO_URL;
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [effectiveLogoUrl]);

  if (collapsed) {
    return (
      <span className={`inline-flex items-center justify-center shrink-0 ${className}`} title={companyName}>
        <span className="h-9 w-9 rounded-lg bg-white p-1.5 flex items-center justify-center shadow-xs border border-slate-200/60">
          <img
            src={OFFICIAL_AVIANCE_MARK_URL}
            alt={companyName}
            referrerPolicy="no-referrer"
            className="h-full w-full object-contain"
          />
        </span>
      </span>
    );
  }

  const isDarkSurface = variant === 'light';
  const subColor = isDarkSurface ? 'text-[#88D0E8]' : 'text-slate-500';
  const textColor = isDarkSurface ? 'text-white' : 'text-[var(--aviance-navy)]';

  if (imgError) {
    return (
      <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
        <span className="h-9 w-9 rounded-lg bg-white p-1.5 flex items-center justify-center shrink-0 border border-slate-200/70">
          <img src={OFFICIAL_AVIANCE_MARK_URL} alt="" className="h-full w-full object-contain" />
        </span>
        <span className="flex flex-col leading-none">
          <span className={`font-display font-bold tracking-tight text-base sm:text-lg ${textColor}`}>
            {companyName}
          </span>
          {subtitle && (
            <span className={`text-[10px] font-semibold tracking-wider uppercase mt-0.5 ${subColor}`}>
              {subtitle}
            </span>
          )}
        </span>
      </span>
    );
  }

  if (isDarkSurface) {
    return (
      <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
        <span className="inline-flex items-center rounded-lg bg-white px-2.5 py-1 shadow-xs">
          <img
            src={effectiveLogoUrl}
            alt={companyName}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-7 sm:h-8 w-auto max-w-[140px] object-contain shrink-0"
          />
        </span>
        {subtitle && (
          <span className={`hidden sm:inline-block text-[10px] font-semibold tracking-wider uppercase leading-tight ${subColor}`}>
            {subtitle}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <img
        src={effectiveLogoUrl}
        alt={companyName}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="h-8 sm:h-9 w-auto max-w-[155px] object-contain shrink-0"
      />
      {subtitle && (
        <span className="hidden sm:inline-flex items-center gap-2.5">
          <span className="h-5 w-px bg-slate-200" aria-hidden="true" />
          <span className={`text-[10px] font-semibold tracking-wider uppercase leading-tight ${subColor}`}>
            {subtitle}
          </span>
        </span>
      )}
    </span>
  );
};
