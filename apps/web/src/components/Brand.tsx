import Link from "next/link";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <svg className={compact ? "brand-mark brand-mark--compact" : "brand-mark"} viewBox="0 0 74 52" aria-hidden="true">
      <path d="M6 34H23L34 14H49L60 27H68" fill="none" stroke="#E85B3B" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="6" cy="34" r="5.5" fill="#E85B3B" />
      <circle cx="34" cy="14" r="5.5" fill="#E8B43D" />
      <circle cx="60" cy="27" r="5.5" fill="#277447" />
      <path d="M61 8H69V46H56" fill="none" stroke="#A52B31" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M61 15H67M61 25H67M61 35H67" stroke="#277447" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function Brand({ dark = false, href = "/" }: { dark?: boolean; href?: string }) {
  return (
    <Link href={href} className={`brand-lockup ${dark ? "brand-lockup--dark" : ""}`} aria-label="Reachline home">
      <BrandMark />
      <span className="brand-word">REACH<span>LINE</span><i>.</i></span>
    </Link>
  );
}
