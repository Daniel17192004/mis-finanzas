/**
 * Datos del mercado que usa el agente de inversión. Se actualizan a mano
 * (skill "actualizar-mercado" en .claude/skills). Si pasan más de 60 días,
 * el agente avisa que están desactualizados y no da señal de "invertir".
 */
export interface MarketSnapshot {
  /** Fecha de corte "AAAA-MM-DD". */
  asOf: string
  ecuador: {
    /** Tasa pasiva referencial del BCE (% anual). */
    passiveRatePct: number
    /** Póliza / plazo fijo corto (30–60 días) y largo (361 días o más), % anual promedio. */
    shortDepositPct: number
    longDepositPct: number
    /** Inflación anual (INEC). */
    inflationPct: number
    /** Riesgo país (EMBI, puntos básicos) actual y anterior, para ver la tendencia. */
    countryRisk: number
    countryRiskPrev: number
    /** Seguro de depósitos COSEDE por persona y por entidad (bancos). */
    depositInsuranceUsd: number
  }
  world: {
    /** Tasa de la Reserva Federal de EE.UU. (tope del rango) y hacia dónde va. */
    fedRatePct: number
    fedTrend: 'sube' | 'baja' | 'estable'
    /** Inflación anual de EE.UU. */
    usInflationPct: number
    /** Bonos del Tesoro de EE.UU. a 1 y 10 años. */
    treasury1yPct: number
    treasury10yPct: number
    /** Bolsa de EE.UU. (S&P 500): cuánto está por debajo de su máximo y rendimiento del año. */
    sp500FromHighPct: number
    sp500YtdPct: number
    /** Valuación: P/E futuro y su promedio histórico aproximado. */
    sp500ForwardPe: number
  }
  sources: { label: string; url: string }[]
}

export const MARKET: MarketSnapshot = {
  asOf: '2026-12-14',
  ecuador: {
    passiveRatePct: 4.83,
    shortDepositPct: 3.96,
    longDepositPct: 6.19,
    inflationPct: 2.0,
    countryRisk: 571,
    countryRiskPrev: 644,
    depositInsuranceUsd: 32000,
  },
  world: {
    fedRatePct: 4.25,
    fedTrend: 'sube',
    usInflationPct: 3.7,
    treasury1yPct: 4.69,
    treasury10yPct: 4.86,
    sp500FromHighPct: -9.6,
    sp500YtdPct: 3.2,
    sp500ForwardPe: 17.7,
  },
  sources: [
    { label: 'Banco Central del Ecuador: tasas de interés', url: 'https://contenido.bce.fin.ec/documentos/Estadisticas/SectorMonFin/TasasInteres/Indice.htm' },
    { label: 'Plazo fijo por plazo (Doble Margen)', url: 'https://doblemargen.com/herramientas/plazo-fijo-ecuador/' },
    { label: 'Inflación Ecuador, noviembre 2026 (Primicias / INEC)', url: 'https://www.primicias.ec/economia/inflacion-anual-ecuador-noviembre-inec-combustibles-gasolina-alimentos-139387/' },
    { label: 'Riesgo país, 2 de diciembre de 2026 (El Telégrafo)', url: 'https://www.eltelegrafo.com.ec/noticias/nacionales/210/riesgo-pais-de-ecuador-baja-a-571-puntos-tras-las-elecciones-seccionales-de-2026' },
    { label: 'Seguro de depósitos COSEDE (Primicias)', url: 'https://www.primicias.ec/economia/que-seguro-cosede-bancos-cooperativas-liquidacion-quiebra-requisitos-121025/' },
    { label: 'Reserva Federal, 9 de diciembre de 2026 (Chase)', url: 'https://www.chase.com/personal/investments/learning-and-insights/article/december-2026-federal-reserve-raises-rates-25-basis-points' },
    { label: 'Inflación EE.UU., noviembre 2026 (CNBC)', url: 'https://www.cnbc.com/2026/12/10/cpi-inflation-report-november-2026.html' },
    { label: 'Bonos del Tesoro (Forbes)', url: 'https://www.forbes.com/advisor/investing/treasury-rates/' },
    { label: 'S&P 500 en 2026 (History of Market)', url: 'https://historyofmarket.com/sp500/performance/' },
    { label: 'Valuación S&P 500 (Kalkine)', url: 'https://kalkine.com/news/general-news/sp-500-forward-pe-of-177-times-sits-near-its-lowest-level-since-2023' },
  ],
}

/** Días entre dos fechas ISO. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000)
}

export interface InvestApp {
  name: string
  where: 'ecuador' | 'mundo'
  /** Qué es, desde cuánto y qué hace por ti. */
  what: string
  /** Lo que hay que saber antes (riesgos, costos). */
  careful: string
  /** Si invierte por ti (gestión profesional o aporte automático). */
  doesItForYou: boolean
  url?: string
}

/**
 * Apps que aceptan personas de Ecuador (revisado en diciembre de 2026). Olivo no recibe comisión de ninguna.
 * Fuentes: sitios de Fideval y Fiducia, Forbes Ecuador, BrokerChooser, Finantres, Rankia.
 */
export const INVEST_APPS: InvestApp[] = [
  {
    name: 'Investo (Fideval)',
    where: 'ecuador',
    what: 'Fondos de inversión desde $1 con tu cédula. Profesionales invierten el dinero por ti; puedes elegir entre varios fondos.',
    careful: 'Cada fondo tiene su propio mínimo, plazo y riesgo: lee su ficha técnica antes de entrar.',
    doesItForYou: true,
    url: 'https://investo.fideval.com/',
  },
  {
    name: 'MI FONDO (Fiducia)',
    where: 'ecuador',
    what: 'Fondo de inversión desde $25 al mes con aporte automático: ahorras e inviertes sin pensar.',
    careful: 'Revisa el plazo de permanencia y qué pasa si retiras antes.',
    doesItForYou: true,
    url: 'https://www.mifondo.ec/',
  },
  {
    name: 'Fondos de Anefi',
    where: 'ecuador',
    what: 'Fondos administrados que se pueden abrir desde unos $10 o $20 al mes, según Forbes Ecuador.',
    careful: 'Pide la ficha técnica y el reglamento del fondo antes de invertir.',
    doesItForYou: true,
  },
  {
    name: 'Interactive Brokers',
    where: 'mundo',
    what: 'Bróker internacional que acepta residentes de Ecuador. Puedes comprar fondos que siguen a todo el mercado (ETFs de índices) y programar compras automáticas cada mes.',
    careful: 'La app es más técnica. Tu dinero sube y baja con la bolsa. Revisa costos de transferencia desde Ecuador.',
    doesItForYou: false,
    url: 'https://www.interactivebrokers.com/',
  },
  {
    name: 'Hapi',
    where: 'mundo',
    what: 'App sencilla para comprar acciones y ETFs de EE.UU., pensada para Latinoamérica. Acepta residentes de Ecuador.',
    careful: 'Depositar desde Ecuador puede tener costo: calcúlalo antes. Tu dinero sube y baja con la bolsa.',
    doesItForYou: false,
  },
]
