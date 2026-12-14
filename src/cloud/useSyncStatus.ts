import { useSyncExternalStore } from 'react'
import { getSyncStatus, onSyncStatus, type SyncStatus } from './sync'

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(onSyncStatus, getSyncStatus)
}
