import { createContext, useContext } from 'react'
import {
  EquirectangularReflectionMapping, Mesh, Quaternion, SRGBColorSpace, TextureLoader, Vector3, type AnimationClip, type DataTexture, type Group,
  type Material, type MeshStandardMaterial, type Object3D, type Texture,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import type { FileName, Files } from '../boot/files'
import { ITEMS, SQUEEZE_STAGES, type ItemKind } from '../game/config'

/** How the fingers bend. */
export interface Grip {
  /** The same joints in the same order for every grip. */
  joints: { bone: Object3D; turn: Quaternion }[]
  /** Where the held item sits, relative to the wrist. */
  center: Vector3
}

export interface HandModel {
  root: Group
  skin: Material
  grips: Record<'open' | 'page' | `${ItemKind}-loose` | `${ItemKind}-tight`, Grip>
}

/** Each part turns around its own origin. The face sits on the head and carries the SHAPES. */
export interface IbuKosModel {
  root: Group
  head: Object3D
  face: Object3D
  arm: Object3D
  /** Sets how strong each shape of the face is, 0 to 1. */
  express(strength: Record<(typeof FACE_SHAPES)[number], number>): void
}

/** Everything made by the scripts in /art. */
export interface Assets {
  room: Group
  /** Parts of the room. The door turns around its own origin, the hinge. The hallway is only seen behind it. */
  door: Object3D
  hallway: Object3D
  /** Baked light for the room, on its second set of texture coordinates. */
  roomLight: Texture
  /** What the room looks like from its middle; lights and reflects in everything else. */
  environment: DataTexture
  bin: Mesh
  /** How much the bin darkens the floor around it. */
  binShadow: Texture
  /** One model per squeeze stage, loose to tight. */
  items: Record<ItemKind, Mesh[]>
  /** The sheet that gets crumpled at the start. Its shapes are in PAGE_SHAPES order. */
  page: Mesh
  hand: HandModel
  /** The head and blades move, the stand does not. */
  fan: { stand: Object3D; head: Object3D; blades: Object3D }
  ibuKos: IbuKosModel
}

/** Turns downloaded files into models and pictures, or fails as a whole: a half-loaded room is not playable. */
export async function unpackAssets(files: Files): Promise<Assets> {
  const models = new GLTFLoader()
  const images = new TextureLoader()
  const model = (name: FileName) => models.parseAsync(files[name], '')
  const [room, roomLight, environment, bin, binShadow, paper, can, bag, page, hand, fan, ibuKos] = await Promise.all([
    model('room.glb'),
    withUrl(files['room-light.webp'], (url) => images.loadAsync(url)),
    withUrl(files['room-env.hdr'], (url) => new HDRLoader().loadAsync(url)),
    model('bin.glb'),
    withUrl(files['bin-shadow.webp'], (url) => images.loadAsync(url)),
    model('paper.glb'),
    model('can.glb'),
    model('bag.glb'),
    model('page.glb'),
    model('hand.glb'),
    model('fan.glb'),
    model('ibu-kos.glb'),
  ])
  roomLight.colorSpace = SRGBColorSpace
  // Models use textures with the first row at the top.
  roomLight.flipY = false
  roomLight.channel = 1
  environment.mapping = EquirectangularReflectionMapping
  return {
    room: room.scene,
    door: partNamed(room.scene, 'door'),
    hallway: partNamed(room.scene, 'hallway'),
    roomLight,
    environment,
    bin: meshNamed(bin.scene, 'bin'),
    binShadow,
    items: { paper: stages(paper.scene, 'paper'), can: stages(can.scene, 'can'), bag: stages(bag.scene, 'bag') },
    page: foldedPage(page.scene),
    hand: handModel(hand.scene, hand.animations),
    fan: { stand: partNamed(fan.scene, 'stand'), head: partNamed(fan.scene, 'head'), blades: partNamed(fan.scene, 'blades') },
    ibuKos: ibuKosModel(ibuKos.scene),
  }
}

/** For loaders that only take an address. */
async function withUrl<T>(file: ArrayBuffer, load: (url: string) => Promise<T>) {
  const url = URL.createObjectURL(new Blob([file]))
  try {
    return await load(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function handModel(root: Group, poses: AnimationClip[]): HandModel {
  let centers: Record<string, number[]> = {}
  let skin: Material | undefined
  root.traverse((o) => {
    // Its outline at rest says nothing about where the posed hand is.
    o.frustumCulled = false
    if (o.userData['paper-loose']) centers = o.userData
    if (o instanceof Mesh) skin = o.material
  })
  if (!skin) throw new Error('Hand has no skin')
  const grip = (name: string): Grip => {
    const pose = poses.find((p) => p.name === name)
    if (!pose) throw new Error(`Hand has no pose called "${name}"`)
    const joints = pose.tracks
      .filter((track) => /^finger.*\.quaternion$/.test(track.name))
      .map((track) => {
        const bone = root.getObjectByName(track.name.replace('.quaternion', ''))
        if (!bone) throw new Error(`Hand has no joint for "${track.name}"`)
        return { bone, turn: new Quaternion().fromArray(track.values) }
      })
    return { joints, center: new Vector3().fromArray(centers[name] ?? [0, 0, 0]) }
  }
  const grips = { open: grip('open'), page: grip('page') } as HandModel['grips']
  for (const kind of Object.keys(ITEMS) as ItemKind[]) {
    grips[`${kind}-loose`] = grip(`${kind}-loose`)
    grips[`${kind}-tight`] = grip(`${kind}-tight`)
  }
  return { root, skin, grips }
}

/** Shape keys of the sheet, in the order of its morph targets. */
export const PAGE_SHAPES = ['gather', 'ball']

function foldedPage(scene: Group) {
  const page = meshNamed(scene, 'page')
  if (PAGE_SHAPES.some((name, i) => page.morphTargetDictionary?.[name] !== i)) throw new Error('Page has other shapes than expected')
  // Folded paper is made of flat pieces. It also changes shape far outside its first outline.
  const material = page.material as MeshStandardMaterial
  material.flatShading = true
  page.frustumCulled = false
  return page
}

/** Shapes of her face, in the order of its morph targets. */
export const FACE_SHAPES = ['shout', 'shut', 'worry'] as const

function ibuKosModel(root: Group): IbuKosModel {
  const [head, face, arm] = ['head', 'face', 'arm'].map((name) => partNamed(root, name))
  const meshes: Mesh[] = []
  face.traverse((o) => {
    if (o instanceof Mesh) meshes.push(o)
  })
  if (meshes.some((m) => FACE_SHAPES.some((name, i) => m.morphTargetDictionary?.[name] !== i))) throw new Error('Her face has other shapes than expected')
  return {
    root, head, face, arm,
    express: (strength) => meshes.forEach((m) => FACE_SHAPES.forEach((name, i) => (m.morphTargetInfluences![i] = strength[name]))),
  }
}

function stages(scene: Group, kind: ItemKind) {
  return Array.from({ length: SQUEEZE_STAGES }, (_, stage) => meshNamed(scene, `${kind}-${stage}`))
}

function partNamed(scene: Group, name: string): Object3D {
  const part = scene.getObjectByName(name)
  if (!part) throw new Error(`Model has no part called "${name}"`)
  return part
}

function meshNamed(scene: Group, name: string): Mesh {
  const mesh = scene.getObjectByName(name)
  if (!(mesh instanceof Mesh)) throw new Error(`Model has no mesh called "${name}"`)
  return mesh
}

const AssetsContext = createContext<Assets | null>(null)
export const AssetsProvider = AssetsContext.Provider

export function useAssets(): Assets {
  const assets = useContext(AssetsContext)
  if (!assets) throw new Error('useAssets needs an AssetsProvider around it')
  return assets
}
