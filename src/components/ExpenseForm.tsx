import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Expense, type ExpenseKind } from '../db/schema'
import { addExpense, deleteExpense, updateExpense } from '../db/actions'
import { centsToInput } from '../lib/money'
import { todayISO } from '../lib/months'
import type { Category } from '../lib/types'
import { validateAmount, validateDate, validateText } from '../lib/validation'
import { Button, Field, MoneyInput, Segmented, TextInput } from './ui'
import { CAT_STYLE, categoryOptions } from './catStyle'
import { showToast, toastError } from './toast'
import { MovementDetailView } from './MovementDetailView'

type Errors = Partial<Record<'amount' | 'concept' | 'date', string>>

/** Formulario para agregar o editar un gasto. Pensado para registrar en segundos. */
export function ExpenseForm({ expense, onDone }: { expense?: Expense; onDone: () => void }) {
  const editing = expense !== undefined
  const linked =
    expense?.debtPaymentId !== undefined || expense?.fundMovementId !== undefined || expense?.goalId !== undefined || expense?.installmentId !== undefined
  const isRecurringInstance = expense?.recurringId !== undefined
  const [amount, setAmount] = useState(expense ? centsToInput(expense.amountCents) : '')
  const [concept, setConcept] = useState(expense?.concept ?? '')
  const [category, setCategory] = useState<Category>(expense?.category ?? 'necesidad')
  const [kind, setKind] = useState<ExpenseKind>(expense?.kind ?? 'variable')
  const [date, setDate] = useState(expense?.date ?? todayISO())
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const suggestions = useLiveQuery(async () => {
    if (editing) return []
    const recent = await db.expenses.orderBy('date').reverse().limit(80).toArray()
    const seen = new Map<string, Category>()
    for (const e of recent) {
      if (e.kind === 'fijo' || e.debtPaymentId !== undefined || e.fundMovementId !== undefined || e.goalId !== undefined || e.installmentId !== undefined) continue
      if (!seen.has(e.concept)) seen.set(e.concept, e.category)
      if (seen.size >= 6) break
    }
    if (seen.size < 6) {
      for (const [c, cat] of [
        ['Comida', 'necesidad'],
        ['Supermercado', 'necesidad'],
        ['Transporte', 'necesidad'],
        ['Salida', 'gusto'],
        ['Delivery', 'gusto'],
      ] as const) {
        if (seen.size >= 6) break
        if (!seen.has(c)) seen.set(c, cat)
      }
    }
    return [...seen.entries()]
  }, [editing])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const a = validateAmount(amount)
    const c = validateText(concept, 'El concepto')
    const d = validateDate(date)
    const next: Errors = {}
    if (!a.ok) next.amount = a.error
    if (!c.ok) next.concept = c.error
    if (!d.ok) next.date = d.error
    setErrors(next)
    if (!a.ok || !c.ok || !d.ok) return
    setSaving(true)
    try {
      const input = { amountCents: a.value, concept: c.value, category, date: d.value, kind }
      if (editing) {
        await updateExpense(db, expense.id!, input)
        showToast('Gasto actualizado')
      } else {
        await addExpense(db, input)
        showToast(kind === 'fijo' ? 'Gasto fijo guardado. Se repetirá cada mes.' : 'Gasto guardado')
      }
      onDone()
    } catch (err) {
      toastError(err)
      setSaving(false)
    }
  }

  async function remove() {
    if (!expense?.id) return
    const msg = expense.debtPaymentId !== undefined
      ? '¿Borrar este pago? El saldo de la deuda volverá a subir.'
      : expense.fundMovementId !== undefined
        ? '¿Borrar este aporte? Se descontará de tu fondo de emergencia.'
        : expense.goalId !== undefined
          ? '¿Borrar este aporte? Se descontará de tu meta de ahorro.'
          : expense.installmentId !== undefined
            ? '¿Borrar la cuota de este mes? Las demás cuotas siguen igual.'
            : '¿Borrar este gasto?'
    if (!window.confirm(msg)) return
    try {
      await deleteExpense(db, expense.id)
      showToast('Gasto borrado')
      onDone()
    } catch (err) {
      toastError(err)
    }
  }

  if (linked && expense) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-ink-2">
          <strong>{expense.concept}</strong> se creó automáticamente desde{' '}
          {expense.debtPaymentId !== undefined
            ? 'la sección Deudas'
            : expense.goalId !== undefined
              ? 'tus metas de ahorro'
              : expense.installmentId !== undefined
                ? 'tus compras diferidas (Deudas → Diferidos)'
                : 'tu fondo de emergencia'}
          .{' '}
          {expense.installmentId !== undefined
            ? 'Si tu banco te cobró otro valor este mes, borra esta cuota y registra el valor real como gasto.'
            : 'Para cambiar el monto, bórralo y regístralo de nuevo.'}
        </p>
        <Button variant="danger" className="w-full" onClick={remove}>
          Borrar
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {expense?.detail && (
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-ink-2">Detalle del banco</p>
          <MovementDetailView detail={expense.detail} date={expense.date} />
        </div>
      )}
      <Field label="Monto" error={errors.amount}>
        <MoneyInput
          autoFocus={!editing}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          invalid={!!errors.amount}
          className="py-3.5 text-2xl font-bold"
          aria-label="Monto"
          enterKeyHint="next"
        />
      </Field>

      <Field label="Concepto" error={errors.concept}>
        <TextInput
          value={concept}
          onChange={(e) => setConcept(e.target.value)}
          invalid={!!errors.concept}
          placeholder="Ej.: almuerzo"
          maxLength={60}
          autoCapitalize="sentences"
          enterKeyHint="done"
        />
      </Field>
      {!editing && suggestions && suggestions.length > 0 && (
        <div className="-mt-2 flex flex-wrap gap-2">
          {suggestions.map(([c, cat]) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setConcept(c)
                setCategory(cat)
              }}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${CAT_STYLE[cat].soft}`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      <div>
        <p className="mb-1 text-sm font-medium text-ink-2">Categoría</p>
        <Segmented ariaLabel="Categoría" value={category} options={categoryOptions} onChange={setCategory} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Fecha" error={errors.date}>
          <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} invalid={!!errors.date} />
        </Field>
        <div>
          <p className="mb-1 text-sm font-medium text-ink-2">Tipo</p>
          {isRecurringInstance ? (
            <p className="rounded-2xl bg-subtle px-3 py-3 text-sm">Fijo (se repite)</p>
          ) : (
            <Segmented
              ariaLabel="Tipo de gasto"
              value={kind}
              onChange={setKind}
              options={[
                { value: 'variable', label: 'Variable' },
                { value: 'fijo', label: 'Fijo' },
              ]}
            />
          )}
        </div>
      </div>
      {kind === 'fijo' && !editing && (
        <p className="-mt-2 text-xs text-muted">Se registrará solo cada mes, el mismo día.</p>
      )}
      {isRecurringInstance && (
        <p className="-mt-2 text-xs text-muted">
          Este cambio aplica solo a este mes. Para los meses siguientes, edítalo en “Gastos fijos”.
        </p>
      )}

      <div className="flex gap-3 pt-1">
        {editing && (
          <Button variant="danger" onClick={remove}>
            Borrar
          </Button>
        )}
        <Button type="submit" className="flex-1 py-3.5 text-base" disabled={saving}>
          {editing ? 'Guardar cambios' : 'Guardar gasto'}
        </Button>
      </div>
    </form>
  )
}
