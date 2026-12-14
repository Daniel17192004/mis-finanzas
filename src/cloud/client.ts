import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/** Datos públicos del proyecto (la clave "publishable" está hecha para ir en la app). */
const URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? 'https://kqiuezpsagqsnyldpabh.supabase.co'
const KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? 'sb_publishable_Mw_VMXa_U815cGcfF3nSow__CLlW8wT'

/** Si se compila con VITE_SUPABASE_URL vacío, la app funciona solo en el teléfono, sin cuentas. */
export const cloudEnabled = URL.trim() !== '' && KEY.trim() !== ''

let client: SupabaseClient | null = null
export function supabase(): SupabaseClient {
  client ??= createClient(URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'mf-auth' },
  })
  return client
}
