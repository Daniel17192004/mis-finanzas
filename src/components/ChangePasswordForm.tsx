import { useState, type FormEvent } from 'react'
import { supabase } from '../cloud/client'
import { authErrorMessage, validatePassword } from '../lib/account'
import { rememberPassword } from '../security/lock'
import { Button, Field, TextInput } from './ui'
import { showToast } from './toast'

type Errors = Partial<Record<'current' | 'next' | 'confirm' | 'form', string>>

/** Cambia la contraseña de la cuenta. Pide la actual para confirmar que eres tú. */
export function ChangePasswordForm({ email, onDone }: { email: string; onDone: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const errs: Errors = {}
    if (current === '') errs.current = 'Escribe tu contraseña actual.'
    const p = validatePassword(next)
    if (!p.ok) errs.next = p.error
    else if (next === current) errs.next = 'La nueva contraseña debe ser distinta a la actual.'
    if (p.ok && confirm !== next) errs.confirm = 'Las contraseñas no coinciden.'
    setErrors(errs)
    if (Object.keys(errs).length > 0 || !p.ok) return
    setBusy(true)
    try {
      const sb = supabase()
      // Confirmar la contraseña actual volviendo a iniciar sesión.
      const check = await sb.auth.signInWithPassword({ email, password: current })
      if (check.error) {
        setErrors({ current: check.error.code === 'invalid_credentials' ? 'La contraseña actual no es correcta.' : authErrorMessage(check.error) })
        return
      }
      const { error } = await sb.auth.updateUser({ password: p.value })
      if (error) {
        const msg =
          error.code === 'same_password'
            ? 'La nueva contraseña debe ser distinta a la actual.'
            : error.code === 'reauthentication_needed'
              ? 'Supabase pide confirmar por correo para cambiar la contraseña. Hay que apagar "Secure password change" en Supabase.'
              : authErrorMessage(error)
        setErrors({ form: msg })
        return
      }
      // El bloqueo de la app (sin internet) también usa la contraseña nueva.
      await rememberPassword(p.value).catch(() => {})
      showToast('Contraseña cambiada')
      onDone()
    } finally {
      setBusy(false)
    }
  }

  const type = show ? 'text' : 'password'
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Contraseña actual" error={errors.current}>
        <TextInput type={type} value={current} onChange={(e) => setCurrent(e.target.value)} invalid={!!errors.current} autoComplete="current-password" maxLength={72} autoFocus />
      </Field>
      <Field label="Contraseña nueva" error={errors.next} hint="Mínimo 8 caracteres.">
        <TextInput type={type} value={next} onChange={(e) => setNext(e.target.value)} invalid={!!errors.next} autoComplete="new-password" maxLength={72} />
      </Field>
      <Field label="Repite la contraseña nueva" error={errors.confirm}>
        <TextInput type={type} value={confirm} onChange={(e) => setConfirm(e.target.value)} invalid={!!errors.confirm} autoComplete="new-password" maxLength={72} />
      </Field>
      <label className="flex items-center gap-2 text-sm text-ink-2">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
        Mostrar contraseñas
      </label>
      {errors.form && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {errors.form}
        </p>
      )}
      <Button type="submit" className="w-full py-3.5 text-base" disabled={busy}>
        {busy ? 'Cambiando…' : 'Cambiar contraseña'}
      </Button>
    </form>
  )
}
