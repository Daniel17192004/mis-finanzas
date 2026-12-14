import type { BudgetAlert } from '../lib/budget'

const STYLE: Record<BudgetAlert['level'], string> = {
  danger: 'bg-red-50 text-red-800 ring-red-200 dark:bg-red-500/10 dark:text-red-200 dark:ring-red-500/30',
  warning: 'bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30',
  success: 'bg-green-50 text-green-800 ring-green-200 dark:bg-green-500/10 dark:text-green-200 dark:ring-green-500/30',
  info: 'bg-slate-100 text-slate-800 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700',
}
const ICON: Record<BudgetAlert['level'], string> = { danger: '⛔', warning: '⚠️', success: '✅', info: 'ℹ️' }

export function Alerts({ alerts }: { alerts: BudgetAlert[] }) {
  if (alerts.length === 0) return null
  return (
    <ul className="space-y-2">
      {alerts.map((a, i) => (
        <li key={i} role={a.level === 'danger' ? 'alert' : undefined} className={`flex gap-2 rounded-xl px-3.5 py-3 text-sm font-medium ring-1 ${STYLE[a.level]}`}>
          <span aria-hidden>{ICON[a.level]}</span>
          <span>{a.message}</span>
        </li>
      ))}
    </ul>
  )
}
