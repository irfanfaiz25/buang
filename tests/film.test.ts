import RAPIER from '@dimforge/rapier3d-compat'
import { PerspectiveCamera, Vector3 } from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { BIN, BIN_SPOTS, FURNITURE, ROOM, STEP, type BinSpot, type Box, type ItemKind } from '../src/game/config'
import { Film, type Shot } from '../src/game/film'
import { toThrow } from '../src/game/gesture'
import type { ThrowRecord } from '../src/game/round'
import { FILM_ASPECT, FilmCamera, fovFor } from '../src/ui/film-camera'
import { aimAt, idealFlick } from './helpers'
import { THROW } from '../src/game/config'

beforeAll(() => RAPIER.init())

function goodThrow(kind: ItemKind, spot: BinSpot): ThrowRecord {
  const input = toThrow({ speed: idealFlick(kind, spot, 1)!, angle: aimAt(spot) / THROW.yawScale, curve: 0 }, 1, 0)
  return { index: 0, kind, input, spot, tick: 0, score: { points: 250, bounces: 0, clean: true, combo: 1.5, reward: false } }
}

/** Plays a film as a screen with this many frames a second does. */
function play(film: Film, fps: number, onFrame: (dt: number) => void = () => {}) {
  const shots: Shot[] = []
  const hits = new Set<object>()
  let seconds = 0
  for (let rest = 0; !film.done && seconds < 30; seconds += 1 / fps) {
    film.advance(1 / fps)
    for (rest += film.pace / fps; rest >= STEP; rest -= STEP) film.step()
    if (shots[shots.length - 1] !== film.shot) shots.push(film.shot)
    if (film.hit) hits.add(film.hit)
    onFrame(1 / fps)
  }
  film.dispose()
  return { shots, hits: hits.size, seconds }
}

const THROWS = (['near', 'middle', 'far'] as const).flatMap((spot) => (['paper', 'can'] as const).map((kind) => [kind, spot] as const))

describe('film', () => {
  it.each(THROWS)('shows a %s going in twice at the %s bin, then the card', (kind, spot) => {
    for (const fps of [60, 30]) {
      const film = new Film(goodThrow(kind, spot))
      const { length } = film
      const { shots, hits, seconds } = play(film, fps)
      expect(shots).toEqual(['throw', 'again', 'card'])
      expect(hits).toBe(2)
      expect(Math.abs(seconds - length)).toBeLessThan(0.25)
      // Long enough for apps that refuse very short clips, short enough to be watched.
      expect(length).toBeGreaterThan(5)
      expect(length).toBeLessThan(11)
    }
  })

  it.each(THROWS)('falls in at the moment it is celebrated: %s, %s', (kind, spot) => {
    const film = new Film(goodThrow(kind, spot))
    while (!film.hit) film.step()
    const { x, y, z } = film.item.body.translation()
    expect(Math.hypot(x - BIN_SPOTS[spot].x, z - BIN_SPOTS[spot].z)).toBeLessThan(BIN.topRadius)
    expect(Math.abs(y - BIN.height)).toBeLessThan(0.15)
    film.dispose()
  })
})

describe('film camera', () => {
  it.each(THROWS)('stays in the room and keeps %s and the %s bin in the picture', (kind, spot) => {
    const film = new Film(goodThrow(kind, spot))
    const camera = new PerspectiveCamera(50, FILM_ASPECT, 0.05, 20)
    const director = new FilmCamera()
    const boxes: Box[] = Object.values(FURNITURE).flatMap(({ parts }) => Object.values(parts) as Box[])
    play(film, 60, (dt) => {
      if (film.done) return
      camera.fov = director.follow(camera, film, FILM_ASPECT, dt)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const { x, y, z } = camera.position
      expect(Math.abs(x)).toBeLessThan(ROOM.halfWidth - 0.1)
      expect(z).toBeGreaterThan(ROOM.back + 0.1)
      const inside = ({ x: bx, y: by, z: bz }: Box) => x > bx[0] - 0.05 && x < bx[1] + 0.05 && y > by[0] && y < by[1] + 0.05 && z > bz[0] - 0.05 && z < bz[1] + 0.05
      expect(boxes.some(inside)).toBe(false)
      const rim = new Vector3(BIN_SPOTS[spot].x, BIN.height, BIN_SPOTS[spot].z).project(camera)
      expect(Math.max(Math.abs(rim.x), Math.abs(rim.y))).toBeLessThan(0.9)
    })
  })

  it('shows the same on a tall phone, whose picture is cut, as on a wide screen', () => {
    expect(fovFor(50, FILM_ASPECT)).toBeCloseTo(50)
    expect(fovFor(50, 16 / 9)).toBeCloseTo(50)
    expect(fovFor(50, 9 / 20)).toBeGreaterThan(58)
  })
})
