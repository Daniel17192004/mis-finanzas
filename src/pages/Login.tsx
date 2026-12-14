import { useState, type FormEvent } from 'react'
import { supabase } from '../cloud/client'
import { authErrorMessage, usernameToEmail, validatePassword, validateUsername } from '../lib/account'
import { LogoMark } from '../components/icons'
import { rememberPassword } from '../security/lock'
import { InstallBanner } from '../components/InstallGuide'
import { Button, Field, Segmented, TextInput } from '../components/ui'

type Mode = 'entrar' | 'crear'

export function Login() {
  const [mode, setMode] = useState<Mode>('entrar')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<'username' | 'password' | 'confirm' | 'form', string>>>({})
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const u = validateUsername(username)
    const p = mode === 'crear' ? validatePassword(password) : password ? { ok: true as const, value: password } : { ok: false as const, error: 'La contraseña es obligatoria.' }
    const next: typeof errors = {}
    if (!u.ok) next.username = u.error
    if (!p.ok) next.password = p.error
    if (mode === 'crear' && p.ok && confirm !== password) next.confirm = 'Las contraseñas no coinciden.'
    setErrors(next)
    if (Object.keys(next).length > 0 || !u.ok || !p.ok) return
    setBusy(true)
    const sb = supabase()
    const email = usernameToEmail(u.value)
    const { data, error } =
      mode === 'entrar'
        ? await sb.auth.signInWithPassword({ email, password: p.value })
        : await sb.auth.signUp({ email, password: p.value, options: { data: { username: u.value } } })
    if (!error && data.session) await rememberPassword(p.value).catch(() => {})
    setBusy(false)
    if (error) return setErrors({ form: authErrorMessage(error) })
    // Si el proyecto pide confirmar el correo, signUp no devuelve sesión.
    if (!data.session) setErrors({ form: 'La cuenta se creó, pero falta activarla. Avísale a quien administra la app.' })
  }

  const switchMode = (m: Mode) => {
    setMode(m)
    setErrors({})
    setConfirm('')
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5 pt-safe pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <div className="animate-rise">
        <div className="mb-8">
          <InstallBanner />
        </div>
        <LogoMark width={60} height={60} className="rounded-2xl shadow-xl" />
        <h1 className="mt-6 text-[32px] leading-tight font-extrabold tracking-tight">Olivo</h1>
        <p className="mt-2 text-[15px] text-muted">Tu dinero en paz. Tu asesor financiero personal, con tus datos guardados en tu cuenta y en tu teléfono.</p>

        <div className="mt-8">
          <Segmented
            ariaLabel="Opción"
            value={mode}
            onChange={switchMode}
            options={[
              { value: 'entrar', label: 'Iniciar sesión' },
              { value: 'crear', label: 'Crear cuenta' },
            ]}
          />
        </div>

        <form onSubmit={submit} noValidate className="mt-5 space-y-4">
          <Field label="Usuario" error={errors.username} hint={mode === 'crear' ? 'Sin espacios ni tildes. Ej.: ana.perez' : undefined}>
            <TextInput
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              invalid={!!errors.username}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={30}
            />
          </Field>
          <Field label="Contraseña" error={errors.password} hint={mode === 'crear' ? 'Mínimo 8 caracteres.' : undefined}>
            <div className="relative">
              <TextInput
                type={showPw ? 'text' : 'password'}
                aria-label="Contraseña"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                invalid={!!errors.password}
                autoComplete={mode === 'crear' ? 'new-password' : 'current-password'}
                className="pr-20"
                maxLength={72}
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Ocultar contraseña' : 'Ver contraseña'}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-xl px-3 py-2 text-sm font-bold text-accent active:bg-subtle"
              >
                {showPw ? 'Ocultar' : 'Ver'}
              </button>
            </div>
          </Field>
          {mode === 'crear' && (
            <Field label="Repite la contraseña" error={errors.confirm}>
              <TextInput type={showPw ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value)} invalid={!!errors.confirm} autoComplete="new-password" maxLength={72} />
            </Field>
          )}
          {errors.form && (
            <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-ink">
              {errors.form}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Un momento…' : mode === 'entrar' ? 'Entrar' : 'Crear mi cuenta'}
          </Button>
        </form>
        <p className="mt-6 text-center text-xs text-faint">
          {mode === 'entrar' ? 'Si olvidas tu contraseña, pídele al administrador que la restablezca.' : 'Guarda bien tu contraseña: no se puede recuperar por correo.'}
        </p>
        <p className="mt-3 text-center text-xs">
          <a href="./privacidad.html" target="_blank" rel="noopener" className="font-semibold text-accent">
            {mode === 'crear' ? 'Al crear tu cuenta aceptas la privacidad y los términos de uso' : 'Privacidad y términos de uso'}
          </a>
        </p>
      </div>
    </main>
  )
}
