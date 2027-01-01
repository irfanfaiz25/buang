import { FURNITURE, type Box } from './config'

export interface Part extends Box {
  surface: 'soft' | 'furniture'
}

/** Every box of furniture, always in the same order. */
export const furnitureParts: readonly Part[] = Object.values(FURNITURE).flatMap(({ surface, parts }) =>
  Object.values(parts).map((box: Box) => ({ surface, ...box })),
)

/** Height of what lies straight below a point: the floor or the top of some furniture. */
export function heightBelow(x: number, y: number, z: number): number {
  let height = 0
  for (const part of furnitureParts) {
    const above = x >= part.x[0] && x <= part.x[1] && z >= part.z[0] && z <= part.z[1] && y >= part.y[1]
    if (above) height = Math.max(height, part.y[1])
  }
  return height
}
