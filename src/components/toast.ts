export type ToastTone = 'success' | 'error' | 'info'
export interface ToastItem {
  id: number
  message: string
  tone: ToastTone
}

let items: ToastItem[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function showToast(message: string, tone: ToastTone = 'success'): void {
  const id = nextId++
  // Solo el aviso más reciente: evita que se apilen y tapen la pantalla.
  items = [{ id, message, tone }]
  emit()
  setTimeout(() => {
    items = items.filter((t) => t.id !== id)
    emit()
  }, tone === 'error' ? 4500 : 2500)
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const getToasts = (): ToastItem[] => items

/** Muestra el error al usuario en español. */
export function toastError(err: unknown): void {
  const msg = err instanceof Error && err.message ? err.message : 'Ocurrió un error. Inténtalo de nuevo.'
  showToast(msg, 'error')
}
