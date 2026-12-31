import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Matrix4, Quaternion, Vector3, type Mesh } from 'three'
import { HAND, ITEMS, clamp, mix, type ItemKind } from '../../game/config'
import type { Game } from '../../game/game'
import { useAssets, type Grip } from '../assets'
import { handMotion } from '../hand-motion'
import { itemLook } from '../item-shapes'
import { addHeldShade } from './hand-material'

/** Where the arm points and the palm faces, per item. The can is held upright like a drink. */
const HOLDS: Record<ItemKind, Quaternion> = {
  paper: facing([-0.35, 0.3, -0.9], [-0.95, 0.5, 0.25]),
  can: facing([-0.35, 0.25, -0.9], [-1, 0.2, 0.25]),
  bag: facing([-0.25, 0.25, -0.9], [-0.3, 0.95, 0.1]),
}
const UPRIGHT_CAN = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2)
/** At the end of the swing: metres moved, and how far the wrist has flicked up (rad). */
const SWING = new Vector3(-0.03, 0.09, -0.17)
const FLICK = 0.75
const AWAY = 0.5
const X = new Vector3(1, 0, 0)

/** Turns the hand model (fingers along -Z, palm facing -Y) to these directions. */
function facing(arm: [number, number, number], palm: [number, number, number]) {
  const back = new Vector3(...arm).normalize().negate()
  const up = new Vector3(...palm).negate()
  up.addScaledVector(back, -up.dot(back)).normalize()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(up, back), up, back))
}

/** The player's hand with the item to throw. Only shows what happens; it never affects the throw. */
export function Hand({ game }: { game: Game }) {
  const assets = useAssets()
  const { hand } = assets
  const itemRef = useRef<Mesh>(null)
  const state = useMemo(
    () => ({
      kind: 'paper' as ItemKind,
      squeeze: 0,
      drag: { x: 0, y: 0 },
      /** Lowered between rounds and once time is up. */
      lowered: 1,
      center: new Vector3(),
      place: new Vector3(),
      turn: new Quaternion(),
      flick: new Quaternion(),
    }),
    [],
  )

  const shade = useMemo(() => addHeldShade(hand.skin), [hand])

  useFrame(({ clock, camera }, delta) => {
    const item = itemRef.current
    if (!item) return
    const { round, holding } = game
    const s = state
    const motion = handMotion(round.cooldown)
    const canPlay = round.phase === 'ready' || round.phase === 'playing'
    const visible = game.view.screen === 'play' && (canPlay || motion.throwing || s.lowered < 1)
    hand.root.visible = visible
    item.visible = visible && !motion.throwing
    if (!visible) {
      s.lowered = 1
      return
    }

    // The hand that threw keeps its grip until it is out of sight.
    if (!motion.throwing && canPlay) {
      s.kind = round.item
      s.squeeze = game.squeeze
    }
    const ease = 1 - Math.exp(-delta * 25)
    s.drag.x += ((holding ? clamp(game.drag.x * 0.0004, -0.08, 0.08) : 0) - s.drag.x) * ease
    s.drag.y += ((holding ? clamp(-game.drag.y * 0.0004, -0.05, 0.05) : 0) - s.drag.y) * ease
    // A hand that left with the last throw stays away; one that still holds an item is lowered.
    if (!canPlay && !motion.throwing && round.cooldown > 0) s.lowered = 1
    else s.lowered = clamp(s.lowered + (canPlay || motion.throwing ? -delta : delta) * 5, 0, 1)

    const time = clock.elapsedTime
    const strain = holding && s.squeeze < 1 ? Math.sin(time * 55) * 0.002 : 0
    s.place.set(
      HAND.x + s.drag.x + strain,
      HAND.y + s.drag.y + Math.sin(time * 1.7) * 0.002 - Math.max(motion.away, s.lowered) * AWAY,
      HAND.z,
    )

    // Thrown items leave from here, so the grip is placed around the item and not the other way round.
    const loose = hand.grips[`${s.kind}-loose`]
    const tight = hand.grips[`${s.kind}-tight`]
    s.turn.copy(HOLDS[s.kind]).premultiply(s.flick.setFromAxisAngle(X, motion.swing * FLICK))
    s.center.lerpVectors(loose.center, tight.center, s.squeeze).applyQuaternion(s.turn)
    hand.root.quaternion.copy(s.turn)
    hand.root.position.copy(s.place).addScaledVector(SWING, motion.swing).sub(s.center)
    pose(loose, tight, s.squeeze, hand.grips.open, motion.open)

    const { geometry, material, scale } = itemLook(assets, s.kind, s.squeeze)
    item.geometry = geometry
    item.material = material
    item.scale.setScalar(scale)
    item.position.copy(s.place)
    shade(s.place, motion.throwing ? 0 : mix(ITEMS[s.kind].radius, s.squeeze), camera)
    if (s.kind === 'can') item.quaternion.copy(s.turn).multiply(UPRIGHT_CAN)
    else if (s.kind === 'paper') item.rotation.set(0.4 + s.squeeze * 1.5, 0.6 + s.squeeze * 2, 0)
    else item.rotation.set(0.25, 0.4, 0)
  })

  return (
    <>
      <primitive object={hand.root} />
      <mesh ref={itemRef} />
    </>
  )
}

/** Bends the fingers between two grips, and from there towards an open hand. */
function pose(loose: Grip, tight: Grip, squeeze: number, open: Grip, letGo: number) {
  loose.joints.forEach(({ bone, turn }, i) => {
    bone.quaternion.copy(turn).slerp(tight.joints[i].turn, squeeze).slerp(open.joints[i].turn, letGo)
  })
}
