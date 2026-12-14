import { useCallback, useEffect, useState } from 'react'
import { db } from './db/schema'
import { seedIfEmpty } from './db/seed'
import { ensureMonth, ensureMonthsUpToNow } from './db/recurring'
import { useSettings } from './hooks/data'
import { useApplyTheme } from './hooks/useTheme'
import { currentMonthKey, type MonthKey } from './lib/months'
import { BottomNav, SideNav, type Tab } from './components/BottomNav'
import { Sheet } from './components/Sheet'
import { ExpenseForm } from './components/ExpenseForm'
import { Toaster } from './components/Toaster'
import { LogoMark, PlusIcon } from './components/icons'
import { Inicio } from './pages/Inicio'
import { Gastos } from './pages/Gastos'
import { Deudas } from './pages/Deudas'
import { Plan } from './pages/Plan'
import { Onboarding } from './pages/Onboarding'
import { Ajustes } from './pages/Ajustes'
import { Login } from './pages/Login'
import { cloudEnabled } from './cloud/client'
import { useSession } from './cloud/useAuth'
import { LockScreen } from './components/LockScreen'
import { useLocked } from './security/lock'
import { initialSync, NeedsAdoptChoice, startAutoSync, stopAutoSync } from './cloud/sync'

const TABS: Tab[] = ['inicio', 'gastos', 'deudas', 'plan', 'ajustes']
const tabFromHash = (): Tab => {
  const h = window.location.hash.replace('#', '') as Tab
  return TABS.includes(h) ? h : 'inicio'
}

let initFor: string | null | undefined
let initPromise: Promise<void> | null = null
/** Sincroniza con la cuenta (si hay), crea la configuración la primera vez y prepara los meses hasta hoy. */
function initApp(userId: string | null, adopt?: 'keep' | 'discard'): Promise<void> {
  if (initPromise === null || initFor !== userId || adopt) {
    initFor = userId
    initPromise = (async () => {
      if (userId) await initialSync(userId, adopt)
      await seedIfEmpty(db)
      await ensureMonthsUpToNow(db)
    })()
    initPromise.catch(() => {
      initPromise = null
    })
  }
  return initPromise
}

export default function App() {
  const session = useSession()
  const locked = useLocked()
  const userId = session?.user.id ?? null
  const [readyFor, setReadyFor] = useState<string | null | undefined>(undefined)
  const ready = readyFor !== undefined && readyFor === userId
  const [initError, setInitError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>(tabFromHash)
  const [month, setMonth] = useState<MonthKey>(currentMonthKey)
  const [adding, setAdding] = useState(false)
  const settings = useSettings()
  useApplyTheme(settings?.theme)

  const waitingLogin = cloudEnabled && !session
  const [askAdopt, setAskAdopt] = useState(false)
  const [adopt, setAdopt] = useState<'keep' | 'discard' | undefined>(undefined)
  useEffect(() => {
    if (waitingLogin) return
    let cancelled = false
    initApp(userId, adopt)
      .then(() => {
        if (cancelled) return
        setInitError(null)
        setReadyFor(userId)
        if (userId) startAutoSync(userId)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof NeedsAdoptChoice) return setAskAdopt(true)
        console.error(err)
        setInitError(
          err instanceof Error && err.message.startsWith('Necesitas') ? err.message : 'No se pudo abrir la app. Revisa tu conexión e inténtalo de nuevo.',
        )
      })
    return () => {
      cancelled = true
      stopAutoSync()
    }
  }, [userId, waitingLogin, adopt])

  // Al volver a la app (por ejemplo, al día siguiente), prepara el mes nuevo si cambió.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') ensureMonthsUpToNow(db).catch(console.error)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  useEffect(() => {
    if (ready) ensureMonth(db, month).catch(console.error)
  }, [ready, month])

  useEffect(() => {
    const onHash = () => setTab(tabFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const goTo = useCallback((t: Tab) => {
    setTab(t)
    if (window.location.hash !== `#${t}`) window.history.replaceState(null, '', `#${t}`)
    window.scrollTo({ top: 0 })
  }, [])

  const closeAdd = useCallback(() => setAdding(false), [])

  if (cloudEnabled && session === null) {
    return (
      <>
        <Toaster />
        <Login />
      </>
    )
  }
  if (locked) return <LockScreen />
  if (askAdopt && !adopt) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-5 pt-safe pb-[max(env(safe-area-inset-bottom),1.5rem)]">
        <LogoMark width={56} height={56} className="rounded-2xl shadow-xl" />
        <h1 className="mt-2 text-[28px] leading-tight font-extrabold tracking-tight">Este teléfono ya tiene datos guardados</h1>
        <p className="text-[15px] leading-relaxed text-muted">
          Tu cuenta está vacía, pero en este teléfono hay gastos o configuración de antes. ¿Son tuyos?
        </p>
        <button type="button" className="mt-4 min-h-12 rounded-2xl bg-primary px-5 py-3 font-bold text-on-primary" onClick={() => setAdopt('keep')}>
          Sí, son míos: guardarlos en mi cuenta
        </button>
        <button type="button" className="min-h-12 rounded-2xl bg-subtle px-5 py-3 font-bold text-ink ring-1 ring-line" onClick={() => setAdopt('discard')}>
          No, empezar desde cero
        </button>
        <p className="text-center text-xs text-faint">Si eliges empezar desde cero, esos datos se borran de este teléfono.</p>
      </main>
    )
  }
  if (initError) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-5 p-6 text-center">
        <p className="font-semibold text-danger">{initError}</p>
        <button type="button" className="rounded-2xl bg-primary px-5 py-3 font-bold text-on-primary" onClick={() => window.location.reload()}>
          Reintentar
        </button>
      </main>
    )
  }
  if (!ready || !settings) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4" aria-busy="true">
        <LogoMark width={64} height={64} className="animate-fade rounded-2xl shadow-xl" />
        <p className="text-sm font-semibold text-muted">Olivo</p>
      </main>
    )
  }

  if (!settings.profile) {
    return (
      <>
        <Toaster />
        <Onboarding settings={settings} onFinish={() => goTo('inicio')} />
      </>
    )
  }

  return (
    <>
      <Toaster />
      <main className="mx-auto max-w-lg px-4 pt-safe pb-32 lg:ml-60 lg:max-w-none lg:px-10 lg:pt-8 lg:pb-12 xl:px-14">
        <div className="lg:mx-auto lg:max-w-5xl">
        {tab === 'inicio' && <Inicio settings={settings} month={month} onMonthChange={setMonth} goTo={goTo} />}
        {tab === 'gastos' && <Gastos settings={settings} month={month} onMonthChange={setMonth} />}
        {tab === 'deudas' && <Deudas settings={settings} />}
        {tab === 'plan' && <Plan settings={settings} />}
        {tab === 'ajustes' && <Ajustes settings={settings} />}
        </div>
      </main>

      <button
        type="button"
        onClick={() => setAdding(true)}
        aria-label="Registrar gasto"
        className="fixed right-5 z-40 flex h-13 w-13 items-center justify-center rounded-full lg:hidden bg-accent text-white ring-4 ring-bg shadow-[0_10px_24px_-8px_rgba(86,101,42,0.6)] transition active:scale-95 dark:text-bg"
        style={{ bottom: 'calc(env(safe-area-inset-bottom) + 66px)' }}
      >
        <PlusIcon width={24} height={24} />
      </button>

      <BottomNav tab={tab} onChange={goTo} />
      <SideNav tab={tab} onChange={goTo} onAdd={() => setAdding(true)} />

      {adding && (
        <Sheet title="Nuevo gasto" onClose={closeAdd}>
          <ExpenseForm onDone={closeAdd} />
        </Sheet>
      )}
    </>
  )
}
