import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '../lib/money'
import { monthShort } from '../lib/months'
import { CATEGORIES, CATEGORY_LABEL, type Category } from '../lib/types'
import { CAT_STYLE } from './catStyle'
import type { HistoryPoint } from '../hooks/data'

const tooltipStyle = {
  borderRadius: 12,
  border: 'none',
  boxShadow: '0 4px 20px rgba(0,0,0,.15)',
  fontSize: 13,
}

export function CategoryDonut({ byCategory, totalCents }: { byCategory: Record<Category, number>; totalCents: number }) {
  const data = CATEGORIES.map((c) => ({ name: CATEGORY_LABEL[c], value: byCategory[c], category: c })).filter((d) => d.value > 0)
  if (data.length === 0) {
    return <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">Aún no hay gastos este mes.</p>
  }
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-36 w-36 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={2} stroke="none" isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d.category} fill={CAT_STYLE[d.category].hex} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Gastado</span>
          <span className="num text-sm font-bold">{formatMoney(totalCents)}</span>
        </div>
      </div>
      <ul className="flex-1 space-y-2 text-sm">
        {CATEGORIES.map((c) => (
          <li key={c} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <span className={`h-3 w-3 rounded-full ${CAT_STYLE[c].dot}`} />
              {CATEGORY_LABEL[c]}
            </span>
            <span className="num font-semibold">{formatMoney(byCategory[c])}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function HistoryBars({ data }: { data: HistoryPoint[] }) {
  const rows = data.map((d) => ({
    label: monthShort(d.month),
    necesidad: d.necesidad / 100,
    gusto: d.gusto / 100,
    deuda_ahorro: d.deuda_ahorro / 100,
  }))
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} width={52} tickFormatter={(v: number) => `$${v}`} />
          <Tooltip
            cursor={{ fill: 'rgba(148,163,184,.15)' }}
            contentStyle={tooltipStyle}
            formatter={(value, name) => [formatMoney(Math.round(Number(value) * 100)), CATEGORY_LABEL[name as Category] ?? String(name)]}
          />
          {CATEGORIES.map((c, i) => (
            <Bar
              key={c}
              dataKey={c}
              stackId="a"
              fill={CAT_STYLE[c].hex}
              radius={i === CATEGORIES.length - 1 ? [6, 6, 0, 0] : 0}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
