import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource-variable/manrope'
import './index.css'
import App from './App'
import { PrivacyCover } from './components/PrivacyCover'
import { captureGmailRedirect } from './cloud/gmail'

// Si volvemos de dar permiso en Google, guarda el permiso antes de que la app lea la dirección.
captureGmailRedirect()

/**
 * Actualización automática: la app busca una versión nueva al abrirse,
 * cada vez que vuelve a primer plano y cada 30 minutos. Si la hay,
 * la instala y se recarga sola (los datos están en IndexedDB y no se tocan).
 */
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return
    const check = () => {
      if (navigator.onLine) registration.update().catch(() => {})
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check()
    })
    setInterval(check, 30 * 60 * 1000)
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <PrivacyCover />
  </StrictMode>,
)
