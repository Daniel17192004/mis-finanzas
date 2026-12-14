import { useState, type ReactNode } from 'react'
import { detectInstallContext, type InstallContext } from '../lib/install'
import { Sheet } from './Sheet'
import { Button } from './ui'

const DISMISS_KEY = 'mf-install-dismissed'

function getContext(): InstallContext {
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  return detectInstallContext(navigator.userAgent, standalone, navigator.maxTouchPoints)
}

const ShareGlyph = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 3v12M8 7l4-4 4 4" />
    <path d="M7 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1" />
  </svg>
)
const PlusSquare = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
    <path d="M12 8v8M8 12h8" />
  </svg>
)
const Dots = () => <span className="text-base leading-none font-extrabold tracking-widest">•••</span>

function Key({ children }: { children: ReactNode }) {
  return <span className="mx-0.5 inline-flex items-center gap-1 rounded-lg bg-surface px-2 py-0.5 align-middle font-bold text-accent ring-1 ring-line">{children}</span>
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="space-y-4">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3.5">
          <span className="num flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-extrabold text-on-primary">{i + 1}</span>
          <div className="pt-1 text-[15px] leading-relaxed text-ink">{it}</div>
        </li>
      ))}
    </ol>
  )
}

export function InstallSteps({ context }: { context: InstallContext }) {
  if (context === 'ios-otro') {
    return (
      <Steps
        items={[
          <>Este navegador no permite agregar apps al inicio. Toca el menú (<Key><Dots /></Key> o <Key><ShareGlyph /></Key>) y elige <b>“Abrir en Safari”</b>.</>,
          <>Si no aparece esa opción, copia el link, abre <b>Safari</b> y pégalo arriba en la barra de direcciones.</>,
          <>Ya en Safari, vuelve a ver estas instrucciones: te saldrán solas.</>,
        ]}
      />
    )
  }
  if (context === 'android') {
    return (
      <Steps
        items={[
          <>En Chrome, toca el menú <Key>⋮</Key> arriba a la derecha.</>,
          <>Toca <b>“Instalar app”</b> o <b>“Agregar a pantalla principal”</b>.</>,
          <>Confirma con <b>“Instalar”</b>. Ábrela desde el ícono <b>Finanzas</b>.</>,
        ]}
      />
    )
  }
  if (context === 'escritorio') {
    return <p className="text-[15px] text-ink-2">Para usarla como app, abre este link en tu iPhone con Safari y sigue los pasos que aparecen.</p>
  }
  return (
    <Steps
      items={[
        <>Toca el botón <b>Compartir</b> <Key><ShareGlyph /></Key> en la barra de Safari. Si no lo ves, toca primero <Key><Dots /></Key> y luego <b>Compartir</b>.</>,
        <>Desliza hacia abajo y toca <Key><PlusSquare /> Agregar a inicio</Key>.</>,
        <>Si aparece <b>“Abrir como app web”</b>, déjalo activado. Toca <b>“Agregar”</b> arriba a la derecha.</>,
        <>Listo: busca el ícono <b>Finanzas</b> en tu pantalla de inicio y ábrela siempre desde ahí.</>,
      ]}
    />
  )
}

/** Aviso con el paso a paso para agregar la app a la pantalla de inicio (solo si se abrió en el navegador). */
export function InstallBanner({ compact = false }: { compact?: boolean }) {
  const [context] = useState(getContext)
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === '1')
  const [open, setOpen] = useState(!compact && context !== 'instalada' && context !== 'escritorio')
  if (context === 'instalada' || context === 'escritorio') return null
  if (compact && dismissed) return null

  const title = context === 'ios-otro' ? 'Ábrela en Safari' : 'Agrégala a tu pantalla de inicio'
  return (
    <>
      <div className={`flex items-center gap-3 rounded-2xl bg-accent-soft text-accent-ink ring-1 ring-accent/20 ${compact ? 'px-3 py-2.5' : 'p-4'}`}>
        <span className={`flex shrink-0 items-center justify-center rounded-xl bg-accent text-white dark:text-bg ${compact ? 'h-8 w-8' : 'h-10 w-10'}`}>
          <PlusSquare />
        </span>
        <div className="min-w-0 flex-1">
          <p className={`font-bold ${compact ? 'text-sm leading-tight' : ''}`}>{compact ? (context === 'ios-otro' ? 'Ábrela en Safari' : 'Instálala en tu inicio') : title}</p>
          {!compact && <p className="text-sm opacity-80">Se abre como una app, a pantalla completa.</p>}
        </div>
        <button type="button" onClick={() => setOpen(true)} className="rounded-xl bg-accent px-3 py-1.5 text-sm font-bold text-white active:scale-95 dark:text-bg">
          Ver cómo
        </button>
        {compact && (
          <button
            type="button"
            aria-label="Ocultar aviso"
            onClick={() => {
              localStorage.setItem(DISMISS_KEY, '1')
              setDismissed(true)
            }}
            className="-mr-1 h-8 w-8 shrink-0 rounded-full text-lg opacity-60 active:bg-black/5"
          >
            ×
          </button>
        )}
      </div>
      {open && (
        <Sheet title={title} onClose={() => setOpen(false)}>
          <p className="mb-5 text-[15px] text-muted">
            {context === 'ios-otro' ? 'Para instalarla necesitas abrir el link en Safari.' : 'Así la tendrás como una app más de tu iPhone, a pantalla completa y con Face ID.'}
          </p>
          <InstallSteps context={context} />
          <Button className="mt-6 w-full" onClick={() => setOpen(false)}>
            Entendido
          </Button>
        </Sheet>
      )}
    </>
  )
}
