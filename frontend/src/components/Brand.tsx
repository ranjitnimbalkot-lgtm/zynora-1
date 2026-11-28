export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Zynora">
      <defs>
        <linearGradient id="zynora-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="21" fill="none" stroke="url(#zynora-grad)" strokeWidth="2.5" strokeDasharray="96 36" transform="rotate(-35 24 24)" />
      <path d="M14 14h22L17 34h19" fill="none" stroke="url(#zynora-grad)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="36" cy="14" r="3" fill="#22d3ee" />
    </svg>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <BrandMark size={compact ? 28 : 34} />
      {!compact && <span className="brand__word">zynora</span>}
    </span>
  );
}
