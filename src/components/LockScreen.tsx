import { useEffect, useRef, useState, type FormEvent } from 'react'
import { cloudEnabled, supabase } from '../cloud/client'
import { biometricErrorMessage } from '../lib/applock'
import { verifyBiometric } from '../security/biometric'
import { getLockConfig, unlockApp } from '../security/lock'
import { LogoMark } from './icons'
import { Button, Field, LinkButton, TextInput } from './ui'

function FaceIdIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M3 8V6a3 3 0 0 1 3-3h2M16 3h2a3 3 0 0 1 3 3v2M21 16v2a3 3 0 0 1-3 3h-2M8 21H6a3 3 0 0 1-3-3v-2" />
      <path d="M9 9v1M15 9v1M12 9v4h-1M9.5 16a3.5 3.5 0 0 0 5 0" />
    </svg>
  )
}

/** Pantalla de bloqueo: pide Face ID (o la contraseña de la cuenta como respaldo). */
export function LockScreen() {
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [usePassword, setUsePassword] = useState(false)
  const [password, setPassword] = useState('')
  const tried = useRef(false)

  async function tryFaceId() {
    const cfg = getLockConfig()
    if (!cfg) return unlockApp()
    setBusy(true)
    setError(undefined)
    try {
      await verifyBiometric(cfg.credId)
      unlockApp()
    } catch (err) {
      setError(biometricErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    // Intenta abrir Face ID solo al mostrar la pantalla (si el navegador lo permite sin tocar).
    if (tried.current) return
    tried.current = true
    const cfg = getLockConfig()
    if (cfg) verifyBiometric(cfg.credId).then(unlockApp, () => {})
  }, [])

  async function submitPassword(e: FormEvent) {
    e.preventDefault()
    if (!password) return setError('Escribe tu contraseña.')
    setBusy(true)
    setError(undefined)
    try {
      const { data } = await supabase().auth.getSession()
      const email = data.session?.user.email
      if (!email) throw new Error('sin sesión')
      const { error: err } = await supabase().auth.signInWithPassword({ email, password })
      if (err) setError(err.code === 'invalid_credentials' ? 'Contraseña incorrecta.' : 'No se pudo verificar. Revisa tu conexión.')
      else unlockApp()
    } catch {
      setError('No se pudo verificar. Revisa tu conexión.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 pt-safe pb-[max(env(safe-area-inset-bottom),1.5rem)] text-center">
      <LogoMark width={64} height={64} className="rounded-2xl shadow-xl" />
      <h1 className="mt-6 text-[26px] font-extrabold tracking-tight">Mis Finanzas está bloqueada</h1>
      <p className="mt-2 text-[15px] text-muted">Usa Face ID para ver tus datos.</p>

      {!usePassword ? (
        <>
          <Button variant="accent" className="mt-8 w-full" onClick={tryFaceId} disabled={busy}>
            <FaceIdIcon />
            {busy ? 'Verificando…' : 'Desbloquear con Face ID'}
          </Button>
          {cloudEnabled && (
            <LinkButton className="mt-5" onClick={() => setUsePassword(true)}>
              Usar mi contraseña
            </LinkButton>
          )}
        </>
      ) : (
        <form onSubmit={submitPassword} noValidate className="mt-8 w-full space-y-4 text-left">
          <Field label="Contraseña de tu cuenta">
            <TextInput type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus />
          </Field>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Verificando…' : 'Desbloquear'}
          </Button>
          <LinkButton className="w-full" onClick={() => setUsePassword(false)}>
            Volver a Face ID
          </LinkButton>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-4 w-full rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-ink">
          {error}
        </p>
      )}
    </main>
  )
}
