import type { CategoryBudget } from '../lib/budget'
import { formatMoney, formatPercent } from '../lib/money'
import { CATEGORY_LABEL } from '../lib/types'
import { CAT_STYLE } from './catStyle'
import { ProgressBar } from './ui'

/** Barras de la regla 70-20-10: meta, real y diferencia. Rayadas en rojo si te pasas (excepto deudas y ahorro). */
export function BudgetBars({ budgets }: { budgets: CategoryBudget[] }) {
  return (
    <ul className="space-y-5">
      {budgets.map((b) => {
        const isSave = b.category === 'deuda_ahorro'
        const overBad = b.over && !isSave
        return (
          <li key={b.category}>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-bold">
                <span className={`h-2.5 w-2.5 rounded-full ${CAT_STYLE[b.category].dot}`} />
                {CATEGORY_LABEL[b.category]}
                <span className="rounded-full bg-subtle px-1.5 py-px text-[11px] font-bold text-muted">{b.percent} %</span>
              </span>
              <span className="num text-sm">
                <strong className="font-extrabold">{formatMoney(b.spentCents)}</strong>
                <span className="text-muted"> / {formatMoney(b.targetCents)}</span>
              </span>
            </div>
            <ProgressBar ratio={b.ratio} colorClass={CAT_STYLE[b.category].bar} over={overBad} />
            <p className={`num mt-1.5 text-xs font-semibold ${overBad ? 'text-danger' : b.over && isSave ? 'text-accent' : 'text-muted'}`}>
              {b.over
                ? isSave
                  ? `¡Superaste la meta por ${formatMoney(-b.diffCents)}!`
                  : `Te pasaste ${formatMoney(-b.diffCents)} (${formatPercent(b.ratio)})`
                : isSave
                  ? `Faltan ${formatMoney(b.diffCents)} para tu meta (${formatPercent(b.ratio)})`
                  : `Te quedan ${formatMoney(b.diffCents)} (${formatPercent(b.ratio)} usado)`}
            </p>
          </li>
        )
      })}
    </ul>
  )
}
