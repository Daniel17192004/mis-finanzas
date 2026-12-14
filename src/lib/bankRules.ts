/**
 * Reglas de tarjetas y diferidos en Ecuador que la app muestra y usa en sus avisos.
 * Revisar y actualizar cada cierto tiempo (el Banco Central cambia las tasas máximas).
 * Fuentes: BCE (tasa máxima de consumo), Diners Club Ecuador (tipos de crédito),
 * Resolución JPRFM-2026-048-T (norma de tarjetas, noviembre 2026), Asobanca.
 */
export const RULES_UPDATED = 'diciembre 2026'

/** Tasa efectiva máxima del segmento consumo (incluye tarjetas), BCE, junio 2026. */
export const MAX_CONSUMER_RATE_PCT = 16.77

export const CARD_RULES: { title: string; text: string }[] = [
  {
    title: 'Tope de interés',
    text: 'El Banco Central fija la tasa máxima para consumo (incluye tarjetas): 16,77 % anual en 2026. Ningún diferido con intereses debería pasar de ahí.',
  },
  {
    title: 'Sin intereses vs. con intereses',
    text: 'Lo usual es diferir sin intereses hasta 12 meses y con intereses hasta 24 meses, pero depende del banco y del comercio. Pregunta siempre antes de pasar la tarjeta.',
  },
  {
    title: 'Mismo precio con tarjeta',
    text: 'La nueva norma de tarjetas (noviembre 2026) dice que el precio con tarjeta debe ser el mismo que al contado. Si te cobran recargo, puedes reclamar.',
  },
  {
    title: 'Nada de intereses sobre intereses',
    text: 'No te pueden cobrar intereses sobre intereses, y el interés de mora solo se cobra sobre el capital vencido del pago mínimo.',
  },
  {
    title: 'El pago mínimo sale caro',
    text: 'Si pagas solo el mínimo (cerca del 10 % del saldo), lo que queda genera intereses. Paga el total de tu estado de cuenta siempre que puedas.',
  },
  {
    title: 'En qué orden se aplica tu pago',
    text: 'Primero impuestos, seguro de desgravamen, mora e intereses; luego las cuotas diferidas, el saldo rotativo y al final los consumos corrientes.',
  },
]

/** Plazos que se ofrecen con más frecuencia al diferir. */
export const COMMON_TERMS = [3, 6, 9, 12, 18, 24]
