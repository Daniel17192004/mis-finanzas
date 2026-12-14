import { CATEGORIES, CATEGORY_SINGULAR, type Category } from '../lib/types'

/** Colores por categoría: azul necesidades, naranja gustos, verde deudas y ahorro. */
export const CAT_STYLE: Record<Category, { bar: string; text: string; soft: string; dot: string; hex: string }> = {
  necesidad: {
    bar: 'bg-need',
    text: 'text-need dark:text-blue-400',
    soft: 'bg-need-soft text-blue-800 dark:bg-blue-500/15 dark:text-blue-300',
    dot: 'bg-need',
    hex: '#2563eb',
  },
  gusto: {
    bar: 'bg-want',
    text: 'text-want dark:text-orange-400',
    soft: 'bg-want-soft text-orange-800 dark:bg-orange-500/15 dark:text-orange-300',
    dot: 'bg-want',
    hex: '#ea580c',
  },
  deuda_ahorro: {
    bar: 'bg-save',
    text: 'text-save dark:text-green-400',
    soft: 'bg-save-soft text-green-800 dark:bg-green-500/15 dark:text-green-300',
    dot: 'bg-save',
    hex: '#16a34a',
  },
}

const CATEGORY_ACTIVE: Record<Category, string> = {
  necesidad: 'bg-need text-white ring-need',
  gusto: 'bg-want text-white ring-want',
  deuda_ahorro: 'bg-save text-white ring-save',
}

export const categoryOptions = CATEGORIES.map((c) => ({ value: c, label: CATEGORY_SINGULAR[c], activeClass: CATEGORY_ACTIVE[c] }))
