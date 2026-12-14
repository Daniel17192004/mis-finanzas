/** Estado de sincronización guardado en el teléfono. */
export interface SyncState {
  /** Usuario dueño de los datos guardados en este teléfono (null: nunca se inició sesión). */
  owner: string | null
  /** Fecha (de la nube) de la última versión que este teléfono subió o bajó. */
  lastSyncedAt: string | null
  /** Momento del último cambio local que aún no se sube (ms), o null si todo está subido. */
  dirtyAt: number | null
  /** Huella de los datos de la última sincronización, para detectar cambios. */
  lastHash: string | null
}

export const EMPTY_SYNC_STATE: SyncState = { owner: null, lastSyncedAt: null, dirtyAt: null, lastHash: null }

export type SyncAction = 'push' | 'pull' | 'none' | 'reset' | 'reset-pull'

/**
 * Decide qué hacer al iniciar sesión o abrir la app.
 * - push: subir los datos del teléfono.  - pull: reemplazar los del teléfono por los de la nube.
 * - reset / reset-pull: los datos del teléfono son de otra persona: se borran (y se bajan los de la nube si hay).
 * Si hubo cambios en los dos lados, gana el más reciente.
 */
export function decideSync(state: SyncState, userId: string, cloudUpdatedAt: string | null): SyncAction {
  if (state.owner !== null && state.owner !== userId) return cloudUpdatedAt ? 'reset-pull' : 'reset'
  if (state.owner === null) return cloudUpdatedAt ? 'pull' : 'push'
  if (!cloudUpdatedAt) return 'push'
  const cloudNewer = state.lastSyncedAt === null || Date.parse(cloudUpdatedAt) > Date.parse(state.lastSyncedAt)
  if (cloudNewer) {
    if (state.dirtyAt !== null && state.dirtyAt > Date.parse(cloudUpdatedAt)) return 'push'
    return 'pull'
  }
  return state.dirtyAt !== null ? 'push' : 'none'
}

/** Huella corta (FNV-1a 32 bits + largo) de un texto. */
export function hashText(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return `${(h >>> 0).toString(16)}-${text.length}`
}

export function parseSyncState(raw: string | null): SyncState {
  if (!raw) return { ...EMPTY_SYNC_STATE }
  try {
    const v = JSON.parse(raw) as Partial<SyncState>
    return {
      owner: typeof v.owner === 'string' ? v.owner : null,
      lastSyncedAt: typeof v.lastSyncedAt === 'string' ? v.lastSyncedAt : null,
      dirtyAt: typeof v.dirtyAt === 'number' ? v.dirtyAt : null,
      lastHash: typeof v.lastHash === 'string' ? v.lastHash : null,
    }
  } catch {
    return { ...EMPTY_SYNC_STATE }
  }
}
