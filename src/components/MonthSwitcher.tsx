import { compareMonths, currentMonthKey, monthLabel, nextMonth, prevMonth, type MonthKey } from '../lib/months'
import { ChevronLeft, ChevronRight } from './icons'

export function MonthSwitcher({ month, onChange }: { month: MonthKey; onChange: (m: MonthKey) => void }) {
  const current = currentMonthKey()
  const atCurrent = compareMonths(month, current) >= 0
  const btn = 'flex h-8 w-8 items-center justify-center rounded-full text-ink-2 transition active:bg-subtle disabled:opacity-25'
  return (
    <div className="flex items-center justify-between card rounded-full bg-surface px-1 py-1">
      <button type="button" onClick={() => onChange(prevMonth(month))} className={btn} aria-label="Mes anterior">
        <ChevronLeft width={18} height={18} />
      </button>
      <div className="text-center leading-tight">
        <p className="text-[14px] font-bold capitalize tracking-[-0.01em]">{monthLabel(month)}</p>
        {!atCurrent && (
          <button type="button" onClick={() => onChange(current)} className="text-xs font-bold text-accent">
            Volver al mes actual
          </button>
        )}
      </div>
      <button type="button" onClick={() => onChange(nextMonth(month))} disabled={atCurrent} className={btn} aria-label="Mes siguiente">
        <ChevronRight width={18} height={18} />
      </button>
    </div>
  )
}
