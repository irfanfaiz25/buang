import { MathUtils, Vector3, type Camera } from 'three'
import { BIN, BIN_SPOTS, CAMERA } from '../game/config'
import type { Film } from '../game/film'

/** Width divided by height of the video. */
export const FILM_ASPECT = 9 / 16

/** How far the camera flies along with the throw, as a share of the way to the bin. */
const CHASE = 0.55
/** How quickly it turns after the item. Low enough to smooth out bounces. */
const TURN = 9
/** Where the slow shot and the end card are filmed from, seen from the middle of the bin's floor. High enough to look into it. */
const CLOSE = { x: 0.4, y: 1.08, z: 0.62 }
/** How far it circles around the bin meanwhile (rad per second). */
const CIRCLE = 0.09
const FOV = { throw: 52, again: 50, card: 50 }

const smooth = (t: number) => t * t * (3 - 2 * t)

/** Films the best throw. */
export class FilmCamera {
  private readonly aim = new Vector3()
  private readonly wanted = new Vector3()
  private film: Film | null = null

  /** Places the camera for this moment and returns its field of view for a screen of this shape. */
  follow(camera: Camera, film: Film, aspect: number, delta: number): number {
    const { x, z } = BIN_SPOTS[film.record.spot]
    const item = film.item.body.translation()
    const { shot, age, flown } = film
    let fov: number = FOV[shot]
    if (shot === 'throw') {
      const way = smooth(flown) * CHASE
      camera.position.set(x * way, MathUtils.lerp(CAMERA.y, 0.95, way), z * way)
      // From the item in the hand to the bin it falls into.
      this.wanted.set(x, BIN.height + 0.2, z).lerp(item as Vector3, 0.55 * (1 - flown * 0.5))
      if (this.film !== film) this.aim.copy(this.wanted)
      this.film = film
      this.aim.lerp(this.wanted, 1 - Math.exp(-delta * TURN))
    } else {
      const turn = (shot === 'card' ? 0.25 : 0) + age * CIRCLE
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
      camera.position.set(x + CLOSE.x * cos - CLOSE.z * sin, CLOSE.y, z + CLOSE.z * cos + CLOSE.x * sin)
      this.aim.set(x, BIN.height + 0.06, z)
      // A slow push towards the bin.
      fov -= Math.min(age, 3) * 1.5
    }
    camera.lookAt(this.aim)
    return fovFor(fov, aspect)
  }
}

/** The video cuts the top and bottom off a taller screen. Widens the view so that it still shows fov. */
export function fovFor(fov: number, aspect: number): number {
  const shown = Math.min(1, aspect / FILM_ASPECT)
  return 2 * MathUtils.RAD2DEG * Math.atan(Math.tan((fov / 2) * MathUtils.DEG2RAD) / shown)
}
