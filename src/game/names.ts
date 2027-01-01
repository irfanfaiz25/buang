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

function isRude(name: string): boolean {
  const plain = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[0134578@$!]/g, (char) => LOOKALIKES[char] ?? char)
  // Also letters with something in between: "k o n t o l", "k.o.n.t.o.l".
  const joined = plain.replace(/(?<![a-z])([a-z])[^a-z]+(?=[a-z](?![a-z]))/g, '$1')
  return joined.split(/[^a-z]+/).map(squash).some((word) => words.has(word) || roots.some((root) => word.includes(root)))
}

/** An address or phone number. Everybody can read the list. */
const isPrivate = (name: string) => /(\d[\s.-]*){7}|@\S|https?:|www\.|\.(com|id|net|org)\b/i.test(name)

export type NameProblem = 'short' | 'rude' | 'private'

/** What is wrong with a name for the public list. It cannot catch everything. */
export function nameProblem(raw: string): NameProblem | null {
  const name = cleanName(raw)
  if ([...name].length < MIN_NAME || !/[\p{L}\p{N}]/u.test(name)) return 'short'
  return isPrivate(name) ? 'private' : isRude(name) ? 'rude' : null
}

export { MAX_NAME, cleanName }
