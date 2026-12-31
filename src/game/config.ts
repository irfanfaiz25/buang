/** Every number that shapes how a throw feels. Units: metres, seconds, CSS pixels. */

export const STEP = 1 / 60
export const GRAVITY = 9.81

export const ROOM = { halfWidth: 1.6, height: 2.7, back: -4.7, front: 1 }

export const BIN = { topRadius: 0.19, bottomRadius: 0.15, height: 0.38, wall: 0.012 }

export type BinSpot = 'near' | 'middle' | 'far'
export const BIN_SPOTS: Record<BinSpot, { x: number; z: number }> = {
  near: { x: -0.25, z: -2 },
  middle: { x: 0, z: -3 },
  far: { x: 0.4, z: -4 },
}

export const CAMERA = { y: 1.05, pitch: -0.21, fov: 55 }
/** Where the item is held, and therefore where a throw starts. */
export const HAND = { x: 0, y: 0.73, z: -0.55 }

export const GESTURE = {
  /** Only this last part of the gesture decides the throw (ms). */
  window: 100,
  /** Slower flicks keep the item in hand (px/s). */
  minSpeed: 250,
  maxSpeed: 4000,
  /** Flicks further from straight up than this are cancelled (rad). */
  maxAngle: 1.2,
  squeezeSeconds: 0.8,
}

export const THROW = {
  minSpeed: 3,
  maxSpeed: 7.4,
  elevation: 0.75,
  /** How much of the flick angle becomes throw direction. */
  yawScale: 0.45,
  maxSpin: 14,
  /** Largest direction correction toward the bin: 2 degrees. */
  assist: (2 * Math.PI) / 180,
  /** Largest power correction, as a fraction of launch speed. */
  powerAssist: 0.03,
  /** No correction when the throw would miss by more than this. */
  assistRange: 0.6,
}

export type ItemKind = 'paper' | 'can' | 'bag'
/** Values at 0% and 100% squeeze. */
type Range = readonly [number, number]

export interface ItemSpec {
  points: number
  radius: Range
  /** Set for cylinders; balls leave it out. */
  halfHeight?: Range
  /** Quadratic drag: deceleration = drag * airspeed^2. Also decides how much wind matters. */
  drag: Range
  /** Fraction of normal gravity. */
  gravity: Range
  /** Sideways flutter acceleration. */
  flutter: Range
  restitution: Range
  friction: number
  magnus: number
  mass: number
  /** Forward tumble at launch (rad/s). */
  tumble: number
  /** Angular damping after touching the floor: high values stop rolling. */
  rollDamping: number
}

export const ITEMS: Record<ItemKind, ItemSpec> = {
  paper: {
    points: 100, radius: [0.06, 0.038], drag: [0.15, 0.06], gravity: [1, 1], flutter: [1.6, 0],
    restitution: [0.25, 0.25], friction: 0.8, magnus: 0.035, mass: 0.005, tumble: 0, rollDamping: 8,
  },
  can: {
    points: 120, radius: [0.033, 0.038], halfHeight: [0.058, 0.022], drag: [0.02, 0.02], gravity: [1, 1],
    flutter: [0, 0], restitution: [0.8, 0.2], friction: 0.4, magnus: 0.02, mass: 0.015, tumble: 7, rollDamping: 1.5,
  },
  bag: {
    points: 200, radius: [0.09, 0.05], drag: [0.34, 0.18], gravity: [0.75, 1], flutter: [1.8, 0.2],
    restitution: [0.05, 0.1], friction: 0.9, magnus: 0.02, mass: 0.006, tumble: 0, rollDamping: 10,
  },
}

/** A standing fan by the left wall that sweeps across the throwing path. */
export const FAN = {
  x: -1.35,
  y: 1.15,
  z: -2.4,
  /** Middle of the sweep and how far it turns each way (rad). 0 points at the right wall. */
  center: 0,
  sweep: 0.75,
  period: 6,
  /** Wind speed at the fan (m/s), how it fades per metre, and the beam's half width (rad). */
  wind: 3.2,
  fade: 0.4,
  beam: 0.3,
}

export const ROUND = {
  seconds: 45,
  hitsPerSpot: 3,
  /** Ibu kos knocks at a random moment in this window (seconds after the start). */
  knock: [25, 40] as Range,
  knockSeconds: 5,
}

export const SCORE = {
  bounce: 50,
  maxBounces: 3,
  clean: 50,
  distance: { near: 1, middle: 1.25, far: 1.5 } satisfies Record<BinSpot, number>,
  comboStep: 0.5,
  maxCombo: 3,
  knock: 2,
}

export const HIT_HOLD = 0.3
export const NEXT_ITEM_DELAY = 0.4

export const mix = (range: Range, t: number) => range[0] + (range[1] - range[0]) * t
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
export const toTicks = (seconds: number) => Math.round(seconds / STEP)

/** Squeezing changes an item's look in steps; each step also makes a sound. */
export const SQUEEZE_STAGES = 4
export const squeezeStage = (squeeze: number) =>
  Math.min(SQUEEZE_STAGES - 1, Math.floor(squeeze * SQUEEZE_STAGES))
