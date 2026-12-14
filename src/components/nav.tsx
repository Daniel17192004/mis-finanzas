import type { ComponentType, ReactNode, SVGProps } from 'react'
import { ChevronLeft, ChevronRight } from './icons'
import { useNav } from './navContext'

type IconC = ComponentType<SVGProps<SVGSVGElement>>

/** Subpantalla: encabezado con botón Atrás y título grande. */
export function SubPage({ title, subtitle, children, action }: { title: string; subtitle?: ReactNode; children: ReactNode; action?: ReactNode }) {
  const nav = useNav()
  return (
    <div className="animate-push">
      <div className="sticky top-0 z-20 -mx-4 mb-1 flex items-center justify-between gap-2 bg-bg/85 px-2 pt-safe pb-1 backdrop-blur-xl lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:pt-0 lg:backdrop-blur-none">
        <button
          type="button"
          onClick={nav.back}
          className="flex min-h-10 items-center gap-0.5 rounded-full py-1.5 pr-3 pl-1.5 text-[15px] font-semibold text-accent transition active:bg-subtle"
        >
          <ChevronLeft width={22} height={22} strokeWidth={2.2} />
          Atrás
        </button>
        {action}
      </div>
      <header className="mb-3 px-0.5">
        <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.03em] text-ink lg:text-[30px]">{title}</h1>
        {subtitle && <p className="mt-1 text-[13.5px] leading-snug text-muted">{subtitle}</p>}
      </header>
      <div className="page page-single">{children}</div>
    </div>
  )
}

/** Grupo de filas de menú (con título pequeño opcional). */
export function MenuGroup({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      {title && <p className="eyebrow mb-1.5 px-1">{title}</p>}
      <ul className="card divide-y divide-line/70 overflow-hidden rounded-[20px] bg-surface">{children}</ul>
    </section>
  )
}

export type IconTone = 'olive' | 'wine' | 'gold' | 'ink' | 'sky'
const TONE: Record<IconTone, string> = {
  olive: 'bg-accent-soft text-accent-ink',
  wine: 'bg-wine-soft text-wine-ink',
  gold: 'bg-[#f3ecd9] text-[#7a6224] dark:bg-[#2c2616] dark:text-[#e2c77f]',
  ink: 'bg-subtle text-ink-2',
  sky: 'bg-[#e6eef2] text-[#2f5566] dark:bg-[#16232a] dark:text-[#9fc3d4]',
}

/** Fila de menú: ícono, título, detalle, valor a la derecha y flecha. */
export function MenuRow({
  icon: Icon,
  tone = 'olive',
  title,
  detail,
  value,
  valueTone,
  onClick,
  href,
  chevron = true,
  danger = false,
}: {
  icon: IconC
  tone?: IconTone
  title: string
  detail?: ReactNode
  value?: ReactNode
  valueTone?: 'good' | 'bad' | 'warn'
  onClick?: () => void
  href?: string
  chevron?: boolean
  danger?: boolean
}) {
  const inner = (
    <>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] ${danger ? 'bg-danger-soft text-danger' : TONE[tone]}`}>
        <Icon width={19} height={19} strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] leading-tight font-semibold tracking-[-0.01em] ${danger ? 'text-danger' : 'text-ink'}`}>{title}</span>
        {detail && <span className="mt-0.5 block truncate text-[12.5px] text-muted">{detail}</span>}
      </span>
      {value !== undefined && (
        <span
          className={`num shrink-0 text-right text-[14px] font-bold ${valueTone === 'good' ? 'text-accent' : valueTone === 'bad' ? 'text-danger' : valueTone === 'warn' ? 'text-warn-ink' : 'text-ink'}`}
        >
          {value}
        </span>
      )}
      {chevron && <ChevronRight width={17} height={17} strokeWidth={2.2} className="shrink-0 text-faint" />}
    </>
  )
  const cls = 'flex w-full items-center gap-3 px-3.5 py-3 text-left transition active:bg-subtle hover:bg-subtle/60'
  return (
    <li>
      {href ? (
        <a href={href} target="_blank" rel="noopener" className={cls}>
          {inner}
        </a>
      ) : (
        <button type="button" onClick={onClick} className={cls}>
          {inner}
        </button>
      )}
    </li>
  )
}

/** Acceso rápido redondo con etiqueta (fila de íconos de la pantalla de inicio). */
export function QuickAction({ icon: Icon, label, onClick, tone = 'olive' }: { icon: IconC; label: string; onClick: () => void; tone?: IconTone }) {
  return (
    <button type="button" onClick={onClick} className="group flex flex-col items-center gap-1.5 text-center">
      <span className={`card flex h-[52px] w-[52px] items-center justify-center rounded-[18px] transition group-active:scale-95 ${TONE[tone]}`}>
        <Icon width={22} height={22} strokeWidth={1.9} />
      </span>
      <span className="text-[11.5px] leading-tight font-semibold text-ink-2">{label}</span>
    </button>
  )
}
