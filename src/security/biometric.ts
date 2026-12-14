import { base64UrlToBytes, bytesToBase64Url } from '../lib/applock'

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))

/** ¿El teléfono tiene Face ID / Touch ID disponible para la web? */
export async function biometricAvailable(): Promise<boolean> {
  try {
    return typeof window.PublicKeyCredential !== 'undefined' && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

/** Registra Face ID para esta app en este teléfono. Devuelve el id de la credencial. */
export async function enrollBiometric(label: string): Promise<string> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: random(32),
      rp: { name: 'Mis Finanzas' },
      user: { id: random(16), name: label, displayName: label },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60_000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null
  if (!cred) throw new Error('No se pudo configurar Face ID.')
  return bytesToBase64Url(new Uint8Array(cred.rawId))
}

/** Pide Face ID. Lanza un error si se cancela o no se reconoce. */
export async function verifyBiometric(credId: string): Promise<void> {
  const res = await navigator.credentials.get({
    publicKey: {
      challenge: random(32),
      allowCredentials: [{ type: 'public-key', id: base64UrlToBytes(credId) as BufferSource }],
      userVerification: 'required',
      timeout: 60_000,
    },
  })
  if (!res) throw new Error('No se pudo verificar.')
}
