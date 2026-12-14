import { useState, type FormEvent } from 'react'
import { supabase } from '../cloud/client'
import { deleteAccountAndClear } from '../cloud/sync'
import { authErrorMessage } from '../lib/account'
import { Button, Field, TextInput } from './ui'

/** Borra la cuenta para siempre. Pide la contraseña y escribir BORRAR para evitar accidentes. */
export function DeleteAccountForm({ email }: { email: string }) {
  const [password, setPassword] = useState('')
  const [word, setWord] = useState('')
  const [errors, setErrors] = useState<{ password?: string; word?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const errs: typeof errors = {}
    if (password === '') errs.password = 'Escribe tu contraseña.'
    if (word.trim().toUpperCase() !== 'BORRAR') errs.word = 'Escribe BORRAR para confirmar.'
    setErrors(errs)
    if (Object.keys(errs).length > 0) return
    setBusy(true)
    try {
      const check = await supabase().auth.signInWithPassword({ email, password })
      if (check.error) {
        setErrors({ password: check.error.code === 'invalid_credentials' ? 'La contraseña no es correcta.' : authErrorMessage(check.error) })
        return
      }
      await deleteAccountAndClear()
      // Al borrar la sesión la app vuelve sola a la pantalla de inicio de sesión.
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'No se pudo borrar la cuenta.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="rounded-2xl bg-danger-soft p-3.5 text-sm text-danger-ink">
        <p className="font-bold">Esto no se puede deshacer.</p>
        <p className="mt-1">Se borran tu cuenta y todos tus datos: gastos, ingresos, deudas, metas y ajustes, en la nube y en este teléfono.</p>
        <p className="mt-1">Si quieres guardar una copia, descarga antes tu respaldo o tu Excel.</p>
      </div>
      <Field label="Tu contraseña" error={errors.password}>
        <TextInput type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} invalid={!!errors.password} />
      </Field>
      <Field label="Escribe BORRAR para confirmar" error={errors.word}>
        <TextInput autoCapitalize="characters" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} invalid={!!errors.word} />
      </Field>
      {errors.form && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {errors.form}
        </p>
      )}
      <Button type="submit" variant="danger" className="w-full" disabled={busy}>
        {busy ? 'Borrando…' : 'Borrar mi cuenta para siempre'}
      </Button>
    </form>
  )
}
