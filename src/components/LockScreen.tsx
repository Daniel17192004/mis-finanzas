import { useEffect, useRef, useState, type FormEvent } from 'react'
import { cloudEnabled, supabase } from '../cloud/client'
import { biometricErrorMessage } from '../lib/applock'
import { biometricAvailable, enrollBiometric, verifyBiometric } from '../security/biometric'
import { checkLocalPassword, getLockConfig, rememberPassword, setLockConfig, unlockApp } from '../security/lock'
import { signOutAndClear } from '../cloud/sync'
import { emailToUsername } from '../lib/account'
import { LogoMark } from './icons'
import { Button, Field, LinkButton, TextInput } from './ui'

function FaceIdIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M3 8V6a3 3 0 0 1 3-3h2M16 3h2a3 3 0 0 1 3 3v2M21 16v2a3 3 0 0 1-3 3h-2M8 21H6a3 3 0 0 1-3-3v-2" />
      <path d="M9 9v1M15 9v1M12 9v4h-1M9.5 16a3.5 3.5 0 0 0 5 0" />
    </svg>
  )
}

/** Pantalla de bloqueo: pide Face ID (o la contraseña de la cuenta como respaldo). */
export function LockScreen() {
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const hasFaceId = getLockConfig() !== null
  const [faceAvailable, setFaceAvailable] = useState<boolean | null>(hasFaceId ? true : null)
  const [usePassword, setUsePassword] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const tried = useRef(false)

  useEffect(() => {
    if (hasFaceId) return
    biometricAvailable().then(
      (v) => {
        setFaceAvailable(v)
        if (!v) setUsePassword(true)
      },
      () => {
        setFaceAvailable(false)
        setUsePassword(true)
      },
    )
  }, [hasFaceId])

  async function tryFaceId() {
    setBusy(true)
    setError(undefined)
    try {
      const cfg = getLockConfig()
      if (cfg) await verifyBiometric(cfg.credId)
      else {
        // Primera vez: activa Face ID en este teléfono (el iPhone lee tu cara para confirmarlo).
        const credId = await enrollBiometric(username || 'Mis Finanzas')
        setLockConfig({ credId })
      }
      unlockApp()
    } catch (err) {
      setError(biometricErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!cloudEnabled) return
    supabase()
      .auth.getSession()
      .then(({ data }) => setUsername(emailToUsername(data.session?.user.email)))
      .catch(() => {})
  }, [])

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
      // Primero se comprueba en el teléfono (funciona sin internet).
      const local = await checkLocalPassword(password)
      if (local === true) return unlockApp()
      if (local === false) return setError('Contraseña incorrecta.')
      const { data } = await supabase().auth.getSession()
      const email = data.session?.user.email
      if (!email) throw new Error('sin sesión')
      const { error: err } = await supabase().auth.signInWithPassword({ email, password })
      if (err) setError(err.code === 'invalid_credentials' ? 'Contraseña incorrecta.' : 'No se pudo verificar. Revisa tu conexión.')
      else {
        await rememberPassword(password).catch(() => {})
        unlockApp()
      }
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
      <p className="mt-2 text-[15px] text-muted">
        {username ? <>Hola, <b className="text-ink">{username}</b>. </> : null}
        {usePassword ? 'Escribe tu contraseña para ver tus datos.' : 'Usa Face ID para ver tus datos.'}
      </p>

      {faceAvailable === null ? null : !usePassword ? (
        <>
          <Button variant="accent" className="mt-8 min-h-14 w-full text-lg" onClick={tryFaceId} disabled={busy}>
            <FaceIdIcon />
            {busy ? 'Leyendo tu cara…' : 'Face ID'}
          </Button>
          {cloudEnabled && (
            <LinkButton className="mt-5" onClick={() => setUsePassword(true)}>
              Usar contraseña
            </LinkButton>
          )}
        </>
      ) : (
        <form onSubmit={submitPassword} noValidate className="mt-8 w-full space-y-4 text-left">
          <Field label="Contraseña de tu cuenta">
            <TextInput type="password" aria-label="Contraseña de tu cuenta" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus />
          </Field>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Verificando…' : 'Desbloquear'}
          </Button>
          {faceAvailable && (
            <LinkButton className="w-full" onClick={() => setUsePassword(false)}>
              Volver a Face ID
            </LinkButton>
          )}
        </form>
      )}
      {cloudEnabled && (
        <LinkButton
          className="mt-8 text-muted"
          onClick={() => {
            if (window.confirm('¿Cerrar sesión? Tus datos quedan guardados en tu cuenta.')) signOutAndClear().catch((e: Error) => setError(e.message))
          }}
        >
          ¿No eres tú? Cerrar sesión
        </LinkButton>
      )}
      {error && (
        <p role="alert" className="mt-4 w-full rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-ink">
          {error}
        </p>
      )}
    </main>
  )
}
