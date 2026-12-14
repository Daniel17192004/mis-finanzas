import { useSyncExternalStore } from 'react'
import { getToasts, subscribeToasts } from './toast'
import { AlertOctagon, CheckCircle, InfoCircle } from './icons'

export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, getToasts)
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 px-4 pt-safe">
      {toasts.map((t) => {
        const Icon = t.tone === 'error' ? AlertOctagon : t.tone === 'info' ? InfoCircle : CheckCircle
        return (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={`animate-rise pointer-events-auto mt-2 flex max-w-md items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-semibold shadow-2xl ${
              t.tone === 'error' ? 'bg-wine text-white dark:text-bg' : 'bg-primary text-on-primary'
            }`}
          >
            <Icon width={18} height={18} className={t.tone === 'success' ? 'text-[#a9ba6c] dark:text-accent-strong' : ''} />
            {t.message}
          </div>
        )
      })}
    </div>
  )
}
