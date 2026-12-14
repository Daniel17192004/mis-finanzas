import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource-variable/manrope'
import './index.css'
import App from './App'
import { PrivacyCover } from './components/PrivacyCover'
import { captureGmailRedirect } from './cloud/gmail'
import { setRegistration } from './pwa/update'

// Si volvemos de dar permiso en Google, guarda el permiso antes de que la app lea la dirección.
const gmailReturn = captureGmailRedirect()

/**
 * Actualización automática: la app busca una versión nueva al abrirse,
 * cada vez que vuelve a primer plano y cada 30 minutos. Si la hay,
 * la instala y se recarga sola (los datos están en IndexedDB y no se tocan).
 */
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return
    setRegistration(registration)
    const check = () => {
      if (navigator.onLine) registration.update().catch(() => {})
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check()
    })
    setInterval(check, 30 * 60 * 1000)
  },
})

const root = createRoot(document.getElementById('root')!)
if (gmailReturn === 'popup') {
  // Ventana aparte de Google: solo avisa que ya puede cerrarse (se cierra sola si el navegador lo permite).
  root.render(
    <div style={{ fontFamily: 'Manrope Variable, sans-serif', padding: 32, textAlign: 'center' }}>
      <p style={{ fontSize: 20, fontWeight: 800 }}>Listo ✅</p>
      <p>Ya puedes cerrar esta ventana y volver a Olivo.</p>
    </div>,
  )
} else {
  root.render(
    <StrictMode>
      <App />
      <PrivacyCover />
    </StrictMode>,
  )
}
