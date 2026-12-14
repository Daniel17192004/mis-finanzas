import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { cloudEnabled, supabase } from './client'

/** Sesión actual: undefined mientras se lee, null si no hay sesión. */
export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(cloudEnabled ? undefined : null)
  useEffect(() => {
    if (!cloudEnabled) return
    const sb = supabase()
    sb.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .catch(() => setSession(null))
    const { data } = sb.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  return session
}
