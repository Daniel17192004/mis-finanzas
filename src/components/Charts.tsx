import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '../lib/money'
import { monthShort } from '../lib/months'
import { CATEGORIES, CATEGORY_LABEL, type Category } from '../lib/types'
import { CAT_STYLE } from './catStyle'
import type { HistoryPoint } from '../hooks/data'

const tooltipStyle = {
  borderRadius: 14,
  border: '1px solid var(--line)',
  background: 'var(--surface)',
  color: 'var(--ink)',
  boxShadow: '0 10px 30px rgba(0,0,0,.18)',
  fontSize: 13,
  fontWeight: 600,
}

export function CategoryDonut({ byCategory, totalCents }: { byCategory: Record<Category, number>; totalCents: number }) {
  const data = CATEGORIES.map((c) => ({ name: CATEGORY_LABEL[c], value: byCategory[c], category: c })).filter((d) => d.value > 0)
  if (data.length === 0) {
    return <p className="py-8 text-center text-sm text-muted">Aún no hay gastos este mes.</p>
  }
  return (
    <div className="flex items-center gap-5">
      <div className="relative h-36 w-36 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="70%"
              outerRadius="100%"
              paddingAngle={3}
              cornerRadius={6}
              stroke="none"
              isAnimationActive={false}
            >
              {data.map((d) => (
                <Cell key={d.category} fill={CAT_STYLE[d.category].fill} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[11px] font-semibold text-muted">Gastado</span>
          <span className="num text-[15px] font-extrabold">{formatMoney(totalCents)}</span>
        </div>
      </div>
      <ul className="flex-1 space-y-3 text-sm">
        {CATEGORIES.map((c) => {
          const pct = totalCents > 0 ? Math.round((byCategory[c] / totalCents) * 100) : 0
          return (
            <li key={c}>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold text-ink-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${CAT_STYLE[c].dot}`} />
                  {CATEGORY_LABEL[c]}
                </span>
                <span className="num font-bold">{formatMoney(byCategory[c])}</span>
              </div>
              <p className="num pl-[18px] text-xs text-muted">{pct} % del gasto</p>
            </li>
          )
        })}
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
        <BarChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="28%">
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--muted)', fontWeight: 600 }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: 'var(--faint)' }}
            width={52}
            tickFormatter={(v: number) => `$${v}`}
          />
          <Tooltip
            cursor={{ fill: 'var(--subtle)' }}
            contentStyle={tooltipStyle}
            labelStyle={{ color: 'var(--muted)' }}
            formatter={(value, name) => [formatMoney(Math.round(Number(value) * 100)), CATEGORY_LABEL[name as Category] ?? String(name)]}
          />
          {CATEGORIES.map((c, i) => (
            <Bar key={c} dataKey={c} stackId="a" fill={CAT_STYLE[c].fill} radius={i === CATEGORIES.length - 1 ? [7, 7, 0, 0] : 0} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
