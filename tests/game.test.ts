import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, expect, it } from 'vitest'
import { FINALE } from '../src/game/config'
import { Game } from '../src/game/game'

beforeAll(() => RAPIER.init())

/** A flick straight up, as the browser reports it. */
function flick(game: Game, t: number) {
  game.press({ t, x: 200, y: 600 })
  for (let i = 1; i <= 5; i++) game.move({ t: t + i * 16, x: 200, y: 600 - i * 28 })
  game.release({ t: t + 90, x: 200, y: 450 })
}

it('shows the result a moment after the round is over, once', () => {
  const game = new Game()
  const screens: string[] = []
  game.subscribe(() => screens.push(game.view.screen))
  let doneFor = 0
  flick(game, 0)
  for (let frame = 0; frame < 60 * 60 && game.view.screen === 'play'; frame++) {
    if (frame % 90 === 0) flick(game, 1000 + frame * 16)
    game.frame(1 / 60)
    if (game.round.phase === 'done') doneFor += 1 / 60
  }
  expect(game.view.screen).toBe('result')
  expect(doneFor).toBeGreaterThan(FINALE.sigh - 0.05)
  expect(doneFor).toBeLessThan(FINALE.celebrate + 0.1)
  expect(game.pace).toBe(1)
  expect(screens.filter((screen) => screen === 'result')).toHaveLength(1)
  expect(game.view.result?.throws).toBe(game.round.throws.length)
  game.restart()
  expect(game.view.screen).toBe('play')
  expect(game.round.phase).toBe('ready')
})

it('forgets a pending result when the player starts again', () => {
  const game = new Game()
  flick(game, 0)
  while (game.round.phase !== 'done') game.frame(1 / 60)
  expect(game.view.screen).toBe('play')
  game.restart()
  for (let i = 0; i < 120; i++) game.frame(1 / 60)
  expect(game.view.screen).toBe('play')
})
