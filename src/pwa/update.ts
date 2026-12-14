/** Guarda el registro del service worker para poder buscar actualizaciones a mano desde Ajustes. */
let reg: ServiceWorkerRegistration | undefined

export function setRegistration(r: ServiceWorkerRegistration) {
  reg = r
}

/**
 * Busca una versión nueva. Si la hay, se instala y la app se recarga sola
 * (registerType autoUpdate). Si no hay, recarga igual para traer lo último.
 * Devuelve false si no hay internet.
 */
export async function checkForUpdate(): Promise<boolean> {
  if (!navigator.onLine) return false
  try {
    await reg?.update()
  } catch {
    /* sin conexión o sin service worker: igual recargamos */
  }
  // Si no llegó una versión nueva en unos segundos, recarga para mostrar lo último.
  setTimeout(() => window.location.reload(), 2500)
  return true
}
