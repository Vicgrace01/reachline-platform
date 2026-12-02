import Image from "next/image";

export function BrandMark({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  return (
    <div className={`brand-lockup ${compact ? "brand-lockup--compact" : ""} ${light ? "brand-lockup--light" : ""}`}>
      <Image src="/brand/reachline-mark.png" alt="" width={94} height={50} className="brand-symbol" priority />
      <span className="brand-wordmark">reachline<span className="brand-period">.</span></span>
    </div>
  );
}

export function BrandGlyph({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className="brand-glyph">
      <path d="M7 29H17L25 19H39" stroke="#F15A36" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M25 19L31 12H41" stroke="#F2B832" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="7" cy="29" r="4" fill="#F15A36" />
      <circle cx="25" cy="19" r="4" fill="#277A4A" />
      <circle cx="41" cy="12" r="4" fill="#A9232C" />
    </svg>
  );
}
