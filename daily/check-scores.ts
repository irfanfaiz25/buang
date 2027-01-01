import RAPIER from '@dimforge/rapier3d-compat'
import { CHALLENGE_VERSION } from '../src/game/challenge-link'
import { decodeThrows } from '../src/game/log-code'
import { playLog } from '../src/game/round-log'
import expected from '../tools/same-score/expected.json'
import { SEEDS, outcomeOf } from '../tools/same-score/rounds'
import type { Work } from '../worker/daily/check'

/** More than this in one run waits for the next one. */
const MAX_ANSWERS = 40

export type Ask = (init?: RequestInit) => Promise<unknown>

/** Plays the round again and says whether it gives this score. */
export function isRight({ seed, score, throws }: Pick<Work['scores'][number], 'seed' | 'score' | 'throws'>): boolean {
  const list = decodeThrows(throws)
  const round = list && playLog({ seed, throws: list })
  if (!round) return false
  const right = round.score === score
  round.dispose()
  return right
}

/** A computer that counts differently must not judge anybody. */
export function countsTheSame(): boolean {
  return SEEDS.every((seed, i) => JSON.stringify(outcomeOf(seed)) === JSON.stringify(expected.rounds[i]))
}

/** Checks the best scores until none is waiting: below a made-up one, the next comes up. */
export async function checkScores(ask: Ask): Promise<{ right: number; wrong: number }> {
  await RAPIER.init()
  if (!countsTheSame()) throw new Error('This computer plays the test rounds differently. Nothing was judged.')
  const total = { right: 0, wrong: 0 }
  for (let i = 0; i < MAX_ANSWERS; i++) {
    const { version, scores } = (await ask()) as Work
    if (version !== CHALLENGE_VERSION) throw new Error(`The server has rules ${version}, this is ${CHALLENGE_VERSION}. Nothing was judged.`)
    const verdicts: object[] = []
    let failure: unknown
    for (const waiting of scores) {
      const { day, id, score } = waiting
      let right = false
      try {
        right = isRight(waiting)
      } catch (error) {
        // No phone can have finished this round either. The physics may be damaged now, so the others wait for the next run.
        failure = error
      }
      total[right ? 'right' : 'wrong']++
      verdicts.push({ day, id, score, right })
      if (failure) break
    }
    await ask({ method: 'POST', body: JSON.stringify({ verdicts }) })
    if (failure) throw failure
    if (scores.length === 0) break
  }
  return total
}
