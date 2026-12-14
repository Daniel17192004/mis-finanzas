import { useState, type FormEvent } from 'react'
import { db, type Debt } from '../db/schema'
import { addDebt, addDebtPayment, deleteDebt, updateDebt } from '../db/actions'
import { centsToInput, formatMoney } from '../lib/money'
import { todayISO } from '../lib/months'
import { validateAmount, validateDate, validateRate, validateText } from '../lib/validation'
import { Button, Field, MoneyInput, TextInput } from './ui'
import { showToast, toastError } from './toast'

type DebtErrors = Partial<Record<'creditor' | 'balance' | 'min' | 'rate', string>>

export function DebtForm({ debt, onDone }: { debt?: Debt; onDone: () => void }) {
  const editing = debt !== undefined
  const [creditor, setCreditor] = useState(debt?.creditor ?? '')
  const [balance, setBalance] = useState(debt ? centsToInput(debt.balanceCents) : '')
  const [min, setMin] = useState(debt ? centsToInput(debt.minPaymentCents) : '')
  const [rate, setRate] = useState(debt ? String(debt.annualRatePct).replace('.', ',') : '')
  const [errors, setErrors] = useState<DebtErrors>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    const c = validateText(creditor, 'El acreedor', 40)
    const b = validateAmount(balance, { label: 'El saldo', allowZero: editing })
    const m = validateAmount(min, { label: 'La cuota mínima' })
    const r = validateRate(rate)
    const next: DebtErrors = {}
    if (!c.ok) next.creditor = c.error
    if (!b.ok) next.balance = b.error
    if (!m.ok) next.min = m.error
    if (!r.ok) next.rate = r.error
    setErrors(next)
    if (!c.ok || !b.ok || !m.ok || !r.ok) return
    const input = { creditor: c.value, balanceCents: b.value, minPaymentCents: m.value, annualRatePct: r.value }
    try {
      if (editing) {
        await updateDebt(db, debt.id!, input)
        showToast('Deuda actualizada')
      } else {
        await addDebt(db, input)
        showToast('Deuda agregada')
      }
      onDone()
    } catch (err) {
      toastError(err)
    }
  }

  async function remove() {
    if (!debt?.id) return
    if (!window.confirm(`¿Borrar la deuda con ${debt.creditor}? Los pagos que ya registraste se quedan en tu historial de gastos.`)) return
    try {
      await deleteDebt(db, debt.id)
      showToast('Deuda borrada')
      onDone()
    } catch (err) {
      toastError(err)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Acreedor" error={errors.creditor}>
        <TextInput value={creditor} onChange={(e) => setCreditor(e.target.value)} invalid={!!errors.creditor} placeholder="Ej.: Tarjeta de crédito" maxLength={40} />
      </Field>
      <Field label="Saldo actual" error={errors.balance} hint="Lo que debes hoy, según tu último estado de cuenta.">
        <MoneyInput value={balance} onChange={(e) => setBalance(e.target.value)} invalid={!!errors.balance} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Cuota mínima" error={errors.min}>
          <MoneyInput value={min} onChange={(e) => setMin(e.target.value)} invalid={!!errors.min} />
        </Field>
        <Field label="Tasa anual (%)" error={errors.rate} hint="0 si no cobra interés.">
          <TextInput inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} invalid={!!errors.rate} placeholder="16,5" />
        </Field>
      </div>
      <div className="flex gap-3">
        {editing && (
          <Button variant="danger" onClick={remove}>
            Borrar
          </Button>
        )}
        <Button type="submit" className="flex-1">
          {editing ? 'Guardar' : 'Agregar deuda'}
        </Button>
      </div>
    </form>
  )
}

export function PaymentForm({ debt, onDone }: { debt: Debt; onDone: () => void }) {
  const [amount, setAmount] = useState(centsToInput(Math.min(debt.minPaymentCents, debt.balanceCents)))
  const [date, setDate] = useState(todayISO())
  const [errors, setErrors] = useState<{ amount?: string; date?: string }>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    const a = validateAmount(amount, { label: 'El pago' })
    const d = validateDate(date)
    setErrors({ amount: a.ok ? undefined : a.error, date: d.ok ? undefined : d.error })
    if (!a.ok || !d.ok) return
    if (a.value > debt.balanceCents && !window.confirm(`El pago es mayor que el saldo (${formatMoney(debt.balanceCents)}). ¿Registrarlo igual?`)) return
    try {
      await addDebtPayment(db, debt.id!, a.value, d.value)
      showToast(a.value >= debt.balanceCents ? `¡Terminaste de pagar ${debt.creditor}! 🎉` : 'Pago registrado')
      onDone()
    } catch (err) {
      toastError(err)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Saldo actual: <strong className="num">{formatMoney(debt.balanceCents)}</strong>. El pago se resta del saldo y se registra como gasto en
        “Deudas y ahorro”.
      </p>
      <Field label="Monto pagado" error={errors.amount}>
        <MoneyInput autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} invalid={!!errors.amount} className="text-2xl font-bold" />
      </Field>
      <Field label="Fecha" error={errors.date}>
        <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} invalid={!!errors.date} />
      </Field>
      <Button type="submit" className="w-full py-3.5">
        Registrar pago
      </Button>
    </form>
  )
}
