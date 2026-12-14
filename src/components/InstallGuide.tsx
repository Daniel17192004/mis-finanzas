import { useEffect, useState, type ReactNode, type SVGProps } from 'react'
import { detectInstallContext, isDesktopContext, type InstallContext } from '../lib/install'
import { Sheet } from './Sheet'
import { Button } from './ui'
import { MenuRow } from './nav'

const DISMISS_KEY = 'mf-install-dismissed'

// Chrome y Edge avisan que la app se puede instalar: guardamos el aviso para ofrecer un botón "Instalar" directo.
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
let deferredPrompt: InstallPromptEvent | null = null
const promptListeners = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e as InstallPromptEvent
    promptListeners.forEach((f) => f())
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    promptListeners.forEach((f) => f())
  })
}
function useInstallPrompt() {
  const [ev, setEv] = useState(deferredPrompt)
  useEffect(() => {
    const f = () => setEv(deferredPrompt)
    promptListeners.add(f)
    return () => void promptListeners.delete(f)
  }, [])
  return ev
}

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
const InstallGlyph = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="4" width="18" height="13" rx="2" />
    <path d="M12 8v6M9.5 11.5 12 14l2.5-2.5M8 21h8" />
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
          <>Confirma con <b>“Instalar”</b>. Ábrela desde el ícono <b>Olivo</b>.</>,
        ]}
      />
    )
  }
  if (context === 'pc-chrome') {
    return (
      <Steps
        items={[
          <>Arriba, a la derecha de la barra de direcciones, haz clic en el ícono de <Key><InstallGlyph /> Instalar</Key>.</>,
          <>Si no lo ves: abre el menú <Key>⋮</Key> → <b>“Transmitir, guardar y compartir”</b> → <b>“Instalar Olivo”</b>.</>,
          <>Confirma con <b>“Instalar”</b>. Olivo se abre en su propia ventana.</>,
          <>Para tenerla a mano, haz clic derecho en su ícono y <b>“Anclar a la barra de tareas”</b> (Windows) o <b>“Mantener en el Dock”</b> (Mac).</>,
        ]}
      />
    )
  }
  if (context === 'pc-edge') {
    return (
      <Steps
        items={[
          <>Arriba, en la barra de direcciones, haz clic en el ícono de <Key><InstallGlyph /> Instalar</Key>.</>,
          <>Si no lo ves: abre el menú <Key><Dots /></Key> → <b>“Aplicaciones”</b> → <b>“Instalar este sitio como una aplicación”</b>.</>,
          <>Confirma con <b>“Instalar”</b>. Olivo se abre en su propia ventana.</>,
          <>Marca <b>“Anclar a la barra de tareas”</b> o <b>“Anclar a Inicio”</b> para tenerla siempre a mano.</>,
        ]}
      />
    )
  }
  if (context === 'mac-safari') {
    return (
      <Steps
        items={[
          <>En la barra de menú de arriba, abre <Key>Archivo</Key>.</>,
          <>Elige <b>“Añadir al Dock…”</b> y luego <b>“Añadir”</b>.</>,
          <>Listo: abre <b>Olivo</b> desde el Dock o desde la carpeta Aplicaciones.</>,
        ]}
      />
    )
  }
  if (context === 'pc-otro') {
    return (
      <Steps
        items={[
          <>Este navegador no permite instalar apps. Abre el link en <b>Google Chrome</b> o <b>Microsoft Edge</b> (o en <b>Safari</b> si tienes Mac).</>,
          <>Ahí te saldrán solas las instrucciones para instalarla.</>,
          <>Si prefieres quedarte en este navegador, guárdala en marcadores con <Key>Ctrl + D</Key> (<Key>⌘ + D</Key> en Mac).</>,
        ]}
      />
    )
  }
  return (
    <Steps
      items={[
        <>Toca el botón <b>Compartir</b> <Key><ShareGlyph /></Key> en la barra de Safari. Si no lo ves, toca primero <Key><Dots /></Key> y luego <b>Compartir</b>.</>,
        <>Desliza hacia abajo y toca <Key><PlusSquare /> Agregar a inicio</Key>.</>,
        <>Si aparece <b>“Abrir como app web”</b>, déjalo activado. Toca <b>“Agregar”</b> arriba a la derecha.</>,
        <>Listo: busca el ícono <b>Olivo</b> en tu pantalla de inicio y ábrela siempre desde ahí.</>,
      ]}
    />
  )
}

/** Aviso con el paso a paso para agregar la app a la pantalla de inicio (solo si se abrió en el navegador). */
export function InstallBanner({ compact = false }: { compact?: boolean }) {
  const [context] = useState(getContext)
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === '1')
  const [open, setOpen] = useState(!compact && context !== 'instalada')
  const installEvent = useInstallPrompt()
  if (context === 'instalada') return null
  if (compact && dismissed) return null

  const desktop = isDesktopContext(context)
  const title =
    context === 'ios-otro'
      ? 'Ábrela en Safari'
      : context === 'pc-otro'
        ? 'Ábrela en Chrome o Edge'
        : context === 'mac-safari'
          ? 'Agrégala a tu Dock'
          : desktop
            ? 'Instálala en tu computadora'
            : 'Agrégala a tu pantalla de inicio'
  const intro =
    context === 'ios-otro'
      ? 'Para instalarla necesitas abrir el link en Safari.'
      : context === 'android'
        ? 'Así la tendrás como una app más de tu teléfono, a pantalla completa.'
        : desktop
          ? 'Así la tendrás como un programa más: con su ícono, en su propia ventana y sin buscar el link.'
          : 'Así la tendrás como una app más de tu iPhone, a pantalla completa y con Face ID.'
  async function installNow() {
    if (!installEvent) return
    await installEvent.prompt()
    await installEvent.userChoice.catch(() => undefined)
    setOpen(false)
  }
  return (
    <>
      <div className={`flex items-center gap-3 rounded-2xl bg-accent-soft text-accent-ink ring-1 ring-accent/20 ${compact ? 'px-3 py-2.5' : 'p-4'}`}>
        <span className={`flex shrink-0 items-center justify-center rounded-xl bg-accent text-white dark:text-bg ${compact ? 'h-8 w-8' : 'h-10 w-10'}`}>
          <PlusSquare />
        </span>
        <div className="min-w-0 flex-1">
          <p className={`font-bold ${compact ? 'text-sm leading-tight' : ''}`}>{compact ? (context === 'ios-otro' ? 'Ábrela en Safari' : desktop ? 'Instálala en tu computadora' : 'Instálala en tu inicio') : title}</p>
          {!compact && <p className="text-sm opacity-80">{desktop ? 'Se abre como un programa, en su propia ventana.' : 'Se abre como una app, a pantalla completa.'}</p>}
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
          <p className="mb-5 text-[15px] text-muted">{intro}</p>
          {installEvent && (
            <>
              <Button className="mb-5 w-full" onClick={installNow}>
                Instalar Olivo ahora
              </Button>
              <p className="mb-4 text-sm font-semibold text-muted">O hazlo a mano:</p>
            </>
          )}
          <InstallSteps context={context} />
          <Button variant={installEvent ? 'secondary' : 'primary'} className="mt-6 w-full" onClick={() => setOpen(false)}>
            Entendido
          </Button>
        </Sheet>
      )}
    </>
  )
}

/** Fila "Instalar la app" para Ajustes (no aparece si ya está instalada). */
export function InstallMenuRow() {
  const [context] = useState(getContext)
  const [open, setOpen] = useState(false)
  const installEvent = useInstallPrompt()
  if (context === 'instalada') return null
  const desktop = isDesktopContext(context)
  async function installNow() {
    if (!installEvent) return
    await installEvent.prompt()
    await installEvent.userChoice.catch(() => undefined)
    setOpen(false)
  }
  return (
    <>
      <MenuRow
        icon={PlusSquareIcon}
        tone="olive"
        title="Instalar la app"
        detail={context === 'ios-otro' ? 'Ábrela en Safari para instalarla' : desktop ? 'Como un programa, en su propia ventana' : 'En tu pantalla de inicio, a pantalla completa'}
        onClick={() => setOpen(true)}
      />
      {open && (
        <Sheet title="Instalar Olivo" onClose={() => setOpen(false)}>
          {installEvent && (
            <>
              <Button className="mb-5 w-full" onClick={installNow}>
                Instalar Olivo ahora
              </Button>
              <p className="mb-4 text-sm font-semibold text-muted">O hazlo a mano:</p>
            </>
          )}
          <InstallSteps context={context} />
          <Button variant={installEvent ? 'secondary' : 'primary'} className="mt-6 w-full" onClick={() => setOpen(false)}>
            Entendido
          </Button>
        </Sheet>
      )}
    </>
  )
}

function PlusSquareIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8.5v7M8.5 12h7" />
    </svg>
  )
}
