import { useState, type FormEvent } from 'react'
import { db, type RecurringExpense } from '../db/schema'
import { addRecurring, stopRecurring, updateRecurring } from '../db/actions'
import { centsToInput } from '../lib/money'
import type { Category } from '../lib/types'
import { validateAmount, validateDay, validateText } from '../lib/validation'
import { categoryOptions } from './catStyle'
import { Button, Field, MoneyInput, Segmented, TextInput } from './ui'
import { showToast, toastError } from './toast'

type Errors = Partial<Record<'amount' | 'concept' | 'day', string>>

export function RecurringForm({ item, currentMonth, onDone }: { item?: RecurringExpense; currentMonth: string; onDone: () => void }) {
  const editing = item !== undefined
  const [amount, setAmount] = useState(item ? centsToInput(item.amountCents) : '')
  const [concept, setConcept] = useState(item?.concept ?? '')
  const [category, setCategory] = useState<Category>(item?.category ?? 'necesidad')
  const [day, setDay] = useState(String(item?.day ?? 1))
  const [applyNow, setApplyNow] = useState(true)
  const [errors, setErrors] = useState<Errors>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    const a = validateAmount(amount)
    const c = validateText(concept, 'El concepto')
    const d = validateDay(day)
    const next: Errors = {}
    if (!a.ok) next.amount = a.error
    if (!c.ok) next.concept = c.error
    if (!d.ok) next.day = d.error
    setErrors(next)
    if (!a.ok || !c.ok || !d.ok) return
    const input = { concept: c.value, amountCents: a.value, category, day: d.value }
    try {
      if (editing) {
        await updateRecurring(db, item.id!, input, currentMonth, applyNow)
        showToast('Gasto fijo actualizado')
      } else {
        await addRecurring(db, input, currentMonth)
        showToast('Gasto fijo agregado. Se repetirá cada mes.')
      }
      onDone()
    } catch (err) {
      toastError(err)
    }
  }

  async function stop() {
    if (!item?.id) return
    if (!window.confirm(`¿Dejar de repetir “${item.concept}”? Los meses anteriores no cambian.`)) return
    try {
      await stopRecurring(db, item.id)
      showToast('Ya no se repetirá')
      onDone()
    } catch (err) {
      toastError(err)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Concepto" error={errors.concept}>
        <TextInput value={concept} onChange={(e) => setConcept(e.target.value)} invalid={!!errors.concept} placeholder="Ej.: internet" maxLength={60} />
      </Field>
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <Field label="Monto mensual" error={errors.amount}>
          <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} invalid={!!errors.amount} />
        </Field>
        <Field label="Día del mes" error={errors.day}>
          <TextInput inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value)} invalid={!!errors.day} maxLength={2} />
        </Field>
      </div>
      <div>
        <p className="mb-1 text-sm font-medium text-slate-600 dark:text-slate-300">Categoría</p>
        <Segmented ariaLabel="Categoría" value={category} options={categoryOptions} onChange={setCategory} />
      </div>
      {editing && (
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={applyNow} onChange={(e) => setApplyNow(e.target.checked)} className="h-5 w-5" />
          Aplicar también a este mes
        </label>
      )}
      <div className="flex gap-3">
        {editing && (
          <Button variant="danger" onClick={stop}>
            Dejar de repetir
          </Button>
        )}
        <Button type="submit" className="flex-1">
          {editing ? 'Guardar' : 'Agregar gasto fijo'}
        </Button>
      </div>
    </form>
  )
}
