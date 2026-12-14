import { useEffect, useId, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Hoja inferior (modal) pensada para usar con una mano. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const titleId = useId()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  // Se dibuja en <body> para que ninguna animación del contenedor lo recorte.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center lg:p-6" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" aria-label="Cerrar" className="animate-fade absolute inset-0 bg-[#0c0c0b]/55 backdrop-blur-[2px]" onClick={onClose} />
      <div className="animate-sheet relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-[28px] bg-surface lg:max-h-[85dvh] lg:rounded-[28px] shadow-2xl ring-1 ring-line">
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line lg:hidden" />
        <div className="flex items-center justify-between px-6 pt-3 pb-1">
          <h2 id={titleId} className="text-xl font-extrabold tracking-tight">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full bg-subtle text-xl text-muted active:bg-line"
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>
        <div className="overflow-y-auto px-6 pt-3 pb-[max(env(safe-area-inset-bottom),1.5rem)]">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
