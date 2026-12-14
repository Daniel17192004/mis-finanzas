import { compareMonths, currentMonthKey, monthLabel, nextMonth, prevMonth, type MonthKey } from '../lib/months'
import { ChevronLeft, ChevronRight } from './icons'

export function MonthSwitcher({ month, onChange }: { month: MonthKey; onChange: (m: MonthKey) => void }) {
  const current = currentMonthKey()
  const atCurrent = compareMonths(month, current) >= 0
  return (
    <div className="flex items-center justify-between">
      <button
        type="button"
        onClick={() => onChange(prevMonth(month))}
        className="flex h-11 w-11 items-center justify-center rounded-full active:bg-slate-200 dark:active:bg-slate-800"
        aria-label="Mes anterior"
      >
        <ChevronLeft />
      </button>
      <div className="text-center">
        <p className="text-lg font-bold capitalize">{monthLabel(month)}</p>
        {!atCurrent && (
          <button type="button" onClick={() => onChange(current)} className="text-xs font-semibold text-need dark:text-blue-400">
            Volver al mes actual
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => onChange(nextMonth(month))}
        disabled={atCurrent}
        className="flex h-11 w-11 items-center justify-center rounded-full active:bg-slate-200 disabled:opacity-25 dark:active:bg-slate-800"
        aria-label="Mes siguiente"
      >
        <ChevronRight />
      </button>
    </div>
  )
}
