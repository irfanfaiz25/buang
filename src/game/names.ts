import { MAX_NAME, cleanName } from './challenge'

export const MIN_NAME = 3

const FIRST = ['Anak Kos', 'Raja Kresek', 'Ratu Kresek', 'Juru Remas', 'Jagoan Tong', 'Pendekar Tong', 'Sultan Kaleng', 'Kapten Kertas', 'Tukang Buang', 'Bos Kosan', 'Dewa Sentil', 'Pawang Kipas']

/** A name to start with, so nobody has to type. */
export const suggestName = (random: () => number = Math.random) =>
  `${FIRST[Math.floor(random() * FIRST.length)]} ${1 + Math.floor(random() * 99)}`

/** Blocked anywhere in a word. */
const ROOTS = ['kontol', 'memek', 'ngentot', 'entot', 'jembut', 'pepek', 'bangsat', 'bajingan', 'anjing', 'anying', 'goblok', 'goblog', 'tolol', 'jancok', 'jancuk', 'cukimai', 'pantek', 'kimak', 'lonte', 'pelacur', 'ngewe', 'colmek', 'bokep', 'toket', 'kenthu', 'fuck', 'bitch', 'cunt', 'faggot', 'whore', 'slut', 'porn', 'vagina', 'hitler']
/** Blocked only as a whole word, because they are part of harmless ones: santai, kasur, perekat. */
const WORDS = ['tai', 'taik', 'asu', 'babi', 'perek', 'puki', 'itil', 'ewe', 'coli', 'sange', 'peler', 'pler', 'tetek', 'titit', 'bego', 'anus', 'penis', 'shit', 'dick', 'cock', 'sex', 'seks', 'nazi', 'rape', 'nigger', 'nigga']

const LOOKALIKES: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' }
/** Repeated letters count as one: "koontooll". */
const squash = (text: string) => text.replace(/(.)\1+/gu, '$1')
const roots = ROOTS.map(squash)
const words = new Set(WORDS.map(squash))

/** The words in a name as they sound, whatever they were written with. */
function wordsIn(name: string): string[] {
  const plain = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[0134578@$!]/g, (char) => LOOKALIKES[char] ?? char)
  // Also letters with something in between: "k o n t o l", "k.o.n.t.o.l".
  const joined = plain.replace(/(?<![a-z])([a-z])[^a-z]+(?=[a-z](?![a-z]))/g, '$1')
  return joined.split(/[^a-z]+/).filter(Boolean).map(squash)
}

const isRude = (name: string, blocked: readonly string[]) =>
  wordsIn(name).some((word) => words.has(word) || roots.some((root) => word.includes(root)) || blocked.some((part) => word.includes(part)))

/** A word the owner wants to block, as it is compared. Null when it is not one word of some length. */
export function toBlocked(raw: string): string | null {
  const [word, ...more] = wordsIn(raw)
  return word && more.length === 0 && word.length >= MIN_NAME && word.length <= MAX_NAME ? word : null
}

/** An address or phone number. Everybody can read the list. */
const isPrivate = (name: string) => /(\d[\s.-]*){7}|@\S|https?:|www\.|\.(com|id|net|org)\b/i.test(name)

export type NameProblem = 'short' | 'rude' | 'private'

/** What is wrong with a name for the public list. It cannot catch everything, so the owner can block more words. */
export function nameProblem(raw: string, blocked: readonly string[] = []): NameProblem | null {
  const name = cleanName(raw)
  if ([...name].length < MIN_NAME || !/[\p{L}\p{N}]/u.test(name)) return 'short'
  return isPrivate(name) ? 'private' : isRude(name, blocked) ? 'rude' : null
}

export { MAX_NAME, cleanName }
