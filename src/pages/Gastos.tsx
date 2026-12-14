import { useState } from 'react'
import { detailSummary } from '../lib/bankEmails'
import { matchesSearch } from '../lib/insights'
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
import { Button, Card, EmptyState, ListRow, PageHeader, SectionTitle } from '../components/ui'
import { resumeRecurring } from '../db/actions'
import { showToast, toastError } from '../components/toast'
import { CalendarIcon, DocIcon, PlusIcon, WalletIcon } from '../components/icons'
import { Reconcile } from '../components/Reconcile'
import { MenuGroup, MenuRow, SubPage } from '../components/nav'
import { useNav } from '../components/navContext'

type Filter = 'todas' | Category

export function Gastos({ settings, month, onMonthChange }: { settings: Settings; month: MonthKey; onMonthChange: (m: MonthKey) => void }) {
  const nav = useNav()
  const data = useMonthData(month, settings)
  const recurring = useLiveQuery(() => db.recurring.toArray(), [])
  const [filter, setFilter] = useState<Filter>('todas')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Expense | null>(null)
  const [recEditing, setRecEditing] = useState<RecurringExpense | 'new' | null>(null)
  const [adding, setAdding] = useState(false)

  if (!data) return null
  const searchText = (e: Expense) =>
    [e.concept, e.detail?.counterparty, e.detail?.place, e.detail?.note, e.detail?.bank, CATEGORY_SINGULAR[e.category]].filter(Boolean).join(' ')
  const list = data.expenses.filter((e) => (filter === 'todas' || e.category === filter) && matchesSearch(searchText(e), query))
  const total = list.reduce((a, e) => a + e.amountCents, 0)
  const groups = new Map<string, Expense[]>()
  for (const e of list) groups.set(e.date, [...(groups.get(e.date) ?? []), e])
  const active = (recurring ?? []).filter((r) => r.active)
  const paused = (recurring ?? []).filter((r) => !r.active)
  const fixedTotal = active.reduce((a, r) => a + r.amountCents, 0)

  const sheets = (
    <>
      {editing && (
        <Sheet title="Editar gasto" onClose={() => setEditing(null)}>
          <ExpenseForm key={editing.id} expense={editing} onDone={() => setEditing(null)} />
        </Sheet>
      )}
      {adding && (
        <Sheet title="Nuevo gasto" onClose={() => setAdding(false)}>
          <ExpenseForm onDone={() => setAdding(false)} />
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
    </>
  )

  if (nav.sub === 'conciliar') {
    return (
      <SubPage title="Conciliar con el banco" subtitle="Compara el estado de cuenta del mes con lo que registraste en Olivo.">
        <Reconcile />
      </SubPage>
    )
  }

  if (nav.sub === 'fijos') {
    return (
      <SubPage title="Gastos fijos" subtitle="Arriendo, internet, plan del celular: se registran solos cada mes en su día.">
        <Card>
          <SectionTitle
            action={
              <Button variant="secondary" className="min-h-9 rounded-full px-3.5 py-1.5 text-sm" onClick={() => setRecEditing('new')}>
                + Agregar
              </Button>
            }
          >
            Total al mes: <span className="num">{formatMoney(fixedTotal)}</span>
          </SectionTitle>
          {active.length === 0 ? (
            <p className="text-sm text-muted">No tienes gastos fijos.</p>
          ) : (
            <ul className="divide-y divide-line">
              {active.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setRecEditing(r)} className="flex w-full items-center gap-3 py-2.5 text-left">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${CAT_STYLE[r.category].dot}`} aria-hidden />
                    <span className="flex-1">
                      <span className="block font-medium">{r.concept}</span>
                      <span className="text-xs text-muted">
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
            <div className="mt-3 border-t border-line pt-3">
              <p className="mb-2 text-xs font-bold text-muted">Pausados</p>
              <ul className="space-y-2">
                {paused.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 text-sm text-muted">
                    <span>
                      {p.concept} · <span className="num">{formatMoney(p.amountCents)}</span>
                    </span>
                    <button
                      type="button"
                      className="font-semibold text-accent"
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

        {sheets}
      </SubPage>
    )
  }

  return (
    <div className="page page-single">
      <PageHeader
        title="Gastos"
        subtitle="Todo lo que sale de tu bolsillo"
        action={
          <Button variant="secondary" className="min-h-10 shrink-0 rounded-full px-3.5 py-2 text-sm whitespace-nowrap" onClick={() => setAdding(true)}>
            <PlusIcon width={17} height={17} />
            Agregar
          </Button>
        }
      />
      <MonthSwitcher month={month} onChange={onMonthChange} />

      <Card className="flex items-end justify-between">
        <div>
          <p className="text-sm font-semibold text-muted">{query.trim() ? 'Resultados' : filter === 'todas' ? 'Total del mes' : CATEGORY_LABEL[filter]}</p>
          <p className="num mt-0.5 text-[34px] leading-none font-extrabold tracking-tight">{formatMoney(total)}</p>
        </div>
        <p className="rounded-full bg-subtle px-3 py-1 text-sm font-bold text-ink-2">
          {list.length} {list.length === 1 ? 'gasto' : 'gastos'}
        </p>
      </Card>

      <MenuGroup>
        <MenuRow
          icon={CalendarIcon}
          tone="ink"
          title="Gastos fijos"
          detail={active.length > 0 ? `${active.length} al mes · se registran solos` : 'Arriendo, internet, plan del celular…'}
          value={active.length > 0 ? formatMoney(fixedTotal) : undefined}
          onClick={() => nav.open('fijos')}
        />
        <MenuRow icon={DocIcon} tone="sky" title="Conciliar con el banco" detail="Sube tu estado de cuenta en PDF" onClick={() => nav.open('conciliar')} />
      </MenuGroup>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Filtrar por categoría">
        {(['todas', ...CATEGORIES] as Filter[]).map((f) => {
          const activeF = f === filter
          const color = f === 'todas' ? 'bg-primary text-on-primary' : `${CAT_STYLE[f].bar} ${f === 'necesidad' ? 'text-bg' : 'text-white dark:text-bg'}`
          return (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={activeF}
              onClick={() => setFilter(f)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-bold transition ${
                activeF ? color : 'bg-surface text-ink-2 ring-1 ring-line'
              }`}
            >
              {f === 'todas' ? 'Todas' : CATEGORY_SINGULAR[f]}
            </button>
          )
        })}
      </div>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar: Supermaxi, Airbnb, Guayaquil…"
        aria-label="Buscar gastos"
        enterKeyHint="search"
        className="card block w-full rounded-full bg-surface px-4 py-2 text-ink outline-none placeholder:text-faint focus:ring-4 focus:ring-accent/15"
      />

      {list.length === 0 ? (
        query.trim() ? (
          <EmptyState title="Sin resultados" icon={<WalletIcon width={24} height={24} />}>
            No hay gastos con “{query.trim()}” en este mes.
          </EmptyState>
        ) : (
          <EmptyState title="No hay gastos aquí" icon={<WalletIcon width={24} height={24} />}>Toca “Agregar” arriba para registrar uno.</EmptyState>
        )
      ) : (
        <div className="space-y-4">
          {[...groups.entries()].map(([date, items]) => (
            <div key={date}>
              <p className="mb-1.5 px-1 text-xs font-bold text-muted">{shortDate(date)}</p>
              <ul className="card divide-y divide-line overflow-hidden rounded-[20px] bg-surface">
                {items.map((e) => (
                  <li key={e.id}>
                    <ListRow
                      barClass={CAT_STYLE[e.category].bar}
                      title={e.concept}
                      subtitle={
                        e.detail
                          ? detailSummary(e.detail)
                          : `${CATEGORY_SINGULAR[e.category]} · ${e.kind === 'fijo' ? 'Fijo' : 'Variable'}`
                      }
                      amount={formatMoney(e.amountCents)}
                      onClick={() => setEditing(e)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {sheets}
    </div>
  )
}
