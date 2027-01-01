import { Group, Quaternion, Vector3, type Mesh } from 'three'
import { HAND, ITEMS } from '../../game/config'
import type { Game } from '../../game/game'
import type { Round } from '../../game/round'
import { sound } from '../../audio/sound'
import type { Assets } from '../assets'
import { OPENING_SECONDS, cracklesBetween, openingMotion } from '../opening-motion'
import { HOLDS, bend, holdAt, leftHand } from './hand-rig'

/** The middle of the sheet when it is shown, compared to where items are held (m). */
const SHOWN = new Vector3(0, 0.07, -0.04)
/** Where the right hand holds the sheet, from its middle. */
const EDGE = new Vector3(0.064, -0.02, 0.004)
/** Half the room between the hands around the ball, so their fingers do not cross, and how much pressing takes away. */
const GAP = 0.026
const PRESS = 0.012
/** How far the sheet leans back towards the player's eyes (rad). */
const LEAN = -0.35
const AWAY = 0.5
/** Pressing the screen hurries the hands, so the opening never keeps a throw waiting. */
const HURRY = 7

const X = new Vector3(1, 0, 0)

/**
 * The start of a round: two hands crumple a sheet of paper into the first item. Only a picture.
 * The game does not wait for it: a throw ends it at once.
 */
export class Opening {
  /** Add this to the scene. */
  readonly group = new Group()
  private readonly left
  private readonly page: Mesh
  private round: Round | null = null
  private time = OPENING_SECONDS
  private readonly place = new Vector3()
  private readonly edge = new Vector3()
  private readonly center = new Vector3()
  private readonly turn = new Quaternion()

  constructor(private readonly assets: Assets) {
    this.left = leftHand(assets.hand)
    this.page = assets.page
    this.group.add(this.left.mirror, this.page)
    this.group.visible = false
  }

  /**
   * Moves the scene on. Returns where the right hand's work is, or null when the opening is over and
   * the hand is free. ball tells whether the right hand already holds the real item.
   */
  update(game: Game, delta: number): { place: Vector3; heldRadius: number; ball: boolean } | null {
    if (game.view.screen !== 'play') {
      this.round = null
      return this.stop()
    }
    if (game.round !== this.round) {
      this.round = game.round
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
      this.time = calm || game.round.item !== 'paper' ? OPENING_SECONDS : 0
    }
    const before = this.time
    // A slow first frame must not skip the scene.
    this.time += Math.min(delta, 0.05) * (game.holding ? HURRY : 1)
    if (this.time >= OPENING_SECONDS || game.round.phase !== 'ready') return this.stop()
    if (cracklesBetween(before, this.time)) sound.squeeze('paper')
    return this.draw()
  }

  private stop() {
    this.time = OPENING_SECONDS
    this.group.visible = false
    return null
  }

  private draw() {
    const { hand } = this.assets
    const { rise, crumple, press, leave, ball } = openingMotion(this.time)
    const { page: sheet, open } = hand.grips
    const around = hand.grips['paper-loose']
    this.group.visible = true

    const { place } = this
    place.set(HAND.x, HAND.y - (1 - rise) * AWAY, HAND.z).addScaledVector(SHOWN, 1 - crumple)

    this.page.visible = !ball
    this.page.position.copy(place)
    this.turn.setFromAxisAngle(X, LEAN)
    this.page.quaternion.copy(this.turn)
    // Through a bowl to a ball.
    this.page.morphTargetInfluences![0] = 4 * crumple * (1 - crumple) * 0.9
    this.page.morphTargetInfluences![1] = crumple * crumple

    // Both hands go from the edges of the sheet to the sides of the ball.
    const gap = (GAP - press * PRESS) * crumple
    this.edge.copy(EDGE).applyQuaternion(this.turn).multiplyScalar(1 - crumple)
    this.center.lerpVectors(sheet.center, around.center, crumple)
    // They stay a little open around the ball; at the end the right hand closes to its normal grip.
    const loose = 0.35 * crumple * (1 - press * 0.6)
    const right = (1 - leave) * gap
    bend(sheet, around, crumple, open, loose * (1 - leave))
    holdAt(hand, this.edge.setX(this.edge.x + right).add(place), HOLDS.paper, this.center)

    const { left } = this
    bend(left.hand.grips.page, left.hand.grips['paper-loose'], crumple, left.hand.grips.open, loose + leave * 0.5)
    this.edge.x += gap - right + leave * 0.12
    this.edge.y -= leave * AWAY
    holdAt(left.hand, this.edge, HOLDS.paper, this.center)
    return { place, heldRadius: ITEMS.paper.radius[0] * crumple, ball }
  }
}
