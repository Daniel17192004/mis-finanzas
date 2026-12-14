import { useCovered } from '../security/lock'
import { LogoMark } from './icons'

/** Tapa la pantalla cuando la app pasa a segundo plano (como las apps del banco). */
export function PrivacyCover() {
  const covered = useCovered()
  if (!covered) return null
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-bg" aria-hidden>
      <LogoMark width={72} height={72} className="rounded-2xl shadow-xl" />
    </div>
  )
}
