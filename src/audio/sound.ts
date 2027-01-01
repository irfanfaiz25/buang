import { ROOM, clamp, type ItemKind } from '../game/config'
import { loadMuted, saveMuted } from '../game/storage'
import type { Surface } from '../game/sim'
import type { VisitPhase } from '../game/visit'
import { mixer, type ClipName } from './mixer'

/** What everything in the game sounds like. mixer.ts does the playing. */

const LEVELS = { street: 0.22, fan: [0.08, 0.25] } as const
/** Direction from the fan to the player (rad), and where it stands. */
const FAN_TO_PLAYER = 1.06
const FAN_PAN = -0.45

/** What is heard besides the item itself. The mattress swallows the item's own sound. */
const SURFACES: Record<Surface, { clip?: ClipName; volume: number; rate: number; item: number }> = {
  floor: { volume: 0, rate: 1, item: 1 },
  wall: { clip: 'wood', volume: 0.35, rate: 0.7, item: 0.6 },
  furniture: { clip: 'wood', volume: 0.7, rate: 1, item: 0.7 },
  soft: { clip: 'soft', volume: 0.9, rate: 1, item: 0.15 },
  bin: { clip: 'bin', volume: 0.7, rate: 1.05, item: 0.8 },
}
/** How hard each item hits. */
const WEIGHT: Record<ItemKind, number> = { paper: 0.8, can: 1.2, bag: 1.1 }

/** Notes for a growing streak, in a scale without wrong notes. */
const NOTES = [523, 587, 659, 784, 880, 1047, 1175, 1319]

let muted = loadMuted()
mixer.mute(muted)
const listeners = new Set<() => void>()

export const isMuted = () => muted
export function setMuted(value: boolean) {
  muted = value
  mixer.mute(value)
  saveMuted(value)
  listeners.forEach((listener) => listener())
}
export function onMuteChange(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/**
 * Touch screens allow sound when the finger lifts, not when it lands. A mouse or key allows it at
 * once, and then an early start makes the first squeeze audible.
 */
const GESTURES = { pointerdown: false, pointerup: true, touchend: true, click: true, keydown: true }

/** Starts the sound at the first gesture and keeps it alive from then on. Call once. */
export function startSound() {
  mixer.setLoop('street', LEVELS.street, 0.35)
  for (const [type, certain] of Object.entries(GESTURES)) {
    window.addEventListener(type, () => mixer.unlock(certain), { capture: true, passive: true })
  }
  document.addEventListener('visibilitychange', () => mixer.followPage())
  window.addEventListener('pageshow', () => mixer.followPage())
  void mixer.load()
}

/** 0 to 1: how loud something is for its speed (m/s) and distance from the player (m). */
export const loudness = (speed: number, distance: number) => clamp(speed / 5, 0, 1) / (1 + 0.08 * distance)

/** The ibu kos behind the door, a little to the left. */
const DOOR_PAN = -0.25
/** What she still has to say or knock in this visit. */
let pending: ((() => void) | undefined)[] = []
let doorOpen = false

export const sound = {
  squeeze: (kind: ItemKind) => mixer.play(`squeeze-${kind}`, { volume: kind === 'can' ? 0.6 : 0.55 }),
  throw: () => mixer.play('throw', { volume: 0.45 }),
  impact(kind: ItemKind, surface: Surface, speed: number, at: { x: number; z: number }) {
    const force = loudness(speed, Math.hypot(at.x, at.z)) * WEIGHT[kind]
    const pan = clamp(at.x / ROOM.halfWidth, -1, 1) * 0.6
    const { clip, volume, rate, item } = SURFACES[surface]
    mixer.play(`land-${kind}`, { volume: force * item, pan })
    if (clip) mixer.play(clip, { volume: force * volume, rate, pan })
  },
  /** streak counts from 1. */
  hit(streak: number) {
    mixer.play('bin', { volume: 0.6 })
    const note = NOTES[clamp(streak - 1, 0, NOTES.length - 1)]
    mixer.note(note, { volume: 0.16, delay: 0.05 })
    mixer.note(note * 1.5, { volume: 0.12, delay: 0.14 })
  },
  binMoved: () => mixer.play('bin-move', { volume: 0.5, rate: 0.9 }),
  /** The ibu kos at the door. She is silent while she looks: the player has to watch her. Only the door is heard. */
  visit(phase: VisitPhase) {
    const here = phase === 'watching' || phase === 'caught'
    if (phase === 'watching') pending.push(mixer.play('door-open', { volume: 0.7, pan: DOOR_PAN }))
    else if (phase === 'leaving') pending.push(mixer.play('door-creak', { volume: 0.5, pan: DOOR_PAN }))
    else if (doorOpen && !here) pending.push(mixer.play('door-close', { volume: 0.8, pan: DOOR_PAN }))
    doorOpen = here || phase === 'leaving'

    if (phase === 'knock') {
      // Twice: she is not patient.
      pending = [
        mixer.play('knock', { volume: 1.2, pan: DOOR_PAN }),
        mixer.play('knock', { volume: 1.4, pan: DOOR_PAN, delay: 0.95 }),
      ]
    } else if (phase === 'caught') {
      pending.push(mixer.play('kos-angry', { volume: 1.5, pan: DOOR_PAN, delay: 0.15 }))
    } else if (phase === 'reward') {
      pending.push(mixer.play('kos-happy', { volume: 1.3, pan: DOOR_PAN, delay: 0.5 }))
    }
  },
  /** For a new round: what she still wanted to say belongs to the old one. */
  endVisit() {
    pending.forEach((stop) => stop?.())
    pending = []
    doorOpen = false
  },
  /** A new shot in the film of a throw. */
  cut(toCard: boolean) {
    if (!toCard) return void mixer.play('throw', { volume: 0.35, rate: 0.6 })
    for (const [i, note] of [NOTES[0], NOTES[2], NOTES[3], NOTES[5]].entries()) {
      mixer.note(note, { volume: 0.16, seconds: 0.9, delay: 0.1 + i * 0.09 })
    }
  },
  /** The daily pouch is torn open: plastic, and a whoosh. */
  tear() {
    mixer.play('squeeze-bag', { volume: 0.9, rate: 1.5 })
    mixer.play('throw', { volume: 0.5, rate: 0.8, delay: 0.08 })
  },
  /** A sticker comes off, and is stuck down again. */
  peel: () => mixer.play('squeeze-paper', { volume: 0.25, rate: 1.7 }),
  stick: () => mixer.play('soft', { volume: 0.45, rate: 1.4 }),
  tick: () => mixer.note(1320, { volume: 0.08, seconds: 0.08 }),
  timeUp() {
    mixer.note(784, { volume: 0.2, seconds: 0.7 })
    mixer.note(523, { volume: 0.22, seconds: 1.1, delay: 0.22 })
  },
  /** Slow motion drags the sound along, but only halfway: too deep turns into rumble. */
  pace: (pace: number) => mixer.setSpeed(0.45 + 0.55 * pace),
  /** Louder when it blows this way. angle as in fanAngle. */
  fan(angle: number) {
    const facing = (1 + Math.cos(angle - FAN_TO_PLAYER)) / 2
    mixer.setLoop('fan', LEVELS.fan[0] + (LEVELS.fan[1] - LEVELS.fan[0]) * facing, FAN_PAN)
  },
}
