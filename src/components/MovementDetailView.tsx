import type { MovementDetail } from '../db/schema'
import { MOVEMENT_LABEL } from '../lib/bankEmails'
import { formatMoney } from '../lib/money'

/** Detalle que vino del banco: tipo, a quién, dónde, cuándo, cuenta y comisión. */
export function MovementDetailView({ detail, date, compact }: { detail: MovementDetail; date?: string; compact?: boolean }) {
  const who = detail.type === 'compra' ? 'Comercio' : 'A quién'
  const rows: [string, string | undefined][] = [
    ['Tipo', MOVEMENT_LABEL[detail.type]],
    [who, detail.counterparty],
    ['Dónde', detail.place],
    ['Cuándo', [date, detail.time].filter(Boolean).join(' · ') || undefined],
    ['Desde', [detail.bank, detail.account].filter(Boolean).join(' ') || undefined],
    ['Banco destino', detail.toBank && detail.toBank !== detail.bank ? detail.toBank : undefined],
    ['Comisión', detail.feeCents ? formatMoney(detail.feeCents) : undefined],
    ['Concepto en el banco', detail.note],
    ['Comprobante', detail.reference],
  ]
  const visible = rows.filter(([label, v]) => v && !(compact && label === 'Tipo'))
  return (
    <dl className={`grid grid-cols-[auto_1fr] gap-x-3 ${compact ? 'gap-y-0.5 text-xs' : 'gap-y-1.5 rounded-2xl bg-subtle px-4 py-3 text-sm'}`}>
      {visible.map(([label, v]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 text-right font-medium break-words text-ink-2">{v}</dd>
        </div>
      ))}
    </dl>
  )
}
