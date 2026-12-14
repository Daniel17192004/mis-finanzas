export type InstallContext = 'instalada' | 'ios-safari' | 'ios-otro' | 'android' | 'pc-chrome' | 'pc-edge' | 'mac-safari' | 'pc-otro'

/** Si es una computadora (no celular). */
export const isDesktopContext = (c: InstallContext) => c.startsWith('pc-') || c === 'mac-safari'

/** Detecta desde dónde se abrió la app para mostrar las instrucciones correctas. */
export function detectInstallContext(userAgent: string, standalone: boolean, maxTouchPoints = 0): InstallContext {
  if (standalone) return 'instalada'
  const ua = userAgent
  const isIpadOs = /Macintosh/.test(ua) && maxTouchPoints > 1
  const ios = /iPhone|iPad|iPod/.test(ua) || isIpadOs
  if (ios) {
    // Chrome, Firefox, Edge y los navegadores dentro de Instagram, Facebook, TikTok, etc. no permiten agregar a inicio.
    if (/CriOS|FxiOS|EdgiOS|OPiOS|Instagram|FBAN|FBAV|Line\/|TikTok|Snapchat|GSA\//.test(ua)) return 'ios-otro'
    return 'ios-safari'
  }
  if (/Android/.test(ua)) return 'android'
  // Computadora: Edge y Chrome (y los basados en Chrome) permiten instalarla; Safari en Mac la agrega al Dock.
  if (/Edg\//.test(ua)) return 'pc-edge'
  if (/Firefox\//.test(ua)) return 'pc-otro'
  if (/Chrome\/|Chromium\//.test(ua)) return 'pc-chrome'
  if (/Macintosh/.test(ua) && /Version\/[\d.]+.*Safari\//.test(ua)) return 'mac-safari'
  return 'pc-otro'
}
