/**
 * Conexión con Gmail solo de lectura, directo desde el teléfono (sin servidor).
 * Google da un permiso temporal (1 hora) que se guarda solo en este teléfono.
 * Los correos se leen aquí y no se mandan a ningún lado.
 */
import { gmailQuery, parseBankEmail, type ParsedEmail } from '../lib/bankEmails'

/**
 * Id del cliente OAuth de Google Cloud (es público, está hecho para ir en la app).
 * Mientras esté vacío, la app explica que falta configurar la conexión.
 */
const CLIENT_ID = (
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '957948413154-2671cihmb3lrvigrb8k81chmsihldos6.apps.googleusercontent.com'
).trim()

const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly'
const TOKEN_KEY = 'olivo-gmail-token'
const STATE_KEY = 'olivo-gmail-state'
const API = 'https://gmail.googleapis.com/gmail/v1/users/me'

export const gmailConfigured = CLIENT_ID !== ''

interface StoredToken {
  token: string
  exp: number
}

function redirectUri(): string {
  return `${window.location.origin}${window.location.pathname}`
}

const RESULT_KEY = 'olivo-gmail-result'
/** Marca de "salí a Google con la app desbloqueada" (un solo uso, 10 minutos). */
export const GMAIL_PASS_KEY = 'olivo-gmail-pass'
const CHANNEL = 'olivo-gmail'
const RETURN_KEY = 'olivo-gmail-return'

function authUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: 'token',
    scope: SCOPE,
    include_granted_scopes: 'true',
    state,
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`
}

/** App instalada en la pantalla de inicio del iPhone. */
export function isIosHomeScreenApp(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/**
 * Abre Google en una ventana aparte para dar permiso. Olivo no se recarga:
 * la ventana guarda el permiso y avisa a la app (misma memoria del navegador).
 * Si el navegador bloquea la ventana, se usa la página completa.
 */
export function connectGmail(returnTo?: string): Promise<void> {
  const id = crypto.randomUUID()
  localStorage.removeItem(RESULT_KEY)
  const goInPage = () => {
    // A dónde volver después de Google (por defecto, Ajustes con la importación abierta).
    if (returnTo) localStorage.setItem(RETURN_KEY, returnTo)
    else localStorage.removeItem(RETURN_KEY)
    // Misma ventana: Google se abre dentro de Olivo y vuelve a Olivo con el permiso.
    // Al volver no se pide Face ID otra vez (ver GMAIL_PASS_KEY en security/lock.ts).
    localStorage.setItem(STATE_KEY, id)
    localStorage.setItem(GMAIL_PASS_KEY, String(Date.now()))
    window.location.assign(authUrl(id))
    return new Promise<void>(() => {})
  }
  // En la app instalada del iPhone una ventana aparte se abre en Safari (otra memoria):
  // ahí se usa la misma ventana, que sí vuelve a la app.
  if (isIosHomeScreenApp()) return goInPage()
  localStorage.setItem(STATE_KEY, `${id}.p`)
  const popup = window.open(authUrl(`${id}.p`), 'olivo-gmail', 'popup,width=480,height=680')
  if (!popup) return goInPage()
  return new Promise((resolve, reject) => {
    const bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null
    const finish = () => {
      if (hasGmailToken()) {
        cleanup()
        resolve()
        return true
      }
      const result = localStorage.getItem(RESULT_KEY)
      if (result) {
        cleanup()
        reject(new GmailAuthError(result === 'access_denied' ? 'No diste permiso para leer los correos.' : 'Google no dio el permiso. Inténtalo de nuevo.'))
        return true
      }
      return false
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === TOKEN_KEY || e.key === RESULT_KEY) finish()
    }
    if (bc) bc.onmessage = () => finish()
    window.addEventListener('storage', onStorage)
    const poll = setInterval(finish, 1000)
    const timeout = setTimeout(() => {
      cleanup()
      reject(new GmailAuthError('No llegó el permiso de Google. Inténtalo de nuevo.'))
    }, 5 * 60 * 1000)
    function cleanup() {
      clearInterval(poll)
      clearTimeout(timeout)
      window.removeEventListener('storage', onStorage)
      bc?.close()
    }
  })
}

/**
 * Se llama al arrancar la app: si venimos de Google, guarda el permiso.
 * - Ventana aparte ("popup"): avisa a Olivo y se cierra. No hay que mostrar la app.
 * - Página completa: limpia la dirección y deja la app en Ajustes (ahí se abre la importación).
 */
export function captureGmailRedirect(): 'popup' | 'page' | null {
  const hash = window.location.hash.slice(1)
  if (!/(^|&)(access_token|error)=/.test(hash)) return null
  const p = new URLSearchParams(hash)
  const state = p.get('state') ?? ''
  const expected = localStorage.getItem(STATE_KEY)
  localStorage.removeItem(STATE_KEY)
  const token = p.get('access_token')
  const valid = !!expected && state === expected
  if (token && valid) {
    const exp = Date.now() + (Number(p.get('expires_in')) || 3600) * 1000 - 60_000
    localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, exp } satisfies StoredToken))
  } else {
    localStorage.setItem(RESULT_KEY, p.get('error') ?? 'invalid')
  }
  if (state.endsWith('.p')) {
    try {
      const bc = new BroadcastChannel(CHANNEL)
      bc.postMessage('done')
      bc.close()
    } catch {
      /* sin BroadcastChannel: Olivo se entera por la memoria compartida */
    }
    window.history.replaceState(null, '', window.location.pathname)
    setTimeout(() => window.close(), 300)
    return 'popup'
  }
  const back = localStorage.getItem(RETURN_KEY)
  localStorage.removeItem(RETURN_KEY)
  // Solo rutas de la app (por ejemplo "plan/sri"); si no, Ajustes con la importación abierta.
  const route = back && /^[a-z]+(\/[a-z]+)?$/.test(back) ? back : null
  if (token && valid && !route) sessionStorage.setItem('olivo-gmail-open', '1')
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${route ?? 'ajustes'}`)
  return 'page'
}

/** ¿Hay que abrir la importación al llegar a Ajustes? (solo una vez, al volver de Google). */
export function consumeGmailOpenFlag(): boolean {
  const v = sessionStorage.getItem('olivo-gmail-open') === '1'
  sessionStorage.removeItem('olivo-gmail-open')
  return v
}

function getToken(): string | null {
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null') as StoredToken | null
    if (t && t.exp > Date.now()) return t.token
  } catch {
    /* permiso dañado: se pide de nuevo */
  }
  localStorage.removeItem(TOKEN_KEY)
  return null
}

export function hasGmailToken(): boolean {
  return getToken() !== null
}

export function forgetGmailToken(): void {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(STATE_KEY)
  localStorage.removeItem(RESULT_KEY)
}

export class GmailAuthError extends Error {}

async function api<T>(path: string): Promise<T> {
  const token = getToken()
  if (!token) throw new GmailAuthError('El permiso de Gmail venció. Conéctalo de nuevo.')
  let res: Response
  try {
    res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } })
  } catch (e) {
    throw new Error('No hay conexión a internet.', { cause: e })
  }
  if (res.status === 401) {
    forgetGmailToken()
    throw new GmailAuthError('El permiso de Gmail venció. Conéctalo de nuevo.')
  }
  if (res.status === 403) {
    const body = await res.text().catch(() => '')
    forgetGmailToken()
    if (/insufficient|scope/i.test(body)) {
      throw new GmailAuthError('Falta el permiso para ver tus correos. Al conectar, marca la casilla de Gmail.')
    }
    if (/has not been used|disabled|accessNotConfigured/i.test(body)) {
      throw new Error('La Gmail API no está habilitada en Google Cloud.')
    }
    throw new GmailAuthError('Google no dejó leer los correos. Conéctalo de nuevo.')
  }
  if (!res.ok) throw new Error('Gmail no respondió. Inténtalo en un rato.')
  return res.json() as Promise<T>
}

interface Part {
  mimeType?: string
  filename?: string
  headers?: { name: string; value: string }[]
  body?: { data?: string; attachmentId?: string; size?: number }
  parts?: Part[]
}
interface Message {
  id: string
  internalDate: string
  payload: Part
}

function decodeBase64Url(data: string, charset = 'utf-8'): string {
  const bin = atob(data.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return new TextDecoder('utf-8').decode(bytes)
  }
}

const header = (p: Part, name: string) => p.headers?.find((h) => h.name.toLowerCase() === name)?.value ?? ''

/** Busca el cuerpo HTML (o texto, si no hay HTML) dentro de las partes del correo. */
function findBody(p: Part, mime: string): string | null {
  if (p.mimeType === mime && p.body?.data) {
    const charset = /charset="?([\w-]+)/i.exec(header(p, 'content-type'))?.[1]
    return decodeBase64Url(p.body.data, charset)
  }
  for (const child of p.parts ?? []) {
    const found = findBody(child, mime)
    if (found !== null) return found
  }
  return null
}

export interface FoundEmail {
  id: string
  receivedAt: Date
  parsed: ParsedEmail
}

/**
 * Trae los correos de los bancos y del rol de pagos desde `since`,
 * sin los que ya se revisaron, ya leídos y listos para proponer.
 */
export async function fetchBankEmails(
  since: Date,
  skipIds: Set<string>,
  onProgress?: (done: number, total: number) => void,
): Promise<FoundEmail[]> {
  const ids: string[] = []
  let pageToken: string | undefined
  do {
    const q = new URLSearchParams({ q: gmailQuery(since), maxResults: '100' })
    if (pageToken) q.set('pageToken', pageToken)
    const page = await api<{ messages?: { id: string }[]; nextPageToken?: string }>(`/messages?${q}`)
    for (const m of page.messages ?? []) if (!skipIds.has(m.id)) ids.push(m.id)
    pageToken = page.nextPageToken
  } while (pageToken && ids.length < 300)

  const out: FoundEmail[] = []
  let done = 0
  onProgress?.(0, ids.length)
  // De 5 en 5 para no saturar la conexión del teléfono.
  for (let i = 0; i < ids.length; i += 5) {
    const batch = await Promise.all(ids.slice(i, i + 5).map((id) => api<Message>(`/messages/${id}?format=full`)))
    for (const m of batch) {
      const body = findBody(m.payload, 'text/html') ?? findBody(m.payload, 'text/plain') ?? ''
      const receivedAt = new Date(Number(m.internalDate))
      const parsed = parseBankEmail({ from: header(m.payload, 'from'), subject: header(m.payload, 'subject'), body, receivedAt })
      if (parsed) out.push({ id: m.id, receivedAt, parsed })
    }
    done += batch.length
    onProgress?.(done, ids.length)
  }
  return out.sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime())
}

/** Adjuntos .xml de un correo (facturas electrónicas). */
function xmlParts(p: Part, out: Part[] = []): Part[] {
  if (p.filename && /\.xml$/i.test(p.filename) && (p.body?.size ?? 0) < 2_000_000) out.push(p)
  for (const child of p.parts ?? []) xmlParts(child, out)
  return out
}

export interface FoundInvoiceEmail {
  id: string
  xmls: string[]
}

/**
 * Busca correos con facturas electrónicas (adjunto XML) desde `since` y baja sus XML.
 * Solo lee los adjuntos .xml; los correos ya revisados (`skipIds`) no se vuelven a abrir.
 */
export async function fetchInvoiceEmails(
  since: Date,
  skipIds: Set<string>,
  onProgress?: (done: number, total: number) => void,
): Promise<FoundInvoiceEmail[]> {
  const after = `${since.getFullYear()}/${since.getMonth() + 1}/${since.getDate()}`
  const ids: string[] = []
  let pageToken: string | undefined
  do {
    const q = new URLSearchParams({ q: `filename:xml after:${after}`, maxResults: '100' })
    if (pageToken) q.set('pageToken', pageToken)
    const page = await api<{ messages?: { id: string }[]; nextPageToken?: string }>(`/messages?${q}`)
    for (const m of page.messages ?? []) if (!skipIds.has(m.id)) ids.push(m.id)
    pageToken = page.nextPageToken
  } while (pageToken && ids.length < 600)

  const out: FoundInvoiceEmail[] = []
  let done = 0
  onProgress?.(0, ids.length)
  for (let i = 0; i < ids.length; i += 5) {
    const batch = await Promise.all(
      ids.slice(i, i + 5).map(async (id) => {
        const m = await api<Message>(`/messages/${id}?format=full`)
        const xmls: string[] = []
        for (const part of xmlParts(m.payload)) {
          if (part.body?.data) xmls.push(decodeBase64Url(part.body.data))
          else if (part.body?.attachmentId) {
            const att = await api<{ data?: string }>(`/messages/${id}/attachments/${part.body.attachmentId}`)
            if (att.data) xmls.push(decodeBase64Url(att.data))
          }
        }
        return { id, xmls }
      }),
    )
    out.push(...batch)
    done += batch.length
    onProgress?.(done, ids.length)
  }
  return out
}
