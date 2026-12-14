import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Expense, type RecurringExpense, type Settings } from '../db/schema'
import { useMonthData } from '../hooks/data'
import { formatMoney } from '../lib/money'
import { currentMonthKey, shortDate, type MonthKey } from '../lib/months'
import { CATEGORIES, CATEGORY_LABEL, CATEGORY_SINGULAR, type Category } from '../lib/types'
import { MonthSwitcher } from '../components/MonthSwitcher'
import { Sheet } from '../components/Sheet'
import { ExpenseForm } from '../components/ExpenseForm'
import { RecurringForm } from '../components/RecurringForm'
import { CAT_STYLE } from '../components/catStyle'
import { Button, Card, EmptyState, SectionTitle } from '../components/ui'
import { resumeRecurring } from '../db/actions'
import { showToast, toastError } from '../components/toast'

type Filter = 'todas' | Category

export function Gastos({ settings, month, onMonthChange }: { settings: Settings; month: MonthKey; onMonthChange: (m: MonthKey) => void }) {
  const data = useMonthData(month, settings)
  const recurring = useLiveQuery(() => db.recurring.toArray(), [])
  const [filter, setFilter] = useState<Filter>('todas')
  const [editing, setEditing] = useState<Expense | null>(null)
  const [recEditing, setRecEditing] = useState<RecurringExpense | 'new' | null>(null)

  if (!data) return null
  const list = filter === 'todas' ? data.expenses : data.expenses.filter((e) => e.category === filter)
  const total = list.reduce((a, e) => a + e.amountCents, 0)
  const groups = new Map<string, Expense[]>()
  for (const e of list) groups.set(e.date, [...(groups.get(e.date) ?? []), e])
  const active = (recurring ?? []).filter((r) => r.active)
  const paused = (recurring ?? []).filter((r) => !r.active)
  const fixedTotal = active.reduce((a, r) => a + r.amountCents, 0)

  return (
    <div className="space-y-4">
      <MonthSwitcher month={month} onChange={onMonthChange} />

      <div className="flex items-end justify-between">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">{filter === 'todas' ? 'Total del mes' : CATEGORY_LABEL[filter]}</p>
          <p className="num text-3xl font-extrabold">{formatMoney(total)}</p>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {list.length} {list.length === 1 ? 'gasto' : 'gastos'}
        </p>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Filtrar por categoría">
        {(['todas', ...CATEGORIES] as Filter[]).map((f) => {
          const activeF = f === filter
          const color = f === 'todas' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : `${CAT_STYLE[f].bar} text-white`
          return (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={activeF}
              onClick={() => setFilter(f)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${
                activeF ? color : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'
              }`}
            >
              {f === 'todas' ? 'Todas' : CATEGORY_SINGULAR[f]}
            </button>
          )
        })}
      </div>

      {list.length === 0 ? (
        <EmptyState title="No hay gastos aquí">Toca el botón + para registrar uno.</EmptyState>
      ) : (
        <div className="space-y-4">
          {[...groups.entries()].map(([date, items]) => (
            <div key={date}>
              <p className="mb-1.5 px-1 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">{shortDate(date)}</p>
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/70 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
                {items.map((e) => (
                  <li key={e.id}>
                    <button type="button" onClick={() => setEditing(e)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-slate-50 dark:active:bg-slate-800">
                      <span className={`h-9 w-1.5 shrink-0 rounded-full ${CAT_STYLE[e.category].bar}`} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{e.concept}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {CATEGORY_SINGULAR[e.category]} · {e.kind === 'fijo' ? 'Fijo' : 'Variable'}
                        </span>
                      </span>
                      <span className="num font-semibold">{formatMoney(e.amountCents)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      <Card>
        <SectionTitle
          action={
            <Button variant="secondary" className="min-h-9 px-3 py-1.5 text-sm" onClick={() => setRecEditing('new')}>
              + Agregar
            </Button>
          }
        >
          Gastos fijos
        </SectionTitle>
        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
          Se registran solos cada mes. Total: <strong className="num text-slate-800 dark:text-slate-100">{formatMoney(fixedTotal)}</strong>
        </p>
        {active.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No tienes gastos fijos.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {active.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setRecEditing(r)} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${CAT_STYLE[r.category].dot}`} aria-hidden />
                  <span className="flex-1">
                    <span className="block font-medium">{r.concept}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Día {r.day} · {CATEGORY_SINGULAR[r.category]}
                    </span>
                  </span>
                  <span className="num font-semibold">{formatMoney(r.amountCents)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {paused.length > 0 && (
          <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <p className="mb-2 text-xs font-semibold text-slate-500 uppercase dark:text-slate-400">Pausados</p>
            <ul className="space-y-2">
              {paused.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <span>
                    {p.concept} · <span className="num">{formatMoney(p.amountCents)}</span>
                  </span>
                  <button
                    type="button"
                    className="font-semibold text-need dark:text-blue-400"
                    onClick={() =>
                      resumeRecurring(db, p.id!)
                        .then(() => showToast('Se repetirá desde el próximo mes'))
                        .catch(toastError)
                    }
                  >
                    Reactivar
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {editing && (
        <Sheet title="Editar gasto" onClose={() => setEditing(null)}>
          <ExpenseForm key={editing.id} expense={editing} onDone={() => setEditing(null)} />
        </Sheet>
      )}
      {recEditing && (
        <Sheet title={recEditing === 'new' ? 'Nuevo gasto fijo' : 'Editar gasto fijo'} onClose={() => setRecEditing(null)}>
          <RecurringForm
            key={recEditing === 'new' ? 'new' : recEditing.id}
            item={recEditing === 'new' ? undefined : recEditing}
            currentMonth={currentMonthKey()}
            onDone={() => setRecEditing(null)}
          />
        </Sheet>
      )}
    </div>
  )
}
