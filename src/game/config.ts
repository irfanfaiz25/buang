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

/** A box in the room, from its lowest to its highest corner. */
export interface Box {
  x: readonly [number, number]
  y: readonly [number, number]
  z: readonly [number, number]
}

/**
 * What trash can bounce off or land on. The 3D models are built around these same boxes
 * (art/furniture.py and art/props.py), so run `npm run art -- room` after a change.
 */
export const FURNITURE = {
  mattress: {
    surface: 'soft',
    parts: {
      base: { x: [0.68, 1.6], y: [0, 0.16], z: [-3.35, -1.45] },
      pillow: { x: [0.84, 1.44], y: [0.16, 0.25], z: [-3.28, -2.9] },
    },
  },
  wardrobe: {
    surface: 'furniture',
    parts: { body: { x: [-1.6, -1.1], y: [0, 1.7], z: [-3.95, -3.05] } },
  },
  desk: {
    surface: 'furniture',
    parts: {
      top: { x: [0.76, 1.58], y: [0.71, 0.74], z: [-4.7, -4.2] },
      left: { x: [0.78, 0.81], y: [0, 0.71], z: [-4.68, -4.23] },
      right: { x: [1.53, 1.56], y: [0, 0.71], z: [-4.68, -4.23] },
      drawer: { x: [0.81, 1.53], y: [0.58, 0.71], z: [-4.68, -4.24] },
    },
  },
  laptop: { surface: 'furniture', parts: { screen: { x: [1, 1.32], y: [0.74, 0.95], z: [-4.6, -4.52] } } },
  books: { surface: 'furniture', parts: { pile: { x: [0.79, 0.96], y: [0.74, 0.86], z: [-4.64, -4.41] } } },
  carton: { surface: 'furniture', parts: { box: { x: [-1.54, -1.2], y: [1.68, 1.92], z: [-3.72, -3.26] } } },
  riceCooker: { surface: 'furniture', parts: { body: { x: [-0.02, 0.22], y: [0, 0.26], z: [-4.66, -4.42] } } },
  sarong: { surface: 'soft', parts: { folded: { x: [1.02, 1.5], y: [0.15, 0.21], z: [-1.92, -1.58] } } },
  clothes: { surface: 'soft', parts: { hanging: { x: [-0.99, -0.33], y: [0.95, 1.68], z: [-4.7, -4.6] } } },
} as const satisfies Record<string, { surface: 'soft' | 'furniture'; parts: Record<string, Box> }>

/** The door in the back wall. Flat enough to need no physics of its own. */
export const DOOR = { x: [-1.06, -0.26], height: 2 } as const

/** A standing fan by the left wall that sweeps across the throwing path. */
export const FAN = {
  x: -1.35,
  y: 1.15,
  z: -2.4,
  /** Radius of the round cage. */
  head: 0.18,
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
}

/** The ibu kos comes to look once per round. All in seconds; visit.ts puts them in order. */
export const VISIT = {
  /** She knocks at a random moment in this window. The longest visit still ends before time is up. */
  knock: [20, 33] as Range,
  /** From the knock until the door opens. */
  warning: 1.8,
  look: 3,
  /** How often she pretends to leave, for how long, and how long she then looks again. */
  trickChance: 1 / 3,
  pretend: 0.8,
  secondLook: 1.3,
  reward: 5,
  /** Throws this soon after the door opens are forgiven. */
  grace: 0.3,
  /**
   * How close to the back wall something must come to hit her (metres). Includes its own size, and
   * the distance a hard throw covers in one tick, because impacts report where it was just before.
   */
  doorwayDepth: 0.4,
}

export const SCORE = {
  bounce: 50,
  maxBounces: 3,
  clean: 50,
  distance: { near: 1, middle: 1.25, far: 1.5 } satisfies Record<BinSpot, number>,
  comboStep: 0.5,
  maxCombo: 3,
  /** For hits after she left without having seen a throw. */
  reward: 2,
}

/** The last item of a round lands in slow motion. */
export const FINALE = {
  /** Fraction of normal speed. */
  pace: 0.22,
  /** Starts this close to the bin: metres to the side, and above its rim. */
  reach: 0.75,
  height: 0.75,
  /** Never slower than this for longer (seconds), for items that dance on the rim. */
  maxSeconds: 1.6,
  /** How quickly the pace changes. */
  ease: 14,
  /** Wait before the result (seconds), so the last hit can be enjoyed. Shorter after a miss. */
  celebrate: 1.1,
  sigh: 0.4,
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
