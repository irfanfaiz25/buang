import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, describe, expect, it } from 'vitest'
import { standing, type Board } from '../src/game/board'
import { decodeThrows, encodeThrows, highestScore, MAX_LOG_LENGTH } from '../src/game/log-code'
import { MAX_NAME, nameProblem, suggestName, toBlocked } from '../src/game/names'
import { createRandom } from '../src/game/random'
import { playLog } from '../src/game/round-log'
import { play } from '../tools/same-score/rounds'

describe('throws as text', () => {
  beforeAll(() => RAPIER.init())

  it('give the same round back', () => {
    const log = play(5)
    const round = playLog(log)!
    const code = encodeThrows(log.throws)
    const again = playLog({ seed: round.seed, throws: decodeThrows(code)! })!
    expect(again.score).toBe(round.score)
    expect(round.score).toBeGreaterThan(0)
    expect(round.score).toBeLessThanOrEqual(highestScore(round.throws.length))
    expect(code.length).toBeLessThan(MAX_LOG_LENGTH)
    again.dispose()
    round.dispose()
  })

  it('refuse what nobody can throw', () => {
    const good = { tick: 0, speed: 4, yaw: 0, spin: 0, squeeze: 1 }
    expect(decodeThrows(encodeThrows([good, { ...good, tick: 24 }]))).toHaveLength(2)
    const wrong = [[], [{ ...good, tick: 5 }], [good, { ...good, tick: 23 }], [good, { ...good, tick: 2700 }], [{ ...good, speed: 60 }], [{ ...good, squeeze: 2 }], [{ ...good, yaw: 3 }]]
    for (const throws of wrong) expect(decodeThrows(encodeThrows(throws)), JSON.stringify(throws)).toBeNull()
    for (const code of ['', 'x', '!!', '0'.repeat(MAX_LOG_LENGTH + 1)]) expect(decodeThrows(code)).toBeNull()
  })
})

describe('names', () => {
  it('suggests names that are allowed', () => {
    const random = createRandom(1)
    for (let i = 0; i < 500; i++) {
      const name = suggestName(random)
      expect(name.length).toBeLessThanOrEqual(MAX_NAME)
      expect(nameProblem(name), name).toBeNull()
    }
  })

  it('leaves ordinary names alone', () => {
    for (const name of ['Santai Aja', 'Kasur Empuk', 'Ani Gerald', 'Munazir', 'Asuransi', 'Perekat', 'Babinsa', 'Krisis', 'Titik', 'Si Pukis', 'Éka ❤️', '田中さん', 'R2D2', 'Kos 2027', 'A B C', 'Coline']) {
      expect(nameProblem(name), name).toBeNull()
    }
  })

  it('refuses rude, private and empty ones', () => {
    for (const name of ['kontol', 'K0NT0L kuda', 'koontooll', 'k o n t o l', 'k.o.n.t.o.l', 'si asu', '4su', 'anj1ng', 'FUCK you', 'bångsat', 'nigger', 'tai']) expect(nameProblem(name), name).toBe('rude')
    for (const name of ['08123456789', '0812-345-678', 'a@b', 'www.judi', 'judi.com']) expect(nameProblem(name), name).toBe('private')
    for (const name of ['', '  ', 'ab', '...', '\u200b\u200b\u200b']) expect(nameProblem(name), name).toBe('short')
  })

  it('refuses words the owner added, however they are written', () => {
    const blocked = [toBlocked('Kampret')!, toBlocked('sapi')!]
    for (const name of ['kampret', 'Si K4MPRET', 'kaampreett 2', 's a p i', 'Sapiku']) expect(nameProblem(name, blocked), name).toBe('rude')
    expect(nameProblem('Kampus', blocked)).toBeNull()
    for (const word of ['', 'ab', 'aaab', 'dua kata', '田中', 'x'.repeat(5), 'abcdefghijklmnopqrstu']) expect(toBlocked(word), word).toBeNull()
  })
})

describe('standing', () => {
  const top = Array.from({ length: 20 }, (_, i) => ({ id: `p${i}`, name: 'x', score: 3000 - i * 50, checked: 0 as const }))
  const board: Board = { day: '2027-01-05', players: 101, top, steps: [[30, 1], [29, 2], [25, 17], [10, 11], [5, 70]], leader: null, yesterday: null }

  it('reads the place from the list', () => {
    expect(standing(board, 'p0', 3000)).toEqual({ rank: 1, exact: true, better: 100 })
    expect(standing(board, 'p19', 2050)).toEqual({ rank: 20, exact: true, better: 81 })
  })

  it('works out the others', () => {
    expect(standing(board, 'me', 1099)).toMatchObject({ rank: 21, exact: false, better: 80 })
    expect(standing(board, 'me', 1000)).toMatchObject({ rank: 31, exact: false })
    expect(standing(board, 'me', 500)).toMatchObject({ rank: 101, better: 0 })
  })

  it('says no percentage for a handful of players', () => {
    expect(standing({ ...board, players: 19 }, 'p0', 3000).better).toBeUndefined()
  })
})
