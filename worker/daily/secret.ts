import { toBase32 } from '../../src/game/base32'
import { numberOf, type DailyRound } from '../../src/game/daily'
import { isList } from '../../src/game/lists'

/** Who sent something, for which list, and since when they have this ticket. */
export interface Ticket {
  day: string
  id: string
  /** Seconds. */
  issued: number
}

const ID_BYTES = 10
const SIGNATURE_BYTES = 16

/** The same text and secret always give the same bytes, and nobody can work them out without the secret. */
async function sign(secret: string, text: string): Promise<Uint8Array> {
  const encode = (value: string) => new TextEncoder().encode(value)
  const key = await crypto.subtle.importKey('raw', encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encode(text)))
}

const signature = async (secret: string, ticket: string) => toBase32((await sign(secret, `ticket:${ticket}`)).subarray(0, SIGNATURE_BYTES))

export const seedOf = async (secret: string, day: string) => new DataView((await sign(secret, `seed:${day}`)).buffer).getUint32(0)

/** A new player on this list. Needs no database, so it also works when that is used up. */
export async function newToken(secret: string, day: string, now: number): Promise<string> {
  const id = toBase32(crypto.getRandomValues(new Uint8Array(ID_BYTES)))
  const ticket = `${day}.${id}.${Math.floor(now / 1000)}`
  return `${ticket}.${await signature(secret, ticket)}`
}

/** The round of the day with a new token. */
export async function handOut(secret: string, day: string, now: number): Promise<DailyRound> {
  return { day, number: numberOf(day), seed: await seedOf(secret, day), token: await newToken(secret, day, now) }
}

/** Null for a token that this server did not make. */
export async function readTicket(secret: string, token: string): Promise<Ticket | null> {
  if (token.length > 100) return null
  const [day, id, issued, signed, ...rest] = token.split('.')
  if (!isList(day) || !id || !issued || !signed || rest.length > 0) return null
  const expected = await signature(secret, `${day}.${id}.${issued}`)
  return isSame(signed, expected) ? { day, id, issued: Number(issued) } : null
}

/** Takes equally long wherever the texts differ, so the time says nothing about the right one. */
export function isSame(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let difference = 0
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return difference === 0
}
