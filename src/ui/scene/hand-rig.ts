import { Group, Matrix4, Quaternion, Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import type { ItemKind } from '../../game/config'
import type { Grip, HandModel } from '../assets'

/** Where the arm points and the palm faces, per item. The can is held upright like a drink. */
export const HOLDS: Record<ItemKind, Quaternion> = {
  paper: facing([-0.35, 0.3, -0.9], [-0.95, 0.5, 0.25]),
  can: facing([-0.35, 0.25, -0.9], [-1, 0.2, 0.25]),
  bag: facing([-0.25, 0.25, -0.9], [-0.3, 0.95, 0.1]),
}

/** Turns the hand model (fingers along -Z, palm facing -Y) to these directions. */
export function facing(arm: [number, number, number], palm: [number, number, number]) {
  const back = new Vector3(...arm).normalize().negate()
  const up = new Vector3(...palm).negate()
  up.addScaledVector(back, -up.dot(back)).normalize()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(up, back), up, back))
}

/** Bends the fingers between two grips, and from there towards a third. */
export function bend(from: Grip, to: Grip, share: number, last?: Grip, lastShare = 0) {
  from.joints.forEach(({ bone, turn }, i) => {
    bone.quaternion.copy(turn).slerp(to.joints[i].turn, share)
    if (last) bone.quaternion.slerp(last.joints[i].turn, lastShare)
  })
}

/** Moves the hand so that what it holds sits at place. center is relative to the wrist. */
export function holdAt({ root }: Pick<HandModel, 'root'>, place: Vector3, turn: Quaternion, center: Vector3) {
  root.quaternion.copy(turn)
  root.position.copy(center).applyQuaternion(turn).negate().add(place)
}

/**
 * A left hand: a second copy of the right one inside a mirror. Give it the same places and turns
 * as the right hand and it does the same on the other side of x = 0.
 */
export function leftHand(right: HandModel): { mirror: Group; hand: HandModel } {
  const root = clone(right.root) as Group
  const twin = (grip: Grip): Grip => ({
    center: grip.center,
    joints: grip.joints.map(({ bone, turn }) => {
      const copy = root.getObjectByName(bone.name)
      if (!copy) throw new Error(`Left hand has no joint called "${bone.name}"`)
      return { bone: copy, turn }
    }),
  })
  const names = Object.keys(right.grips) as (keyof HandModel['grips'])[]
  const mirror = new Group()
  mirror.scale.x = -1
  mirror.add(root)
  return {
    mirror,
    hand: { ...right, root, grips: Object.fromEntries(names.map((name) => [name, twin(right.grips[name])])) as HandModel['grips'] },
  }
}
