import type { Expense } from '../db/schema'
import { monthInsights } from '../lib/insights'
import { formatMoney } from '../lib/money'
import { shortDate, todayISO } from '../lib/months'
import { CAT_STYLE } from './catStyle'
import { Card, SectionTitle } from './ui'

/**
 * "Tu mes" (solo en el mes actual): cuánto puedes gastar por día sin pasarte,
 * a qué ritmo vas, cómo cerrarías el mes y qué pagos fijos vienen.
 */
export function MonthPulse({ expenses, month, availableCents, netCents }: { expenses: Expense[]; month: string; availableCents: number; netCents: number }) {
  const today = todayISO()
  const r = monthInsights(expenses, month, today)
  const perDay = r.daysLeft > 0 ? Math.max(0, Math.floor(availableCents / r.daysLeft)) : 0
  const projectedLeft = netCents - r.projectedCents
  const over = projectedLeft < 0

  return (
    <Card>
      <SectionTitle subtitle={`Quedan ${r.daysLeft} ${r.daysLeft === 1 ? 'día' : 'días'} del mes`}>Tu mes</SectionTitle>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-accent-soft p-3">
          <p className="eyebrow !text-accent-ink">Puedes gastar</p>
          <p className="num mt-1 text-xl font-extrabold text-accent-ink">{formatMoney(perDay)}</p>
          <p className="text-xs text-accent-ink/80">al día sin pasarte</p>
        </div>
        <div className={`rounded-2xl p-3 ${over ? 'bg-danger-soft' : 'bg-subtle'}`}>
          <p className={`eyebrow ${over ? '!text-danger-ink' : ''}`}>A este ritmo</p>
          <p className={`num mt-1 text-xl font-extrabold ${over ? 'text-danger-ink' : 'text-ink'}`}>
            {over ? '−' : ''}
            {formatMoney(Math.abs(projectedLeft))}
          </p>
          <p className={`text-xs ${over ? 'text-danger-ink/80' : 'text-muted'}`}>{over ? 'te faltaría al cerrar' : 'te sobraría al cerrar'}</p>
        </div>
      </div>
      <p className="num mt-3 text-xs text-muted">
        Gastas en promedio {formatMoney(r.dailyAvgCents)} al día en gastos variables
        {r.topConcept ? ` · donde más: ${r.topConcept.concept} (${formatMoney(r.topConcept.cents)})` : ''}.
      </p>

      {r.upcoming.length > 0 && (
        <div className="mt-3 border-t border-line pt-3">
          <p className="mb-1.5 flex justify-between text-[13px] font-bold">
            <span>Próximos pagos</span>
            <span className="num">{formatMoney(r.upcomingCents)}</span>
          </p>
          <ul className="space-y-1.5 text-sm">
            {r.upcoming.slice(0, 5).map((e, i) => (
              <li key={i} className="flex items-center gap-2.5">
                <span className={`h-2 w-2 shrink-0 rounded-full ${CAT_STYLE[e.category].dot}`} aria-hidden />
                <span className="min-w-0 flex-1 truncate text-ink-2">{e.concept}</span>
                <span className="text-xs text-muted">{shortDate(e.date)}</span>
                <span className="num w-20 text-right font-semibold">{formatMoney(e.amountCents)}</span>
              </li>
            ))}
            {r.upcoming.length > 5 && <li className="text-xs text-muted">y {r.upcoming.length - 5} más…</li>}
          </ul>
        </div>
      )}
    </Card>
  )
}
