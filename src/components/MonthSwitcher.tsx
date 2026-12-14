import { compareMonths, currentMonthKey, monthLabel, nextMonth, prevMonth, type MonthKey } from '../lib/months'
import { ChevronLeft, ChevronRight } from './icons'

export function MonthSwitcher({ month, onChange }: { month: MonthKey; onChange: (m: MonthKey) => void }) {
  const current = currentMonthKey()
  const atCurrent = compareMonths(month, current) >= 0
  const btn = 'flex h-10 w-10 items-center justify-center rounded-full text-ink-2 transition active:bg-subtle disabled:opacity-25'
  return (
    <div className="flex items-center justify-between rounded-full bg-surface px-1 py-1 ring-1 ring-line">
      <button type="button" onClick={() => onChange(prevMonth(month))} className={btn} aria-label="Mes anterior">
        <ChevronLeft width={20} height={20} />
      </button>
      <div className="text-center leading-tight">
        <p className="text-[15px] font-bold capitalize">{monthLabel(month)}</p>
        {!atCurrent && (
          <button type="button" onClick={() => onChange(current)} className="text-xs font-bold text-accent">
            Volver al mes actual
          </button>
        )}
      </div>
      <button type="button" onClick={() => onChange(nextMonth(month))} disabled={atCurrent} className={btn} aria-label="Mes siguiente">
        <ChevronRight width={20} height={20} />
      </button>
    </div>
  )
}
