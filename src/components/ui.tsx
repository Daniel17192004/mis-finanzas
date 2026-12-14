import type { ReactNode, ButtonHTMLAttributes, InputHTMLAttributes } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`card rounded-[20px] bg-surface p-4 ${className}`}>
      {children}
    </section>
  )
}

export function SectionTitle({ children, action, subtitle }: { children: ReactNode; action?: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-[15px] font-bold tracking-[-0.01em] text-ink">{children}</h2>
        {subtitle && <p className="mt-0.5 text-[13px] leading-snug text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

/** Encabezado grande de cada pestaña. */
export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 pt-1 pb-0.5 lg:pt-0">
      <div className="min-w-0">
        {subtitle && <p className="eyebrow truncate">{subtitle}</p>}
        <h1 className="mt-0.5 text-[24px] leading-tight font-extrabold tracking-[-0.025em] text-ink lg:text-[28px]">{title}</h1>
      </div>
      {action}
    </header>
  )
}

type BtnVariant = 'primary' | 'accent' | 'secondary' | 'danger' | 'ghost'
const BTN: Record<BtnVariant, string> = {
  primary: 'bg-primary text-on-primary active:opacity-85',
  accent: 'bg-accent text-white active:bg-accent-strong dark:text-bg',
  secondary: 'bg-surface text-ink ring-1 ring-line shadow-[0_1px_1px_rgba(20,20,18,0.04)] hover:bg-subtle active:bg-subtle',
  danger: 'bg-danger-soft text-danger-ink active:opacity-80',
  ghost: 'text-ink-2 active:bg-subtle',
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-[14px] font-bold tracking-[-0.01em] transition active:scale-[0.98] disabled:opacity-40 ${BTN[variant]} ${className}`}
    />
  )
}

/** Enlace de texto en verde olivo (acciones secundarias). */
export function LinkButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className={`shrink-0 text-sm font-bold whitespace-nowrap text-accent active:opacity-70 ${className}`} />
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12.5px] font-semibold text-ink-2">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-danger">
          <AlertDot />
          {error}
        </span>
      ) : hint ? (
        <span className="mt-1.5 block text-xs text-muted">{hint}</span>
      ) : null}
    </label>
  )
}

function AlertDot() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.5v.01" />
    </svg>
  )
}

export function TextInput({ invalid, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return (
    <input
      {...props}
      aria-invalid={invalid || undefined}
      className={`block w-full rounded-xl border bg-surface px-3.5 py-2.5 text-base text-ink transition outline-none placeholder:text-faint focus:border-accent focus:ring-4 focus:ring-accent/15 ${
        invalid ? 'border-danger ring-4 ring-danger/10' : 'border-line'
      } ${className}`}
    />
  )
}

/** Campo de dinero: teclado decimal en iPhone, acepta coma o punto. */
export function MoneyInput(props: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 font-semibold text-faint">$</span>
      <TextInput inputMode="decimal" autoComplete="off" placeholder="0,00" {...props} className={`num pl-8 ${props.className ?? ''}`} />
    </div>
  )
}

export function ProgressBar({
  ratio,
  colorClass,
  over,
  track = 'bg-subtle',
  size = 'md',
}: {
  ratio: number
  colorClass: string
  over?: boolean
  track?: string
  size?: 'sm' | 'md'
}) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 1)) * 100
  return (
    <div
      className={`w-full overflow-hidden rounded-full ${track} ${size === 'sm' ? 'h-1.5' : 'h-2.5'}`}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={`h-full rounded-full transition-[width] duration-500 ease-out ${over ? 'bar-over' : colorClass}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T
  options: { value: T; label: string; activeClass?: string }[]
  onChange: (v: T) => void
  ariaLabel: string
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="grid gap-1 rounded-xl bg-subtle p-1 ring-1 ring-line" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`min-h-9 rounded-lg px-2 py-1.5 text-[13px] font-bold transition active:scale-[0.98] ${
              active ? (o.activeClass ?? 'bg-surface text-ink shadow-[0_1px_3px_rgba(20,20,18,0.12)]') : 'text-muted'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function EmptyState({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="rounded-[20px] border border-dashed border-line bg-surface/60 px-6 py-7 text-center">
      {icon && <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">{icon}</div>}
      <p className="font-bold text-ink">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-xs text-sm text-muted">{children}</div>}
    </div>
  )
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  const color = tone === 'bad' ? 'text-danger' : tone === 'good' ? 'text-accent' : 'text-ink'
  return (
    <div>
      <p className="eyebrow">{label}</p>
      <p className={`num mt-1 text-lg font-extrabold ${color}`}>{value}</p>
    </div>
  )
}

/** Fila de un listado: barra de color, título, subtítulo y monto. */
export function ListRow({
  barClass,
  title,
  subtitle,
  amount,
  amountClass = 'text-ink',
  onClick,
}: {
  barClass: string
  title: ReactNode
  subtitle?: ReactNode
  amount: ReactNode
  amountClass?: string
  onClick?: () => void
}) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-2 text-left transition hover:bg-subtle/60 active:bg-subtle">
      <span className={`h-7 w-[3px] shrink-0 rounded-full ${barClass}`} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-semibold text-ink">{title}</span>
        {subtitle && <span className="block truncate text-xs text-muted">{subtitle}</span>}
      </span>
      <span className={`num text-[14.5px] font-bold ${amountClass}`}>{amount}</span>
    </button>
  )
}
