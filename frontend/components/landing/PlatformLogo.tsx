"use client";

/**
 * Platform logo mark: graduation cap over an open book, drawn as SVG.
 * Replaces the old single-letter tile. If the owner uploaded a logo,
 * that image is shown instead.
 */
export function PlatformLogo({
  logoUrl,
  primaryColor = "#0E7C86",
  size = 40,
  className = "",
}: {
  logoUrl?: string;
  primaryColor?: string;
  size?: number;
  className?: string;
}) {
  if (logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt=""
        width={size}
        height={size}
        className={`shrink-0 rounded-xl object-contain ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-xl text-white shadow-sm ${className}`}
      style={{ width: size, height: size, background: primaryColor }}
    >
      <svg
        width={size * 0.68}
        height={size * 0.68}
        viewBox="0 0 48 48"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* graduation cap */}
        <path d="M24 8 44 17 24 26 4 17Z" fill="currentColor" stroke="none" />
        <path d="M13 21.5V30c0 3 4.9 5.5 11 5.5S35 33 35 30v-8.5" />
        <path d="M44 17v10" />
        <circle cx="44" cy="30" r="2.2" fill="currentColor" stroke="none" />
        {/* open book base */}
        <path d="M8 42c5-2.4 10.5-2.4 16 .6 5.5-3 11-3 16-.6" />
      </svg>
    </span>
  );
}
