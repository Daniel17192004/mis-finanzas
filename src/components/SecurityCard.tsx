import { useEffect, useState } from 'react'
import { biometricErrorMessage } from '../lib/applock'
import { biometricAvailable, enrollBiometric, verifyBiometric } from '../security/biometric'
import { getLockConfig, setLockConfig, useLockEnabled } from '../security/lock'
import { Card, SectionTitle } from './ui'
import { showToast } from './toast'

export function SecurityCard({ label }: { label: string }) {
  const enabled = useLockEnabled()
  const [available, setAvailable] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    biometricAvailable().then(setAvailable, () => setAvailable(false))
  }, [])

  async function toggle() {
    setBusy(true)
    setError(undefined)
    try {
      if (enabled) {
        const cfg = getLockConfig()
        if (cfg) await verifyBiometric(cfg.credId)
        setLockConfig(null)
        showToast('Bloqueo con Face ID desactivado')
      } else {
        const credId = await enrollBiometric(label || 'Mis Finanzas')
        setLockConfig({ credId })
        showToast('Listo: la app pedirá Face ID al abrirla')
      }
    } catch (err) {
      setError(biometricErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (available === null) return null
  return (
    <Card>
      <SectionTitle subtitle="Pide Face ID al abrir la app o al volver después de 1 minuto.">Seguridad</SectionTitle>
      {available ? (
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={toggle}
          disabled={busy}
          className="flex w-full items-center justify-between gap-3 rounded-2xl bg-subtle px-4 py-3.5 text-left disabled:opacity-60"
        >
          <span className="font-semibold">Bloquear con Face ID</span>
          <span className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors ${enabled ? 'bg-accent' : 'bg-line'}`}>
            <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${enabled ? 'left-[24px]' : 'left-1'}`} />
          </span>
        </button>
      ) : (
        <p className="text-sm text-muted">Este teléfono o navegador no permite usar Face ID aquí. En iPhone, abre la app desde el ícono de inicio o en Safari.</p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </Card>
  )
}
