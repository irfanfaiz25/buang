export interface SignInEnv {
  /** Like "name.cloudflareaccess.com". */
  ACCESS_TEAM?: string
  /** The AUD tag of the Access application that protects /admin. */
  ACCESS_AUD?: string
  /** Only in .dev.vars on a computer of a developer, and ignored when ACCESS_TEAM is set. */
  ADMIN_WITHOUT_SIGN_IN?: string
}

type Key = JsonWebKey & { kid?: string }
const ALGORITHM = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
/** Access changes its keys every few weeks, and tokens with an unknown key must not cause a request each (ms). */
const KEYS_LAST = 60 * 60_000
const KEYS_AT_LEAST = 60_000
let known: { team: string; keys: Key[]; at: number } | undefined

/**
 * Cloudflare Access asks who somebody is before a request gets here, and signs its answer. That is
 * checked again, because the game can also be reached at an address that Access does not protect.
 */
export async function isOwner(request: Request, env: SignInEnv, now: number): Promise<boolean> {
  const { ACCESS_TEAM: team, ACCESS_AUD: audience } = env
  if (!team) return env.ADMIN_WITHOUT_SIGN_IN === 'yes'
  const token = request.headers.get('cf-access-jwt-assertion')
  if (!token || !audience) return false
  const [head, body, signature, ...rest] = token.split('.')
  if (!head || !body || !signature || rest.length > 0) return false
  try {
    const { alg, kid } = readPart(head) as { alg?: string; kid?: string }
    if (alg !== 'RS256' || !kid) return false
    const key = await findKey(team, kid, now)
    if (!key) return false
    const publicKey = await crypto.subtle.importKey('jwk', key, ALGORITHM, false, ['verify'])
    const signed = new TextEncoder().encode(`${head}.${body}`)
    if (!(await crypto.subtle.verify(ALGORITHM.name, publicKey, toBytes(signature), signed))) return false
    const { iss, aud, exp, nbf } = readPart(body) as { iss?: string; aud?: string | string[]; exp?: number; nbf?: number }
    const seconds = now / 1000
    return iss === `https://${team}` && [aud].flat().includes(audience) && typeof exp === 'number' && exp > seconds && (nbf ?? 0) <= seconds + 60
  } catch (error) {
    console.error(error)
    return false
  }
}

const toBytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0))
const readPart = (text: string): unknown => JSON.parse(new TextDecoder().decode(toBytes(text)))

async function findKey(team: string, kid: string, now: number): Promise<Key | undefined> {
  const find = () => known?.keys.find((key) => key.kid === kid)
  const age = known?.team === team ? now - known.at : Infinity
  if (age < KEYS_AT_LEAST || (age < KEYS_LAST && find())) return find()
  const answer = await fetch(`https://${team}/cdn-cgi/access/certs`)
  if (!answer.ok) throw new Error(`Keys of Access: ${answer.status}`)
  known = { team, keys: ((await answer.json()) as { keys: Key[] }).keys, at: now }
  return find()
}
