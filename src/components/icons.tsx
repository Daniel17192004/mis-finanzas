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
