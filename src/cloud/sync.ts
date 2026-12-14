import { liveQuery, type Subscription } from 'dexie'
import { db, TABLE_NAMES } from '../db/schema'
import { exportBackup, importBackup, type BackupFile } from '../db/backup'
import { seedIfEmpty } from '../db/seed'
import { decideSync, hashText, parseSyncState, EMPTY_SYNC_STATE, type SyncState } from '../lib/sync'
import { supabase } from './client'
import { clearLockData } from '../security/lock'
import { forgetGmailToken } from './gmail'

const STATE_KEY = 'mf-sync'
const TABLE = 'user_data'

export type SyncStatus = 'idle' | 'pending' | 'syncing' | 'offline' | 'error'
let status: SyncStatus = 'idle'
const listeners = new Set<(s: SyncStatus) => void>()
function setStatus(s: SyncStatus) {
  status = s
  listeners.forEach((l) => l(s))
}
export function getSyncStatus(): SyncStatus {
  return status
}
export function onSyncStatus(l: (s: SyncStatus) => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

function loadState(): SyncState {
  return parseSyncState(localStorage.getItem(STATE_KEY))
}
function saveState(s: SyncState) {
  localStorage.setItem(STATE_KEY, JSON.stringify(s))
}

async function snapshot(): Promise<{ file: BackupFile; hash: string }> {
  const file = await exportBackup(db)
  return { file, hash: hashText(JSON.stringify(file.data)) }
}

async function clearLocal() {
  await db.transaction('rw', TABLE_NAMES.map((t) => db.table(t)), async () => {
    for (const t of TABLE_NAMES) await db.table(t).clear()
  })
}

async function fetchCloud(userId: string): Promise<{ data: unknown; updated_at: string } | null> {
  const { data, error } = await supabase().from(TABLE).select('data, updated_at').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data as { data: unknown; updated_at: string } | null
}

async function push(userId: string): Promise<void> {
  const { file, hash } = await snapshot()
  const { data, error } = await supabase()
    .from(TABLE)
    .upsert({ user_id: userId, data: file, updated_at: new Date().toISOString() })
    .select('updated_at')
    .single()
  if (error) throw error
  const s = loadState()
  // Si hubo cambios mientras se subía, quedan pendientes para la próxima subida.
  const changedMeanwhile = (await snapshot()).hash !== hash
  saveState({
    owner: userId,
    lastSyncedAt: (data as { updated_at: string }).updated_at,
    dirtyAt: changedMeanwhile ? (s.dirtyAt ?? Date.now()) : null,
    lastHash: hash,
  })
}

async function pull(userId: string, cloud: { data: unknown; updated_at: string }): Promise<void> {
  await importBackup(db, cloud.data)
  const { hash } = await snapshot()
  saveState({ owner: userId, lastSyncedAt: cloud.updated_at, dirtyAt: null, lastHash: hash })
}

/** El teléfono tiene datos de antes de iniciar sesión y la cuenta está vacía: hay que preguntar si son de esta persona. */
export class NeedsAdoptChoice extends Error {
  constructor() {
    super('Este teléfono ya tiene datos guardados.')
    this.name = 'NeedsAdoptChoice'
  }
}

async function hasLocalData(): Promise<boolean> {
  const settings = await db.settings.get('app')
  if (!settings) return false
  if (settings.income.grossCents > 0) return true
  const counts = await Promise.all([db.recurring.count(), db.expenses.count(), db.debts.count()])
  return counts.some((c) => c > 0)
}

const isNetworkError = (e: unknown) => /fetch|network|load failed/i.test(String((e as Error)?.message ?? e))

/**
 * Sincronización al iniciar sesión o abrir la app.
 * Si no hay internet y los datos del teléfono son de este usuario, sigue con lo local.
 */
export async function initialSync(userId: string, adopt?: 'keep' | 'discard'): Promise<void> {
  const state = loadState()
  let cloud: Awaited<ReturnType<typeof fetchCloud>>
  try {
    setStatus('syncing')
    cloud = await fetchCloud(userId)
  } catch (e) {
    if (state.owner === userId) {
      setStatus(isNetworkError(e) ? 'offline' : 'error')
      return
    }
    setStatus('error')
    throw new Error(isNetworkError(e) ? 'Necesitas internet para abrir tu cuenta por primera vez en este teléfono.' : 'No se pudieron bajar tus datos. Inténtalo de nuevo.', { cause: e })
  }
  const action = decideSync(state, userId, cloud?.updated_at ?? null)
  if (action === 'push' && state.owner === null) {
    if (adopt === 'discard') await clearLocal()
    else if (adopt !== 'keep' && (await hasLocalData())) {
      setStatus('idle')
      throw new NeedsAdoptChoice()
    }
  }
  if (action === 'reset' || action === 'reset-pull') {
    await clearLocal()
    saveState({ ...EMPTY_SYNC_STATE, owner: userId })
  }
  if ((action === 'pull' || action === 'reset-pull') && cloud) {
    await pull(userId, cloud)
  } else if (action === 'push' || action === 'reset') {
    await seedIfEmpty(db)
    await push(userId)
  }
  setStatus('idle')
}

let sub: Subscription | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let currentUser: string | null = null
let pushing = false

async function flush() {
  if (!currentUser || pushing) return
  if (loadState().dirtyAt === null) return
  if (!navigator.onLine) return setStatus('offline')
  pushing = true
  setStatus('syncing')
  try {
    await push(currentUser)
    setStatus(loadState().dirtyAt === null ? 'idle' : 'pending')
  } catch (e) {
    setStatus(isNetworkError(e) ? 'offline' : 'error')
  } finally {
    pushing = false
  }
  if (loadState().dirtyAt !== null) schedule(3000)
}

function schedule(ms = 1500) {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => void flush(), ms)
}

const onOnline = () => schedule(500)
const onVisible = () => {
  if (document.visibilityState === 'hidden') void flush()
  else if (currentUser) void initialSync(currentUser).catch(() => {})
}

/** Vigila los cambios locales y los sube a la nube (con una pequeña espera para agruparlos). */
export function startAutoSync(userId: string): void {
  stopAutoSync()
  currentUser = userId
  sub = liveQuery(() => snapshot()).subscribe({
    next: ({ hash }) => {
      const s = loadState()
      if (s.owner !== userId || hash === s.lastHash) return
      if (s.dirtyAt === null) saveState({ ...s, dirtyAt: Date.now() })
      setStatus('pending')
      schedule()
    },
    error: (e) => console.error(e),
  })
  window.addEventListener('online', onOnline)
  document.addEventListener('visibilitychange', onVisible)
  if (loadState().dirtyAt !== null) schedule(500)
}

export function stopAutoSync(): void {
  sub?.unsubscribe()
  sub = null
  if (timer) clearTimeout(timer)
  timer = null
  currentUser = null
  window.removeEventListener('online', onOnline)
  document.removeEventListener('visibilitychange', onVisible)
}

/**
 * Borra la cuenta para siempre (en la nube y en este teléfono).
 * Usa la función delete_my_account de Supabase (supabase/delete_account.sql).
 */
export async function deleteAccountAndClear(): Promise<void> {
  const { error } = await supabase().rpc('delete_my_account')
  if (error) {
    const missing = error.code === 'PGRST202' || /could not find the function/i.test(error.message)
    throw new Error(
      missing
        ? 'Falta activar el borrado de cuentas en el servidor. Inténtalo más tarde.'
        : navigator.onLine
          ? 'No se pudo borrar la cuenta. Inténtalo de nuevo.'
          : 'Necesitas internet para borrar tu cuenta.',
      { cause: error },
    )
  }
  stopAutoSync()
  await supabase().auth.signOut({ scope: 'local' }).catch(() => {})
  clearLockData()
  forgetGmailToken()
  await clearLocal()
  saveState({ ...EMPTY_SYNC_STATE })
  setStatus('idle')
}

/** Sube lo pendiente y cierra la sesión. Borra los datos del teléfono para que otra persona pueda entrar. */
export async function signOutAndClear(): Promise<void> {
  const user = currentUser
  if (user && loadState().dirtyAt !== null) {
    try {
      await push(user)
    } catch (e) {
      throw new Error('Tienes cambios sin subir y no hay conexión. Conéctate a internet antes de cerrar sesión.', { cause: e })
    }
  }
  stopAutoSync()
  await supabase().auth.signOut()
  clearLockData()
  forgetGmailToken()
  await clearLocal()
  saveState({ ...EMPTY_SYNC_STATE })
  setStatus('idle')
}
