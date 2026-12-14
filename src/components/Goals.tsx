import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Goal } from '../db/schema'
import { addGoal, deleteGoal, moveGoalMoney, updateGoal } from '../db/actions'
import { goalProgress } from '../lib/goals'
import { centsToInput, formatMoney, formatPercent } from '../lib/money'
import { currentMonthKey, monthLabel, todayISO } from '../lib/months'
import { validateAmount, validateDate, validateText } from '../lib/validation'
import { Button, EmptyState, Field, MoneyInput, ProgressBar, TextInput } from './ui'
import { Sheet } from './Sheet'
import { TargetIcon } from './icons'
import { showToast, toastError } from './toast'

type SheetState = { type: 'new' } | { type: 'edit' | 'in' | 'out'; goal: Goal } | null

/** Metas de ahorro: cada una con su monto, fecha opcional y progreso. */
export function Goals() {
  const goals = useLiveQuery(() => db.goals.toArray(), [])
  const [sheet, setSheet] = useState<SheetState>(null)
  if (!goals) return null
  const today = todayISO()
  const sorted = [...goals].sort((a, b) => Number(a.savedCents >= a.targetCents) - Number(b.savedCents >= b.targetCents) || a.createdAt - b.createdAt)

  return (
    <div className="space-y-3">
      {sorted.length === 0 ? (
        <EmptyState title="Ponle nombre a tu sueño" icon={<TargetIcon width={24} height={24} />}>
          Un viaje, un carro, tus estudios… Crea una meta y te digo cuánto apartar cada mes.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {sorted.map((g) => {
            const p = goalProgress(g, today)
            return (
              <li key={g.id} className="rounded-2xl bg-subtle/70 p-3.5 ring-1 ring-line">
                <button type="button" onClick={() => setSheet({ type: 'edit', goal: g })} className="block w-full text-left">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-bold text-ink">{g.name}</span>
                    <span className="num shrink-0 text-sm font-bold">
                      {formatMoney(g.savedCents)} <span className="font-semibold text-muted">/ {formatMoney(g.targetCents)}</span>
                    </span>
                  </span>
                  <span className="mt-2 block">
                    <ProgressBar ratio={p.ratio} colorClass="bg-save" size="sm" track="bg-line/70" />
                  </span>
                  <span className={`num mt-1.5 block text-xs ${p.late ? 'font-semibold text-danger' : 'text-muted'}`}>
                    {p.done
                      ? '¡Meta cumplida! 🎉'
                      : p.late
                        ? `Se pasó la fecha (${monthLabel(g.deadline!)}). Faltan ${formatMoney(p.remainingCents)}.`
                        : `${formatPercent(p.ratio)} · faltan ${formatMoney(p.remainingCents)}${
                            p.monthlyNeededCents !== null && g.deadline
                              ? ` · aparta ${formatMoney(p.monthlyNeededCents)} al mes hasta ${monthLabel(g.deadline)}`
                              : ''
                          }`}
                  </span>
                </button>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button variant="accent" className="min-h-9 py-1.5" onClick={() => setSheet({ type: 'in', goal: g })}>
                    + Aportar
                  </Button>
                  <Button variant="secondary" className="min-h-9 py-1.5" disabled={g.savedCents <= 0} onClick={() => setSheet({ type: 'out', goal: g })}>
                    Retirar
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <Button variant="secondary" className="w-full" onClick={() => setSheet({ type: 'new' })}>
        + Nueva meta
      </Button>

      {sheet?.type === 'new' && (
        <Sheet title="Nueva meta" onClose={() => setSheet(null)}>
          <GoalForm onDone={() => setSheet(null)} />
        </Sheet>
      )}
      {sheet?.type === 'edit' && (
        <Sheet title="Editar meta" onClose={() => setSheet(null)}>
          <GoalForm key={sheet.goal.id} goal={sheet.goal} onDone={() => setSheet(null)} />
        </Sheet>
      )}
      {(sheet?.type === 'in' || sheet?.type === 'out') && (
        <Sheet title={sheet.type === 'in' ? `Aportar a ${sheet.goal.name}` : `Retirar de ${sheet.goal.name}`} onClose={() => setSheet(null)}>
          <GoalMoneyForm key={sheet.goal.id} goal={sheet.goal} kind={sheet.type} onDone={() => setSheet(null)} />
        </Sheet>
      )}
    </div>
  )
}

function GoalForm({ goal, onDone }: { goal?: Goal; onDone: () => void }) {
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal ? centsToInput(goal.targetCents) : '')
  const [deadline, setDeadline] = useState(goal?.deadline ?? '')
  const [errors, setErrors] = useState<{ name?: string; target?: string; deadline?: string }>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    const n = validateText(name, 'El nombre', 40)
    const t = validateAmount(target, { label: 'La meta' })
    const d = deadline.trim()
    const deadlineError = d && !/^\d{4}-(0[1-9]|1[0-2])$/.test(d) ? 'Elige un mes válido.' : undefined
    setErrors({ name: n.ok ? undefined : n.error, target: t.ok ? undefined : t.error, deadline: deadlineError })
    if (!n.ok || !t.ok || deadlineError) return
    const input = { name: n.value, targetCents: t.value, deadline: d || undefined }
    try {
      if (goal?.id !== undefined) {
        await updateGoal(db, goal.id, input)
        showToast('Meta actualizada')
      } else {
        await addGoal(db, input)
        showToast('Meta creada')
      }
      onDone()
    } catch (err) {
      toastError(err)
    }
  }

  async function remove() {
    if (goal?.id === undefined) return
    if (!window.confirm(`¿Borrar la meta "${goal.name}"? Los aportes que ya hiciste se quedan en tu historial de gastos.`)) return
    try {
      await deleteGoal(db, goal.id)
      showToast('Meta borrada')
      onDone()
    } catch (err) {
      toastError(err)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="¿Para qué ahorras?" error={errors.name}>
        <TextInput autoFocus={!goal} value={name} onChange={(e) => setName(e.target.value)} placeholder="Viaje a Galápagos" maxLength={40} invalid={!!errors.name} />
      </Field>
      <Field label="¿Cuánto necesitas?" error={errors.target}>
        <MoneyInput value={target} onChange={(e) => setTarget(e.target.value)} invalid={!!errors.target} />
      </Field>
      <Field label="¿Para cuándo? (opcional)" error={errors.deadline} hint="Con una fecha te digo cuánto apartar cada mes.">
        <TextInput type="month" min={currentMonthKey()} value={deadline} onChange={(e) => setDeadline(e.target.value)} invalid={!!errors.deadline} />
      </Field>
      <Button type="submit" className="w-full">
        {goal ? 'Guardar cambios' : 'Crear meta'}
      </Button>
      {goal && (
        <Button variant="danger" className="w-full" onClick={remove}>
          Borrar meta
        </Button>
      )}
    </form>
  )
}

function GoalMoneyForm({ goal, kind, onDone }: { goal: Goal; kind: 'in' | 'out'; onDone: () => void }) {
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [errors, setErrors] = useState<{ amount?: string; date?: string }>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    const a = validateAmount(amount)
    const d = validateDate(date)
    let amountError = a.ok ? undefined : a.error
    if (a.ok && kind === 'out' && a.value > goal.savedCents) amountError = `Solo tienes ${formatMoney(goal.savedCents)} en esta meta.`
    setErrors({ amount: amountError, date: d.ok ? undefined : d.error })
    if (!a.ok || !d.ok || amountError) return
    try {
      await moveGoalMoney(db, goal.id!, kind === 'in' ? a.value : -a.value, d.value)
      showToast(kind === 'in' ? 'Aporte registrado' : 'Retiro registrado')
      onDone()
    } catch (err) {
      toastError(err)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {kind === 'in' && <p className="text-sm text-ink-2">El aporte también se registra como gasto en “Deudas y ahorro”.</p>}
      <Field label="Monto" error={errors.amount}>
        <MoneyInput autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} invalid={!!errors.amount} className="text-2xl font-bold" />
      </Field>
      <Field label="Fecha" error={errors.date}>
        <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} invalid={!!errors.date} />
      </Field>
      <Button type="submit" className="w-full">
        {kind === 'in' ? 'Aportar' : 'Retirar'}
      </Button>
    </form>
  )
}
