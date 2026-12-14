import { useState } from 'react'
import { cloudEnabled } from '../cloud/client'
import { signOutAndClear } from '../cloud/sync'
import { useSession } from '../cloud/useAuth'
import { useSyncStatus } from '../cloud/useSyncStatus'
import { displayName, emailToUsername } from '../lib/account'
import { Button, Card, SectionTitle } from './ui'
import { Sheet } from './Sheet'
import { ChangePasswordForm } from './ChangePasswordForm'
import { DeleteAccountForm } from './DeleteAccountForm'
import { toastError } from './toast'

const STATUS: Record<string, { text: string; dot: string }> = {
  idle: { text: 'Todo guardado en tu cuenta', dot: 'bg-accent' },
  pending: { text: 'Guardando cambios…', dot: 'bg-warn' },
  syncing: { text: 'Sincronizando…', dot: 'bg-warn' },
  offline: { text: 'Sin internet: se subirá al conectarte', dot: 'bg-faint' },
  error: { text: 'No se pudo sincronizar. Se reintentará.', dot: 'bg-danger' },
}

export function AccountCard() {
  const session = useSession()
  const status = useSyncStatus()
  const [busy, setBusy] = useState(false)
  const [changingPw, setChangingPw] = useState(false)
  const [deleting, setDeleting] = useState(false)
  if (!cloudEnabled || !session) return null
  const st = STATUS[status]

  async function logout() {
    if (!window.confirm('¿Cerrar sesión? Tus datos quedan guardados en tu cuenta y se borran de este teléfono.')) return
    setBusy(true)
    try {
      await signOutAndClear()
    } catch (err) {
      toastError(err)
      setBusy(false)
    }
  }

  return (
    <Card>
      <SectionTitle>Tu cuenta</SectionTitle>
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-lg font-extrabold text-on-primary uppercase">
          {displayName(emailToUsername(session.user.email)).slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{displayName(emailToUsername(session.user.email))}</p>
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <span className={`h-2 w-2 rounded-full ${st.dot}`} />
            {st.text}
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => setChangingPw(true)}>
          Cambiar contraseña
        </Button>
        <Button variant="secondary" onClick={logout} disabled={busy}>
          {busy ? 'Cerrando…' : 'Cerrar sesión'}
        </Button>
      </div>
      <button type="button" onClick={() => setDeleting(true)} className="mt-3 w-full text-center text-xs font-semibold text-muted underline-offset-2 hover:underline">
        Borrar mi cuenta
      </button>
      {deleting && session.user.email && (
        <Sheet title="Borrar mi cuenta" onClose={() => setDeleting(false)}>
          <DeleteAccountForm email={session.user.email} />
        </Sheet>
      )}
      {changingPw && session.user.email && (
        <Sheet title="Cambiar contraseña" onClose={() => setChangingPw(false)}>
          <ChangePasswordForm email={session.user.email} onDone={() => setChangingPw(false)} />
        </Sheet>
      )}
    </Card>
  )
}
