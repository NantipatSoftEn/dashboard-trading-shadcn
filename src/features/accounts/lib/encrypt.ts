/**
 * Encrypt an MT5 investor password for mt5-sync.
 *
 * The public key comes from trading.sync_keys (base64 DER SubjectPublicKeyInfo, made by
 * mt5-sync on the PC). Only the PC holds the private key, so the result can't be read
 * back from the browser or from Supabase. RSA-OAEP with SHA-256 must match sync_mt5.py.
 */
export async function encryptPassword(
  password: string,
  publicKeyBase64: string
): Promise<string> {
  const der = Uint8Array.from(atob(publicKeyBase64.trim()), (c) =>
    c.charCodeAt(0)
  )
  const key = await crypto.subtle.importKey(
    'spki',
    der,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt']
  )
  const cipher = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    key,
    new TextEncoder().encode(password)
  )
  let binary = ''
  for (const byte of new Uint8Array(cipher)) binary += String.fromCharCode(byte)
  return btoa(binary)
}
