import { answer, canAfford, type Answer, type ChatContext } from './advisorChat'
import { CATEGORIES, CATEGORY_LABEL, type Category } from './types'
import { formatMoney, formatPercent } from './money'
import { goalProgress } from './goals'
import { SCAM_CHECKS } from './investAgent'

/**
 * El "cerebro" del asesor: entiende preguntas escritas con tus palabras (con o sin tildes,
 * varias en un mismo mensaje) y responde con tus números. Funciona sin internet y sin IA de pago:
 * busca de qué temas hablas y arma la respuesta con tus datos.
 */

export interface BrainExpense {
  concept: string
  amountCents: number
  category: Category
  date: string
  detail?: { counterparty?: string; place?: string; bank?: string }
}

export interface BrainContext extends ChatContext {
  name?: string
  today: string
  month: string
  expenses: BrainExpense[]
  prevExpenses: BrainExpense[]
  goals: { name: string; targetCents: number; savedCents: number; deadline?: string }[]
  debts: { creditor: string; balanceCents: number; annualRatePct: number; minPaymentCents: number }[]
  installments: { concept: string; thisMonthCents: number; remainingCents: number; remainingCount: number }[]
  emergencySavedCents: number
  invest?: { verdict: 'primero' | 'espera' | 'invierte'; headline: string; summary: string; monthlyCents: number }
  grossCents: number
  deductionsCents: number
  daysLeft: number
}

/** Botón para abrir la pantalla donde se ve o se hace lo que se responde. */
export interface Go {
  label: string
  tab: 'inicio' | 'gastos' | 'deudas' | 'plan' | 'ajustes'
  sub?: string
}

export interface BrainAnswer extends Answer {
  go?: Go
}

export const SUGGESTIONS = [
  '¿Cómo voy este mes?',
  '¿Cuánto gasté en comida?',
  '¿Me alcanza para un celular de $400?',
  '¿Pago deudas o ahorro?',
  '¿Cuánto debo ahorrar al mes?',
  '¿Me conviene invertir?',
  '¿Cómo van mis metas?',
  '¿Qué puedo recortar?',
]

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[¿¡]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Monto escrito en la pregunta: "$1.200", "1200 dólares", "450,50", "2 mil", "1,5k". */
export function extractAmount(text: string): number | null {
  const t = normalize(text)
  const re = /\$?\s?(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,](\d{1,2}))?(?!\d)\s*(mil\b|k\b)?/g
  let best: number | null = null
  for (const m of t.matchAll(re)) {
    // No confundir con la regla "70-20-10", porcentajes ni años.
    const after = t.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 2)
    if (/^\s?%/.test(after) || /^-\d/.test(after) || (m.index ?? 0) > 0 && t[(m.index ?? 0) - 1] === '-') continue
    const whole = Number(m[1].replace(/[.,]/g, ''))
    let value = whole + (m[2] ? Number(m[2].padEnd(2, '0')) / 100 : 0)
    if (m[3]) value *= 1000
    if (!m[3] && !m[2] && /^(19|20)\d{2}$/.test(m[1])) continue
    const cents = Math.round(value * 100)
    if (cents > 0 && cents < 100_000_000_00) best = best === null ? cents : Math.max(best, cents)
  }
  return best
}

interface Intent {
  id: string
  re: RegExp
}

// El orden importa solo cuando dos temas empiezan en el mismo lugar.
const INTENTS: Intent[] = [
  { id: 'saludo', re: /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que tal|saludos)\b/ },
  { id: 'gracias', re: /\b(gracias|muchas gracias|chevere|genial|perfecto|excelente)\b/ },
  { id: 'ayuda', re: /\b(que (puedes|sabes|me puedes) (hacer|responder|decir)|que te (puedo|puede) preguntar|ayuda|ayudame|como funcionas)\b/ },
  { id: 'estafa', re: /\b(estafa|piramide|multinivel|duplica\w*|ganancia(s)? (segura|garantizada)|esquema ponzi|me ofrecen)\b/ },
  { id: 'cripto', re: /\b(cripto\w*|bitcoin|btc|ethereum|binance|usdt|forex|trading)\b/ },
  { id: 'afford', re: /\b(me alcanza|alcanza para|puedo comprar(me)?|quiero comprar(me)?|deberia comprar|me compro|vale la pena comprar|me conviene comprar|puedo gastar \$?\d|puedo pagar \$?\d)\b/ },
  { id: 'spend_on', re: /\b(cuanto (he |ya )?(gaste|gastado|gasto|llevo gastado|llevo|se me (fue|va)|me gaste|pague|he pagado)|gaste en|gastos? en|cuanto en)\b/ },
  { id: 'mes_pasado', re: /\b(mes pasado|mes anterior|que el otro mes|comparado con|comparar con|vs\.? el mes)\b/ },
  { id: 'disponible', re: /\b(cuanto me queda|cuanto tengo|que me queda|disponible|cuanto puedo gastar|puedo gastar (hoy|al dia|por dia|diario)|al dia)\b/ },
  { id: 'como_voy', re: /\b(como voy|como estoy|como me va|como va(n)? (mi|mis) (finanzas|cuentas|gastos|dinero|plata|numeros)|como ando|resumen|mis finanzas|estado de mi|balance)\b/ },
  { id: 'deuda_o_ahorro', re: /\b(deudas? o (el )?ahorr\w*|ahorr\w* o (pago |pagar )?(las |mis )?deudas?|pago (las |mis )?deudas? o)\b/ },
  { id: 'cuando_libre', re: /\b(cuando (salgo|termino|acabo|dejo|me libro|quedo libre)|libre de deudas?|cuando pago todo|termino de pagar)\b/ },
  { id: 'deudas', re: /\b(mis deudas|cuanto debo(?! (ahorrar|gastar|invertir|apartar|guardar|pagar de))|que deuda|cual (deuda )?pago primero|que pago primero|avalancha|bola de nieve|prestamo|tarjetas? de credito|interes(es)? (de|que)|deuda)\b/ },
  { id: 'cuanto_ahorrar', re: /\b(cuanto (debo|deberia|puedo|tengo que|me conviene) ahorrar|cuanto ahorro|como (puedo )?ahorr\w*|ahorrar mas|quiero ahorrar|ahorro (al|cada) mes|ahorrar)\b/ },
  { id: 'fondo', re: /\b(fondo de emergencia|colchon|emergencia|imprevisto)\b/ },
  { id: 'metas', re: /\b(mis metas|meta|metas|viaje|juntar para|ahorrar para|ahorrando para)\b/ },
  { id: 'invertir', re: /\b(invertir|inversion(es)?|invierto|poliza|plazo fijo|acciones|bolsa|etf|fondo de inversion|rendimiento|intereses? (me|que) (pagan|dan))\b/ },
  { id: 'diferir', re: /\b(diferir|diferido|diferidos|diferi|a meses|meses sin intereses|cuotas?|compras? en cuotas)\b/ },
  { id: 'donde_gasto', re: /\b(en que (gasto|se me va|se va|gaste) mas|donde gasto|en que gasto|en que se me va|mayor gasto|gasto mas)\b/ },
  { id: 'recortar', re: /\b(recortar|recorto|reducir (mis )?gastos|gastar menos|bajar (mis )?gastos|ahorrar en|en que puedo ahorrar|que (puedo|deberia) (cortar|quitar|dejar))\b/ },
  { id: 'ingreso', re: /\b(cuanto gano|mi sueldo|sueldo|ingresos?|neto|iess|me pagan|salario)\b/ },
  { id: 'presupuesto', re: /\b(70.?20.?10|regla|presupuesto|necesidades|gustos)\b/ },
  { id: 'decimos', re: /\b(decimo\w*|fondos? de reserva|utilidades|aguinaldo)\b/ },
  { id: 'app', re: /\b(como (agrego|registro|anoto|pongo|importo|instalo|concilio)|gmail|conciliar|estado de cuenta|respaldo|excel|instalar)\b/ },
]

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const STOP = new Set(['en', 'el', 'la', 'los', 'las', 'de', 'del', 'mi', 'mis', 'este', 'esta', 'mes', 'ya', 'he', 'lo', 'que', 'un', 'una', 'por', 'para', 'con', 'y', 'o', 'cuanto', 'gaste', 'gastado', 'gasto', 'gastos', 'pague', 'llevo', 'se', 'me', 'fue', 'va', 'hasta', 'ahora', 'hoy', 'total', 'pasado', 'anterior'])

/** Temas encontrados en el texto, en el orden en que aparecen (sin repetir). */
export function detectIntents(text: string): string[] {
  const t = normalize(text)
  const found: { id: string; at: number }[] = []
  for (const it of INTENTS) {
    const m = it.re.exec(t)
    if (m) found.push({ id: it.id, at: m.index })
  }
  let ids = found.sort((a, b) => a.at - b.at).map((f) => f.id)
  // Temas más específicos tapan a los generales que dicen lo mismo.
  const drop = (gen: string, ...specific: string[]) => {
    if (specific.some((s) => ids.includes(s))) ids = ids.filter((i) => i !== gen)
  }
  drop('deudas', 'deuda_o_ahorro', 'cuando_libre')
  drop('cuanto_ahorrar', 'deuda_o_ahorro', 'recortar', 'metas', 'fondo')
  drop('metas', 'fondo')
  drop('disponible', 'afford')
  drop('donde_gasto', 'spend_on')
  drop('presupuesto', 'spend_on', 'donde_gasto')
  drop('invertir', 'cripto')
  drop('diferir', 'deudas')
  drop('ingreso', 'decimos')
  drop('como_voy', 'mes_pasado')
  if (ids.includes('spend_on') && ids.includes('mes_pasado')) ids = ids.filter((i) => i !== 'mes_pasado')
  // Un número solo ("500") es "¿me alcanza?".
  if (ids.length === 0 && extractAmount(text) !== null && /^\$?\s?[\d.,]+\s*(mil|k|dolares|usd)?\??$/.test(t)) ids = ['afford']
  if (ids.length > 1) ids = ids.filter((i) => i !== 'saludo' && i !== 'gracias')
  return ids
}

/** Lo que va después de "gasté en …" : "comida", "uber", "el supermaxi". */
function spendTerm(text: string): string {
  const t = normalize(text).replace(/[?!.]/g, ' ')
  const m = /\b(?:en|de|con|para)\s+([a-z0-9ñ][a-z0-9ñ .&'-]{1,40})$/.exec(t) ?? /\b(?:gaste|gastado|gasto|llevo|pague)\s+(?:en\s+)?([a-z0-9ñ][a-z0-9ñ .&'-]{1,40})$/.exec(t)
  if (!m) return ''
  return m[1]
    .split(' ')
    .filter((w) => w && !STOP.has(w))
    .join(' ')
    .trim()
}

const CATEGORY_WORDS: { re: RegExp; cat: Category }[] = [
  { re: /^(gustos?|antojos?|salidas?|diversion)$/, cat: 'gusto' },
  { re: /^(necesidad(es)?|basicos?|lo basico)$/, cat: 'necesidad' },
  { re: /^(deudas?|ahorros?|deudas? y ahorros?)$/, cat: 'deuda_ahorro' },
]

const SYNONYMS: Record<string, string[]> = {
  comida: ['comida', 'restaurante', 'almuerzo', 'cena', 'desayuno', 'kfc', 'mcdonald', 'pizza', 'burger', 'cafe', 'pedidosya', 'rappi', 'uber eats', 'menestra', 'pollo', 'sushi', 'comer'],
  supermercado: ['supermaxi', 'megamaxi', 'mi comisariato', 'tia', 'aki', 'gran aki', 'coral', 'santa maria', 'supermercado', 'despensa', 'compras'],
  transporte: ['uber', 'didi', 'cabify', 'indriver', 'taxi', 'bus', 'gasolina', 'combustible', 'primax', 'peaje', 'parqueadero', 'transporte', 'metro', 'pasaje'],
  salud: ['farmacia', 'fybeca', 'sana sana', 'cruz azul', 'medico', 'doctor', 'clinica', 'hospital', 'medicina', 'seguro medico', 'dentista'],
  ropa: ['ropa', 'zapatos', 'zara', 'h&m', 'de prati', 'etafashion', 'rm', 'pycca'],
  servicios: ['luz', 'agua', 'internet', 'celular', 'plan', 'netflix', 'spotify', 'claro', 'movistar', 'cnt', 'netlife', 'disney', 'hbo', 'youtube', 'icloud', 'amazon prime'],
  casa: ['arriendo', 'alquiler', 'renta', 'condominio', 'alicuota', 'casa', 'hipoteca'],
}
SYNONYMS.uber = ['uber']
SYNONYMS.salidas = ['bar', 'discoteca', 'cine', 'cinemark', 'supercines', 'salida', 'fiesta', 'concierto']

function matchesTerm(e: BrainExpense, words: string[]): boolean {
  const hay = normalize([e.concept, e.detail?.counterparty, e.detail?.place].filter(Boolean).join(' '))
  return words.some((w) => (w.length <= 3 ? new RegExp(`\\b${w}\\b`).test(hay) : hay.includes(w)))
}

function spendOn(text: string, ctx: BrainContext): BrainAnswer {
  const prev = /\b(mes pasado|mes anterior)\b/.test(normalize(text))
  const list = prev ? ctx.prevExpenses : ctx.expenses
  const when = prev ? 'el mes pasado' : 'este mes'
  const term = spendTerm(text)
  if (!term) return answer('donde_gasto', ctx)
  const cat = CATEGORY_WORDS.find((c) => c.re.test(term))?.cat
  let found: BrainExpense[]
  let label: string
  if (cat) {
    found = list.filter((e) => e.category === cat)
    label = CATEGORY_LABEL[cat].toLowerCase()
  } else {
    const key = Object.keys(SYNONYMS).find((k) => term === k || term === `${k}s` || SYNONYMS[k].includes(term))
    const words = key ? [...new Set([...SYNONYMS[key], term])] : [term]
    found = list.filter((e) => matchesTerm(e, words))
    label = key ? term : term.replace(/(^|\s)\S/g, (c) => c.toUpperCase())
  }
  if (found.length === 0) {
    return { text: `No encuentro gastos de “${label}” ${when}. Busco por el concepto con que los registraste; prueba con otra palabra (por ejemplo el nombre del local).`, go: { label: 'Buscar en Gastos', tab: 'gastos' } }
  }
  const total = found.reduce((a, e) => a + e.amountCents, 0)
  const big = [...found].sort((a, b) => b.amountCents - a.amountCents)[0]
  const share = ctx.summary.spentCents > 0 && !prev ? ` Es el ${formatPercent(total / ctx.summary.spentCents)} de lo que llevas gastado.` : ''
  return {
    text: `En ${label} gastaste ${formatMoney(total)} ${when} (${plural(found.length, 'gasto', 'gastos')}).${found.length > 1 ? ` El más grande: ${big.concept}, ${formatMoney(big.amountCents)}.` : ''}${share}`,
    go: { label: 'Ver mis gastos', tab: 'gastos' },
  }
}

function sumBy(list: BrainExpense[]): number {
  return list.reduce((a, e) => a + e.amountCents, 0)
}

function compareMonths(ctx: BrainContext): BrainAnswer {
  // Se compara hasta el mismo día del mes, para que sea justo.
  const day = ctx.today.slice(8, 10)
  const now = sumBy(ctx.expenses.filter((e) => e.date <= ctx.today))
  const before = sumBy(ctx.prevExpenses.filter((e) => e.date.slice(8, 10) <= day))
  if (ctx.prevExpenses.length === 0) return { text: 'No tengo gastos del mes pasado para comparar.' }
  const diff = now - before
  const byCat = CATEGORIES.map((c) => ({
    c,
    d: sumBy(ctx.expenses.filter((e) => e.category === c && e.date <= ctx.today)) - sumBy(ctx.prevExpenses.filter((e) => e.category === c && e.date.slice(8, 10) <= day)),
  })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0]
  const detail = byCat && byCat.d !== 0 ? ` La mayor diferencia está en ${CATEGORY_LABEL[byCat.c].toLowerCase()} (${byCat.d > 0 ? '+' : '−'}${formatMoney(Math.abs(byCat.d))}).` : ''
  if (diff === 0) return { verdict: 'si', text: `Vas igual que el mes pasado a esta misma fecha: ${formatMoney(now)}.${detail}` }
  return {
    verdict: diff > 0 ? 'cuidado' : 'si',
    text: `A esta misma fecha llevas ${formatMoney(now)}, ${diff > 0 ? 'más' : 'menos'} que el mes pasado (${formatMoney(before)}): ${diff > 0 ? '+' : '−'}${formatMoney(Math.abs(diff))}.${detail}`,
    go: { label: 'Ver mis reportes', tab: 'inicio', sub: 'reportes' },
  }
}

function available(ctx: BrainContext): BrainAnswer {
  const s = ctx.summary
  if (s.netCents <= 0) return { text: 'Todavía no tengo tu ingreso de este mes. Agrégalo en Plan → Ingresos y te digo cuánto te queda.', go: { label: 'Poner mi ingreso', tab: 'plan', sub: 'ingresos' } }
  if (s.availableCents <= 0) return { verdict: 'no', text: `Ya no te queda disponible este mes: vas ${formatMoney(-s.availableCents)} por encima de tu ingreso. Hasta fin de mes, solo lo necesario.` }
  const perDay = ctx.daysLeft > 0 ? Math.floor(s.availableCents / ctx.daysLeft) : s.availableCents
  return {
    verdict: 'si',
    text: `Te quedan ${formatMoney(s.availableCents)} este mes. Para no pasarte, gasta hasta ${formatMoney(perDay)} al día (${ctx.daysLeft === 1 ? 'queda 1 día' : `quedan ${ctx.daysLeft} días`}).`,
  }
}

function debtsInfo(ctx: BrainContext): BrainAnswer {
  const list = ctx.debts.filter((d) => d.balanceCents > 0)
  if (list.length === 0) return { verdict: 'si', text: 'No tienes deudas registradas. Si tienes alguna (tarjeta, préstamo), agrégala en Deudas y te digo cuál pagar primero.', go: { label: 'Ir a Deudas', tab: 'deudas' } }
  const total = list.reduce((a, d) => a + d.balanceCents, 0)
  const first = [...list].sort((a, b) => b.annualRatePct - a.annualRatePct)[0]
  const free = ctx.freedomText ? ` Con tus pagos actuales quedas libre en ${ctx.freedomText}.` : ''
  return {
    text: `Debes ${formatMoney(total)} en ${plural(list.length, 'deuda', 'deudas')}. Paga el mínimo en todas y todo lo extra a ${first.creditor}, que es la que más interés te cobra (${String(first.annualRatePct).replace('.', ',')} % al año).${free}`,
    go: { label: 'Ver mi plan de deudas', tab: 'deudas', sub: 'plan' },
  }
}

function fundInfo(ctx: BrainContext): BrainAnswer {
  const d = ctx.diagnosis
  const target = d.emergencyTargetCents
  const saved = ctx.emergencySavedCents
  if (target <= 0) return { text: 'El fondo de emergencia es dinero aparte para imprevistos (perder el trabajo, una enfermedad). Lo ideal: entre 3 y 6 meses de tus gastos esenciales.', go: { label: 'Ver mi fondo', tab: 'plan', sub: 'fondo' } }
  if (saved >= target) return { verdict: 'si', text: `Tu fondo de emergencia está completo: ${formatMoney(saved)} (${d.recommendedEmergencyMonths} meses de gastos esenciales). Ahora puedes enfocarte en metas o invertir.`, go: { label: 'Ver mi fondo', tab: 'plan', sub: 'fondo' } }
  const missing = target - saved
  const months = d.suggestedSavingCents > 0 ? Math.ceil(missing / d.suggestedSavingCents) : null
  return {
    verdict: d.emergencyCoverageMonths < 1 ? 'cuidado' : undefined,
    text: `Llevas ${formatMoney(saved)} de ${formatMoney(target)} (${d.emergencyCoverageMonths.toFixed(1).replace('.', ',')} de ${d.recommendedEmergencyMonths} meses). Te faltan ${formatMoney(missing)}${months ? `: apartando ${formatMoney(d.suggestedSavingCents)} al mes, lo completas en ${plural(months, 'mes', 'meses')}` : ''}. Guárdalo en una cuenta aparte que no uses.`,
    go: { label: 'Ver mi fondo', tab: 'plan', sub: 'fondo' },
  }
}

function goalsInfo(ctx: BrainContext): BrainAnswer {
  if (ctx.goals.length === 0) return { text: 'Todavía no tienes metas. Crea una (un viaje, un carro, estudios) y te digo cuánto apartar cada mes para llegar a tiempo.', go: { label: 'Crear una meta', tab: 'plan', sub: 'metas' } }
  const parts = ctx.goals.slice(0, 4).map((g) => {
    const p = goalProgress(g, ctx.today)
    if (p.done) return `“${g.name}” ya está lista`
    const pace = p.late ? ', ya pasó la fecha' : p.monthlyNeededCents ? `, aparta ${formatMoney(p.monthlyNeededCents)} al mes` : ''
    return `“${g.name}” va en ${formatPercent(p.ratio)} (faltan ${formatMoney(p.remainingCents)}${pace})`
  })
  return { text: `${parts.join('; ')}.`, go: { label: 'Ver mis metas', tab: 'plan', sub: 'metas' } }
}

function investInfo(ctx: BrainContext): BrainAnswer {
  const r = ctx.invest
  const go: Go = { label: 'Abrir el agente de inversión', tab: 'plan', sub: 'invertir' }
  if (!r) return { text: 'Para invertir, primero: sin deudas caras, con fondo de emergencia y con un sobrante fijo al mes. El agente de inversión revisa todo eso y el mercado.', go }
  const verdict = r.verdict === 'invierte' ? 'si' : r.verdict === 'espera' ? 'cuidado' : 'no'
  const amount = r.verdict === 'invierte' && r.monthlyCents > 0 ? ` Podrías invertir hasta ${formatMoney(r.monthlyCents)} al mes.` : ''
  return { verdict, text: `${r.headline}. ${r.summary}${amount}`, go }
}

function installmentsInfo(ctx: BrainContext): BrainAnswer {
  const active = ctx.installments.filter((i) => i.remainingCount > 0)
  const general = 'Antes de diferir, mira el costo total: con intereses pagas más que el precio. Si es una compra del día a día (comida, gasolina), mejor no la difieras.'
  if (active.length === 0) return { text: `No tienes compras diferidas registradas. ${general}`, go: { label: 'Simular un diferido', tab: 'deudas', sub: 'diferidos' } }
  const month = active.reduce((a, i) => a + i.thisMonthCents, 0)
  const rest = active.reduce((a, i) => a + i.remainingCents, 0)
  const pct = ctx.summary.netCents > 0 ? month / ctx.summary.netCents : 0
  const level = pct > 0.2 ? 'no' : pct > 0.1 ? 'cuidado' : 'si'
  return {
    verdict: level,
    text: `Tienes ${plural(active.length, 'compra diferida', 'compras diferidas')}: este mes pagas ${formatMoney(month)} en cuotas${ctx.summary.netCents > 0 ? ` (${formatPercent(pct)} de tu ingreso)` : ''} y te faltan ${formatMoney(rest)} en total. ${level === 'si' ? 'Está en un nivel sano (hasta 10 %).' : level === 'cuidado' ? 'Cuidado: pasa del 10 %. No difieras nada nuevo por ahora.' : 'Es demasiado: más del 20 % de tu ingreso se va en cuotas. No difieras nada más.'}`,
    go: { label: 'Ver mis diferidos', tab: 'deudas', sub: 'diferidos' },
  }
}

function incomeInfo(ctx: BrainContext): BrainAnswer {
  const s = ctx.summary
  if (s.netCents <= 0) return { text: 'No tengo tu ingreso de este mes. Ponlo en Plan → Ingresos (sueldo y descuentos como el IESS).', go: { label: 'Poner mi ingreso', tab: 'plan', sub: 'ingresos' } }
  const ded = ctx.deductionsCents > 0 ? ` Ganas ${formatMoney(ctx.grossCents)} y te descuentan ${formatMoney(ctx.deductionsCents)} (IESS y otros).` : ''
  return { text: `Este mes te entran ${formatMoney(s.netCents)} netos.${ded} Con eso se arma todo tu presupuesto.`, go: { label: 'Ver mis ingresos', tab: 'plan', sub: 'ingresos' } }
}

function budgetInfo(ctx: BrainContext): BrainAnswer {
  const s = ctx.summary
  const parts = s.budgets.map((b) => `${CATEGORY_LABEL[b.category].toLowerCase()} ${formatMoney(b.spentCents)} de ${formatMoney(b.targetCents)}${b.over ? ' (te pasaste)' : ''}`)
  const over = s.budgets.some((b) => b.over)
  return {
    verdict: s.netCents <= 0 ? undefined : over ? 'cuidado' : 'si',
    text: `Tu regla reparte el ingreso en necesidades, gustos y deudas/ahorro. ${s.netCents > 0 ? `Este mes vas así: ${parts.join(', ')}.` : 'Pon tu ingreso para ver cuánto te toca en cada una.'}`,
    go: { label: 'Editar mi presupuesto', tab: 'plan', sub: 'presupuesto' },
  }
}

const DECIMOS =
  'En Ecuador: el décimo tercero es la doceava parte de lo que ganaste en el año y se paga hasta el 20 de diciembre; el décimo cuarto es un salario básico y se paga en marzo (Costa y Galápagos) o en agosto (Sierra y Amazonía); los fondos de reserva (8,33 % del sueldo) se ganan desde el segundo año de trabajo. Mi consejo: úsalos para cancelar deudas caras o completar tu fondo de emergencia, no para gastos del mes.'

const APP_HELP =
  'Para registrar un gasto: Inicio → “Agregar gasto” o Gastos → “Agregar”. Para traer tus movimientos del banco: Ajustes → Importar de Gmail. Para cuadrar con el banco: Gastos → Conciliar con el banco (subes el PDF del estado de cuenta). Respaldo y Excel: Ajustes → Respaldo.'

function help(ctx: BrainContext): BrainAnswer {
  return {
    text: `${ctx.name ? `${ctx.name}, p` : 'P'}uedes preguntarme con tus palabras, varias cosas a la vez. Por ejemplo: cómo vas, cuánto gastaste en algo, si te alcanza para una compra, deudas, ahorro, fondo de emergencia, metas, diferidos, invertir, décimos o cómo usar la app.`,
  }
}

function respond(id: string, text: string, ctx: BrainContext): BrainAnswer {
  switch (id) {
    case 'saludo':
      return { text: `¡Hola${ctx.name ? `, ${ctx.name}` : ''}! ¿Qué quieres saber de tu dinero? Puedes preguntarme varias cosas a la vez.` }
    case 'gracias':
      return { text: 'De nada. Aquí estoy cuando quieras preguntarme algo más.' }
    case 'ayuda':
      return help(ctx)
    case 'afford': {
      const amount = extractAmount(text)
      if (amount === null) return { text: '¿Cuánto cuesta? Escríbeme el precio, por ejemplo: “¿me alcanza para algo de $250?”' }
      const a = canAfford(amount, ctx)
      return { ...a, text: `Para algo de ${formatMoney(amount)}: ${a.text.charAt(0).toLowerCase()}${a.text.slice(1)}` }
    }
    case 'spend_on':
      return spendOn(text, ctx)
    case 'mes_pasado':
      return compareMonths(ctx)
    case 'disponible':
      return available(ctx)
    case 'como_voy':
      return { ...answer('como_voy', ctx), go: { label: 'Ver mis reportes', tab: 'inicio', sub: 'reportes' } }
    case 'deuda_o_ahorro':
      return answer('deuda_o_ahorro', ctx)
    case 'cuando_libre':
      return { ...answer('cuando_libre', ctx), go: { label: 'Ver mi plan de deudas', tab: 'deudas', sub: 'plan' } }
    case 'deudas':
      return debtsInfo(ctx)
    case 'cuanto_ahorrar':
      return answer('cuanto_ahorrar', ctx)
    case 'fondo':
      return fundInfo(ctx)
    case 'metas':
      return goalsInfo(ctx)
    case 'invertir':
      return investInfo(ctx)
    case 'cripto':
      return {
        verdict: 'cuidado',
        text: 'Las criptomonedas y el trading suben y bajan muchísimo: puedes perder la mitad en semanas. Si igual quieres probar, que sea máximo el 5 % de lo que inviertes, solo después de tener tu fondo de emergencia y sin deudas caras. Nunca por recomendación de alguien que “te lo maneja”.',
        go: { label: 'Abrir el agente de inversión', tab: 'plan', sub: 'invertir' },
      }
    case 'estafa':
      return { verdict: 'no', text: `Señales de estafa: ${SCAM_CHECKS.slice(0, 4).map((s) => s.replace(/\.$/, '').toLowerCase()).join('; ')}. Si ves una de estas, no pongas dinero.` }
    case 'diferir':
      return installmentsInfo(ctx)
    case 'donde_gasto':
      return answer('donde_gasto', ctx)
    case 'recortar':
      return answer('recortar', ctx)
    case 'ingreso':
      return incomeInfo(ctx)
    case 'presupuesto':
      return budgetInfo(ctx)
    case 'decimos':
      return { text: DECIMOS }
    case 'app':
      return { text: APP_HELP }
    default:
      return help(ctx)
  }
}

/** Partes de la pregunta para cada tema: el texto de esa oración, para buscar montos y palabras. */
function segments(text: string): string[] {
  return text
    .split(/[?¿!\n;]+|\.\s+|\s+(?:y tambien|tambien|ademas|y otra cosa|otra pregunta)\s+/i)
    .map((s) => s.trim())
    .filter(Boolean)
}

const MAX_ANSWERS = 5

/** Responde una pregunta (o varias en un mismo mensaje). */
export function reply(text: string, ctx: BrainContext): BrainAnswer[] {
  const clean = text.trim()
  if (!clean) return []
  const out: BrainAnswer[] = []
  const seen = new Set<string>()
  // Cada oración por separado, para que "cuánto gasté en uber y me alcanza para $300" use la parte correcta.
  for (const seg of segments(clean)) {
    for (const id of detectIntents(seg)) {
      if (seen.has(id) || out.length >= MAX_ANSWERS) continue
      seen.add(id)
      out.push(respond(id, segmentFor(id, seg), ctx))
    }
  }
  if (out.length === 0) {
    return [
      {
        text: `No estoy seguro de haberte entendido. Pregúntame de tu dinero con otras palabras, por ejemplo: “¿cómo voy este mes?”, “¿cuánto gasté en comida?”, “¿me alcanza para $300?” o “¿pago deudas o ahorro?”.`,
      },
    ]
  }
  return out
}

/** Si una oración tiene dos temas unidos con "y", cada uno se queda con su pedazo. */
function segmentFor(id: string, seg: string): string {
  if (id !== 'spend_on' && id !== 'afford') return seg
  const parts = seg.split(/\s+y\s+/)
  if (parts.length === 1) return seg
  const want = id === 'spend_on' ? /(gast|pague|llevo|se me)/ : /(alcanza|comprar|compro|\$|\d)/
  return parts.find((p) => want.test(normalize(p))) ?? seg
}
