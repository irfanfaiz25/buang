import { createContext, useContext } from 'react'
import {
  EquirectangularReflectionMapping, Mesh, Quaternion, SRGBColorSpace, TextureLoader, Vector3, type AnimationClip, type DataTexture, type Group,
  type Material, type Object3D, type Texture,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import binShadowUrl from '../assets/bin-shadow.webp?url'
import binUrl from '../assets/bin.glb?url'
import fanUrl from '../assets/fan.glb?url'
import handUrl from '../assets/hand.glb?url'
import paperUrl from '../assets/paper.glb?url'
import roomEnvUrl from '../assets/room-env.hdr?url'
import roomLightUrl from '../assets/room-light.webp?url'
import roomUrl from '../assets/room.glb?url'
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
  grips: Record<'open' | `${ItemKind}-loose` | `${ItemKind}-tight`, Grip>
}

/** Everything made by the scripts in /art. */
export interface Assets {
  room: Group
  /** Baked light for the room, on its second set of texture coordinates. */
  roomLight: Texture
  /** What the room looks like from its middle; lights and reflects in everything else. */
  environment: DataTexture
  bin: Mesh
  /** How much the bin darkens the floor around it. */
  binShadow: Texture
  /** One per squeeze stage, loose to tight. */
  papers: Mesh[]
  hand: HandModel
  /** The head and blades move, the stand does not. */
  fan: { stand: Object3D; head: Object3D; blades: Object3D }
}

/** Loads all assets, or fails as a whole: a half-loaded room is not playable. */
export async function loadAssets(): Promise<Assets> {
  const models = new GLTFLoader()
  const images = new TextureLoader()
  const [room, roomLight, environment, bin, binShadow, paper, hand, fan] = await Promise.all([
    models.loadAsync(roomUrl),
    images.loadAsync(roomLightUrl),
    new HDRLoader().loadAsync(roomEnvUrl),
    models.loadAsync(binUrl),
    images.loadAsync(binShadowUrl),
    models.loadAsync(paperUrl),
    models.loadAsync(handUrl),
    models.loadAsync(fanUrl),
  ])
  roomLight.colorSpace = SRGBColorSpace
  // Models use textures with the first row at the top.
  roomLight.flipY = false
  roomLight.channel = 1
  environment.mapping = EquirectangularReflectionMapping
  return {
    room: room.scene,
    roomLight,
    environment,
    bin: meshNamed(bin.scene, 'bin'),
    binShadow,
    papers: Array.from({ length: SQUEEZE_STAGES }, (_, stage) => meshNamed(paper.scene, `paper-${stage}`)),
    hand: handModel(hand.scene, hand.animations),
    fan: { stand: partNamed(fan.scene, 'stand'), head: partNamed(fan.scene, 'head'), blades: partNamed(fan.scene, 'blades') },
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
  const grips = { open: grip('open') } as HandModel['grips']
  for (const kind of Object.keys(ITEMS) as ItemKind[]) {
    grips[`${kind}-loose`] = grip(`${kind}-loose`)
    grips[`${kind}-tight`] = grip(`${kind}-tight`)
  }
  return { root, skin, grips }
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
