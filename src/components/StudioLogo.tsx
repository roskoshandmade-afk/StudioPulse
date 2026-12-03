import React, { useId } from 'react';
import { StudioBrandSettings } from '../types';
import {
  isBrandCustomized,
  PLATFORM_BRAND_NAME,
  PLATFORM_BRAND_SUBTITLE,
} from '../utils/rolesAndBrand';

export interface StudioLogoProps {
  brand?: StudioBrandSettings;
  compact?: boolean;
  showSubtitle?: boolean;
  variant?: 'default' | 'document' | 'icon' | 'platform';
  className?: string;
}

/**
 * Minimalist geometric architectural emblem for the neutral StudioPulse («Пульс Студии») platform.
 */
const PlatformGeometricMark: React.FC<{ sizeClass?: string }> = ({ sizeClass = 'h-9 w-9' }) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `sp-arch-${uid}`;
  const bgId = `sp-bg-${uid}`;

  return (
    <svg
      viewBox="0 0 44 44"
      fill="none"
      className={`${sizeClass} shrink-0`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="6" y1="6" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
        <linearGradient id={bgId} x1="2" y1="2" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#EDF8FB" />
        </linearGradient>
      </defs>
      <rect
        x="1.5"
        y="1.5"
        width="41"
        height="41"
        rx="12"
        fill={`url(#${bgId})`}
        stroke="#0EA5E9"
        strokeOpacity="0.26"
        strokeWidth="1.25"
      />
      {/* Architectural interior arch */}
      <path
        d="M13 32.5V20.5C13 14.8 17.03 10.8 22 10.8C26.97 10.8 31 14.8 31 20.5V32.5"
        stroke={`url(#${gradId})`}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Baseline threshold */}
      <path
        d="M10 32.5H34"
        stroke={`url(#${gradId})`}
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeOpacity="0.35"
      />
      {/* Inner geometric echo */}
      <path
        d="M17.4 32.5V21.8C17.4 18.7 19.45 16.4 22 16.4C24.55 16.4 26.6 18.7 26.6 21.8"
        stroke={`url(#${gradId})`}
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeOpacity="0.28"
      />
      {/* Rhythmic pulse curve */}
      <path
        d="M8.8 25.6C15 31 25.8 28.4 33 16.8"
        stroke={`url(#${gradId})`}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="33" cy="16.8" r="2.3" fill={`url(#${gradId})`} />
    </svg>
  );
};

/**
 * Unified White-Label Studio Logo component used across the entire app:
 * - Header (desktop & mobile across all tabs)
 * - Client Guest View & Install App Modal
 * - Proposal Builder live A4 preview & @media print sheet
 * - Auth screen, Brand Settings / Onboarding preview & Error Boundary
 *
 * Behaviour:
 * 1. If `brand.customLogoDataUrl` is present (and not forced to `platform` variant),
 *    renders the uploaded optimized studio logo with `object-contain shrink-0`.
 * 2. If the studio has configured its custom brand name (`brand.isConfigured`),
 *    renders a crisp typographic architectural emblem with the client studio's name & tagline.
 * 3. Otherwise renders the neutral geometric platform mark «Пульс Студии» (`StudioPulse`).
 */
export const StudioLogo: React.FC<StudioLogoProps> = ({
  brand,
  compact = false,
  showSubtitle = true,
  variant = 'default',
  className = '',
}) => {
  const isDoc = variant === 'document';
  const isIconOnly = variant === 'icon';
  const forcePlatform = variant === 'platform';

  const customLogo =
    !forcePlatform &&
    typeof brand?.customLogoDataUrl === 'string' &&
    brand.customLogoDataUrl.startsWith('data:image/')
      ? brand.customLogoDataUrl
      : undefined;

  const configured = !forcePlatform && isBrandCustomized(brand);
  const studioName = (brand?.studioName || '').trim();
  const studioTagline = typeof brand?.studioTagline === 'string' ? brand.studioTagline.trim() : '';

  // 1. Custom uploaded studio logo
  if (customLogo) {
    const labelText = studioName || PLATFORM_BRAND_NAME;
    if (isIconOnly) {
      return (
        <span
          className={`inline-flex shrink-0 select-none items-center justify-center ${className}`}
          aria-label={labelText}
        >
          <img
            src={customLogo}
            alt={labelText}
            className="h-10 max-w-[120px] w-auto shrink-0 object-contain"
          />
        </span>
      );
    }

    return (
      <span
        className={`inline-flex min-w-0 shrink-0 select-none items-center gap-2.5 text-left ${className}`}
        aria-label={studioTagline ? `${labelText} — ${studioTagline}` : labelText}
      >
        <img
          src={customLogo}
          alt={labelText}
          className={`w-auto shrink-0 object-contain ${
            isDoc
              ? 'max-h-[48px] max-w-[180px]'
              : compact
              ? 'max-h-[30px] max-w-[108px]'
              : 'max-h-[36px] max-w-[124px] sm:max-h-[40px] sm:max-w-[156px]'
          }`}
        />
        {studioName && (
          <span className="flex min-w-0 flex-col justify-center">
            <span
              className={`truncate font-bold tracking-[0.04em] text-[#0F2936] leading-tight ${
                isDoc
                  ? 'max-w-[220px] text-[14px]'
                  : compact
                  ? 'max-w-[130px] text-[11.5px]'
                  : 'max-w-[120px] text-[12px] sm:max-w-[185px] sm:text-[13px]'
              }`}
            >
              {studioName}
            </span>
            {showSubtitle && studioTagline && (
              <span
                className={`mt-0.5 truncate font-medium tracking-[0.06em] text-[#4C6D7C] leading-tight ${
                  isDoc
                    ? 'max-w-[220px] text-[10px]'
                    : 'max-w-[120px] text-[9px] sm:max-w-[185px] sm:text-[9.5px]'
                }`}
              >
                {studioTagline}
              </span>
            )}
          </span>
        )}
      </span>
    );
  }

  // 2. Neutral geometric platform logo («Пульс Студии» / StudioPulse)
  if (forcePlatform || !configured || !studioName) {
    if (isIconOnly) {
      return (
        <span
          className={`inline-flex shrink-0 select-none items-center justify-center ${className}`}
          aria-label={PLATFORM_BRAND_NAME}
        >
          <PlatformGeometricMark sizeClass="h-10 w-10" />
        </span>
      );
    }

    return (
      <span
        className={`inline-flex min-w-0 shrink-0 select-none items-center gap-2.5 text-left ${className}`}
        aria-label={`${PLATFORM_BRAND_NAME} · ${PLATFORM_BRAND_SUBTITLE}`}
      >
        <PlatformGeometricMark
          sizeClass={isDoc ? 'h-10 w-10' : compact ? 'h-8 w-8' : 'h-9 w-9'}
        />
        <span className="flex min-w-0 flex-col justify-center">
          <span
            className={`font-bold tracking-tight text-[#0F2936] leading-none whitespace-nowrap ${
              isDoc ? 'text-[15px]' : compact ? 'text-[13px]' : 'text-[14px] sm:text-[15px]'
            }`}
          >
            {PLATFORM_BRAND_NAME}
          </span>
          {showSubtitle && (
            <span
              className={`mt-1 font-medium tracking-[0.12em] text-[#4C6D7C] leading-none whitespace-nowrap ${
                isDoc ? 'text-[9.5px]' : 'text-[9px]'
              }`}
            >
              {PLATFORM_BRAND_SUBTITLE}
            </span>
          )}
        </span>
      </span>
    );
  }

  // 3. Configured White-Label typographic studio mark (text name without uploaded image yet)
  const words = studioName.split(/\s+/).filter(Boolean);
  const firstPart = words.length > 1 ? words.slice(0, -1).join(' ') : studioName;
  const accentPart = words.length > 1 ? words[words.length - 1] : '';

  if (isIconOnly) {
    const initials = words
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');
    return (
      <span
        className={`inline-flex h-10 w-10 shrink-0 select-none items-center justify-center rounded-xl border border-[#0F2936]/80 bg-white text-xs font-bold tracking-wider text-[#0F2936] shadow-2xs ${className}`}
        aria-label={studioName}
      >
        {initials || 'SP'}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 select-none items-center ${className}`}
      aria-label={studioTagline ? `${studioName} — ${studioTagline}` : studioName}
    >
      <span
        className={`relative inline-flex flex-col justify-center rounded-lg border text-left transition-colors ${
          isDoc
            ? 'border-[#0F2936] bg-white px-3.5 py-2'
            : compact
            ? 'border-[#0F2936]/75 bg-white/95 px-2.5 py-1.5'
            : 'border-[#0F2936]/75 bg-white/95 px-3 py-1.5 shadow-[0_4px_14px_-10px_rgba(15,41,54,0.2)]'
        }`}
      >
        <span
          className={`font-bold uppercase tracking-[0.12em] text-[#0F2936] leading-none whitespace-nowrap ${
            isDoc
              ? 'text-[13px]'
              : compact
              ? 'text-[11px]'
              : 'text-[11.5px] sm:text-[12.5px]'
          }`}
        >
          {firstPart}
          {accentPart && (
            <>
              {' '}
              <span className="font-semibold text-[#0D9488]">{accentPart}</span>
            </>
          )}
        </span>

        {showSubtitle && studioTagline && (
          <span
            className={`mt-1 flex items-center gap-1.5 leading-none whitespace-nowrap ${
              isDoc ? 'text-[9.5px]' : 'text-[8.5px] sm:text-[9px]'
            }`}
          >
            <span className="h-[1px] w-3 bg-[#0D9488]/65" aria-hidden="true" />
            <span className="font-medium lowercase tracking-[0.1em] text-[#4C6D7C]">
              {studioTagline}
            </span>
          </span>
        )}
      </span>
    </span>
  );
};
