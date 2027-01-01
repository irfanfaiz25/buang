import { useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import { Color, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3, type Object3D } from 'three'
import { useAssets, type Assets } from '../assets'
import { applyRoomLight } from './room-material'

/** How bright the garden behind the window looks. */
const OUTSIDE_BRIGHTNESS = 2.6

export function Room() {
  const assets = useAssets()
  const scene = useThree((s) => s.scene)
  const maxAnisotropy = useThree((s) => s.gl.capabilities.getMaxAnisotropy())
  const room = useMemo(() => prepare(assets, Math.min(8, maxAnisotropy)), [assets, maxAnisotropy])

  useLayoutEffect(() => {
    scene.environment = assets.environment
    return () => void (scene.environment = null)
  }, [scene, assets])

  return <primitive object={room} />
}

function prepare({ room, door, hallway, roomLight }: Assets, anisotropy: number): Object3D {
  // The door shares its wood with the frame, but gets darker when it opens.
  door.traverse((o) => {
    if (o instanceof Mesh) o.material = o.material.clone()
  })
  const inHallway = new Set<Object3D>()
  hallway.traverse((o) => inHallway.add(o))
  hallway.visible = false
  room.traverse((object) => {
    if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return
    const { material } = object
    if (material.name === 'outside') {
      const map = material.emissiveMap ?? material.map
      object.material = new MeshBasicMaterial({ map, color: new Color().setScalar(OUTSIDE_BRIGHTNESS) })
    } else if (material.name === 'glass') {
      object.material = new MeshStandardMaterial({
        color: '#e9f3ee', roughness: 0.12, transparent: true, opacity: 0.42, depthWrite: false,
      })
    } else if (inHallway.has(object)) {
      // Too dark and too far from the window to reflect anything.
      const { map, color } = material
      object.material = new MeshBasicMaterial({ map, color, lightMap: roomLight, lightMapIntensity: settings(object).lightScale * Math.PI })
    } else {
      const { lightScale, probe } = settings(object)
      applyRoomLight(material, roomLight, lightScale, new Vector3(...probe))
      // Keeps the tile joints sharp when seen at a low angle.
      for (const map of [material.map, material.normalMap, material.roughnessMap]) if (map) map.anisotropy = anisotropy
    }
  })
  return room
}

/** Numbers the art script stored with each surface. Surfaces with two paints sit one level deeper. */
function settings(object: Object3D): { lightScale: number; probe: [number, number, number] } {
  for (let o: Object3D | null = object; o; o = o.parent) {
    if (o.userData.lightScale) return o.userData as { lightScale: number; probe: [number, number, number] }
  }
  throw new Error(`Room surface "${object.name}" has no light settings`)
}
