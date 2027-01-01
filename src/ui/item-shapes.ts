import type { BufferGeometry, Material } from 'three'
import { ITEMS, mix, squeezeStage, type ItemKind } from '../game/config'
import type { Assets } from './assets'

/**
 * Size of the models: paper and bag are made with radius 1, the can in real size because its
 * proportions change. Paper is a little larger than its physics radius to make up for its dents.
 */
const SCALE: Record<ItemKind, (squeeze: number) => number> = {
  paper: (squeeze) => 1.12 * mix(ITEMS.paper.radius, squeeze),
  can: () => 1,
  bag: (squeeze) => mix(ITEMS.bag.radius, squeeze),
}

export interface Look {
  geometry: BufferGeometry
  material: Material | Material[]
  scale: number
}

/** What an item looks like at a given squeeze. */
export function itemLook({ items }: Assets, kind: ItemKind, squeeze: number): Look {
  const { geometry, material } = items[kind][squeezeStage(squeeze)]
  return { geometry, material, scale: SCALE[kind](squeeze) }
}
