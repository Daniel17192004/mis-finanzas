import { useSyncExternalStore } from 'react'
import { getToasts, subscribeToasts } from './toast'

export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, getToasts)
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 px-4 pt-safe">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.tone === 'error' ? 'alert' : 'status'}
          className={`animate-fade pointer-events-auto max-w-md rounded-xl px-4 py-3 text-sm font-semibold shadow-lg ${
            t.tone === 'error'
              ? 'bg-red-600 text-white'
              : t.tone === 'info'
                ? 'bg-slate-800 text-white'
                : 'bg-green-700 text-white'
          }`}
        >
          {t.message}
        </div>
      ))}
    </div>
  )
}
