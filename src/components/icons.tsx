import type { SVGProps } from 'react'

const base = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.9,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}
type P = SVGProps<SVGSVGElement>

export const HomeIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 10.2 12 4l8 6.2V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
  </svg>
)
export const ListIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="4" y="3.5" width="16" height="17" rx="3" />
    <path d="M8 8.5h8M8 12h8M8 15.5h5" />
  </svg>
)
export const CardIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="2.5" y="5" width="19" height="14" rx="3" />
    <path d="M2.5 9.5h19M6.5 15h4" />
  </svg>
)
export const PlanIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12z" />
    <path d="M15 3.8A8.5 8.5 0 0 1 20.2 9H15z" />
  </svg>
)
export const GearIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.04 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.1-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.04H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.04-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.04 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9c.26.6.85 1 1.51 1.04H21a2 2 0 1 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15z" />
  </svg>
)
export const PlusIcon = (p: P) => (
  <svg {...base} strokeWidth={2.4} {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)
export const ChevronLeft = (p: P) => (
  <svg {...base} {...p}>
    <path d="m15 18-6-6 6-6" />
  </svg>
)
export const ChevronRight = (p: P) => (
  <svg {...base} {...p}>
    <path d="m9 18 6-6-6-6" />
  </svg>
)
export const CheckCircle = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8.5 12.2 2.4 2.4 4.6-5" />
  </svg>
)
export const AlertTriangle = (p: P) => (
  <svg {...base} {...p}>
    <path d="M10.3 4.2 2.9 17.3A2 2 0 0 0 4.6 20.3h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z" />
    <path d="M12 9.5v4M12 16.8v.01" />
  </svg>
)
export const AlertOctagon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M8.1 3h7.8L21 8.1v7.8L15.9 21H8.1L3 15.9V8.1z" />
    <path d="M12 8v4.5M12 16v.01" />
  </svg>
)
export const InfoCircle = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8v.01" />
  </svg>
)
export const TargetIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="4.5" />
    <circle cx="12" cy="12" r="0.8" fill="currentColor" />
  </svg>
)
export const FlagIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
  </svg>
)
export const ShieldIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6z" />
    <path d="m9 12 2.2 2.2L15.5 10" />
  </svg>
)
export const ArrowUpRight = (p: P) => (
  <svg {...base} {...p}>
    <path d="M7 17 17 7M8 7h9v9" />
  </svg>
)
export const ArrowDownRight = (p: P) => (
  <svg {...base} {...p}>
    <path d="M7 7l10 10M17 8v9H8" />
  </svg>
)
export const WalletIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3" />
    <rect x="3.5" y="8" width="17" height="11.5" rx="2.5" />
    <path d="M16 13.75h.01" strokeWidth={2.6} />
  </svg>
)

/** Logo de la app: barras ascendentes con flecha. */
export const LogoMark = (p: P) => (
  <svg viewBox="0 0 512 512" width={48} height={48} aria-hidden {...p}>
      <defs>
        <linearGradient id="olv-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#23231f" /><stop offset="1" stopColor="#0b0b0a" /></linearGradient>
        <linearGradient id="olv-ring" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stopColor="#c24a5e" /><stop offset="0.5" stopColor="#9b2c3d" /><stop offset="1" stopColor="#5a1420" /></linearGradient>
        <linearGradient id="olv-lf" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#6c7e2c" /><stop offset="1" stopColor="#b7c77c" /></linearGradient>
        <linearGradient id="olv-lf2" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#4f5e1d" /><stop offset="1" stopColor="#8ea24a" /></linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill="url(#olv-bg)" />
      <g transform="translate(25.6 25.6) scale(0.9)">
        <ellipse cx="246" cy="292" rx="122" ry="138" transform="rotate(-14 246 292)" fill="none" stroke="url(#olv-ring)" strokeWidth="66" />
        <path d="M168 232 C 178 200 200 178 226 166" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="16" strokeLinecap="round" />
        <path d="M290 160 C 306 128 330 104 362 86" fill="none" stroke="#f4f1e8" strokeWidth="16" strokeLinecap="round" />
        <path d="M330 104 C 360 54 424 40 460 56 C 444 98 388 130 330 104 Z" fill="url(#olv-lf)" />
        <path d="M332 104 C 372 86 414 70 452 60" fill="none" stroke="#1a1a17" strokeOpacity=".35" strokeWidth="5" strokeLinecap="round" />
        <path d="M312 128 C 312 84 280 50 246 40 C 236 76 262 116 312 128 Z" fill="url(#olv-lf2)" />
      </g>
  </svg>
)

export const MailIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="m4 7.5 8 5.5 8-5.5" />
  </svg>
)
export const ChartIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 20h16" />
    <rect x="5.5" y="11" width="3" height="6" rx="1" />
    <rect x="10.5" y="6.5" width="3" height="10.5" rx="1" />
    <rect x="15.5" y="9" width="3" height="8" rx="1" />
  </svg>
)
export const SparkIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 3.5c.5 3.6 1.9 5 5.5 5.5-3.6.5-5 1.9-5.5 5.5-.5-3.6-1.9-5-5.5-5.5 3.6-.5 5-1.9 5.5-5.5z" />
    <path d="M18 14.5c.25 1.7.8 2.25 2.5 2.5-1.7.25-2.25.8-2.5 2.5-.25-1.7-.8-2.25-2.5-2.5 1.7-.25 2.25-.8 2.5-2.5z" />
  </svg>
)
export const TrendIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="m3.5 16.5 5.5-5.5 4 4 7.5-7.5" />
    <path d="M15 7.5h5.5V13" />
  </svg>
)
export const PiggyIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 11.5C5 8.5 8 6 12 6c1.4 0 2.7.3 3.8.8L18.5 5v3.2c.8.8 1.3 1.7 1.5 2.8h1v3h-1.4c-.5 1-1.3 1.9-2.3 2.5V19h-2.5v-1.6a9 9 0 0 1-3.6 0V19H8.7v-2.1C6.4 15.8 5 13.8 5 11.5z" />
    <path d="M15.5 10.5h.01" strokeWidth={2.6} />
    <path d="M5 11.5c-1.2 0-2-.7-2-1.8" />
  </svg>
)
export const IncomeIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3" y="6" width="18" height="12" rx="2.5" />
    <circle cx="12" cy="12" r="2.6" />
    <path d="M6.5 9.5v.01M17.5 14.5v.01" strokeWidth={2.4} />
  </svg>
)
export const SlidersIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="10" cy="17" r="2" />
  </svg>
)
export const UserIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="8.5" r="3.8" />
    <path d="M4.5 20c.9-3.6 3.9-5.6 7.5-5.6s6.6 2 7.5 5.6" />
  </svg>
)
export const MoonIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </svg>
)
export const DownloadIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" />
    <path d="M4.5 16.5V18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-1.5" />
  </svg>
)
export const RefreshIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M19.5 12A7.5 7.5 0 0 1 6.2 16.8M4.5 12A7.5 7.5 0 0 1 17.8 7.2" />
    <path d="M18 3.5v4h-4M6 20.5v-4h4" />
  </svg>
)
export const DocIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1-1.5z" />
    <path d="M13.5 3.5V8H18M9 12.5h6M9 16h4" />
  </svg>
)
export const ChatIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4.5 18.5V7a2.5 2.5 0 0 1 2.5-2.5h10A2.5 2.5 0 0 1 19.5 7v6.5A2.5 2.5 0 0 1 17 16H8z" />
    <path d="M8.5 9.5h7M8.5 12.5h4.5" />
  </svg>
)
export const CalendarIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 9.5h17M8 3v4M16 3v4" />
  </svg>
)
