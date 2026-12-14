import type { ComponentType, SVGProps } from 'react'
import type { BudgetAlert } from '../lib/budget'
import { AlertOctagon, AlertTriangle, CheckCircle, InfoCircle } from './icons'

const STYLE: Record<BudgetAlert['level'], string> = {
  danger: 'bg-danger-soft text-danger-ink',
  warning: 'bg-warn-soft text-warn-ink',
  success: 'bg-accent-soft text-accent-ink',
  info: 'bg-subtle text-ink-2',
}
const ICON: Record<BudgetAlert['level'], ComponentType<SVGProps<SVGSVGElement>>> = {
  danger: AlertOctagon,
  warning: AlertTriangle,
  success: CheckCircle,
  info: InfoCircle,
}

export function Alerts({ alerts }: { alerts: BudgetAlert[] }) {
  if (alerts.length === 0) return null
  return (
    <ul className="space-y-1.5">
      {alerts.map((a, i) => {
        const Icon = ICON[a.level]
        return (
          <li
            key={i}
            role={a.level === 'danger' ? 'alert' : undefined}
            className={`animate-rise flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-[13px] leading-snug font-semibold ${STYLE[a.level]}`}
          >
            <Icon width={17} height={17} className="mt-px shrink-0" />
            <span>{a.message}</span>
          </li>
        )
      })}
    </ul>
  )
}
