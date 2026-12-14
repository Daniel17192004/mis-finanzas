import { CATEGORIES, CATEGORY_SINGULAR, type Category } from '../lib/types'

/**
 * Colores por categoría (cambian solos entre modo claro y oscuro):
 * necesidades en negro grafito, gustos en borgoña, deudas y ahorro en verde olivo.
 */
export const CAT_STYLE: Record<Category, { bar: string; text: string; soft: string; dot: string; fill: string }> = {
  necesidad: { bar: 'bg-need', text: 'text-need-ink', soft: 'bg-need-soft text-need-ink', dot: 'bg-need', fill: 'var(--need)' },
  gusto: { bar: 'bg-want', text: 'text-want-ink', soft: 'bg-want-soft text-want-ink', dot: 'bg-want', fill: 'var(--want)' },
  deuda_ahorro: { bar: 'bg-save', text: 'text-save-ink', soft: 'bg-save-soft text-save-ink', dot: 'bg-save', fill: 'var(--save)' },
}

const CATEGORY_ACTIVE: Record<Category, string> = {
  necesidad: 'bg-need text-bg ring-need',
  gusto: 'bg-want text-white ring-want dark:text-bg',
  deuda_ahorro: 'bg-save text-white ring-save dark:text-bg',
}

export const categoryOptions = CATEGORIES.map((c) => ({ value: c, label: CATEGORY_SINGULAR[c], activeClass: CATEGORY_ACTIVE[c] }))
