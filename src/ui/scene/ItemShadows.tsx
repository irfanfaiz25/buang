import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { DynamicDrawUsage, InstancedBufferAttribute, Matrix4, PlaneGeometry, ShaderMaterial, type InstancedMesh } from 'three'
import { ITEMS, clamp, mix } from '../../game/config'
import { heightBelow } from '../../game/furniture'
import type { Game } from '../../game/game'

const MAX = 40
/** Above this height an item casts no visible shadow. */
const REACH = 1.6

/** Soft spots under items. Window light has no hard edges, and this is far cheaper than real shadows. */
export function ItemShadows({ game }: { game: Game }) {
  const ref = useRef<InstancedMesh>(null)
  const matrix = useMemo(() => new Matrix4(), [])
  const { geometry, material, strength } = useMemo(() => {
    const geometry = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    const strength = new InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(DynamicDrawUsage)
    geometry.setAttribute('strength', strength)
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float strength;
        varying float vStrength;
        varying vec2 vPlace;
        void main() {
          vStrength = strength;
          vPlace = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: `
        varying float vStrength;
        varying vec2 vPlace;
        void main() {
          float fade = max( 0.0, 1.0 - dot( vPlace, vPlace ) );
          gl_FragColor = vec4( 0.09, 0.07, 0.04, vStrength * fade * fade );
        }`,
    })
    return { geometry, material, strength }
  }, [])

  useFrame(() => {
    const mesh = ref.current
    if (!mesh) return
    const items = game.sim.items.slice(-MAX)
    items.forEach((item, i) => {
      const { x, y, z } = item.body.translation()
      const radius = mix(ITEMS[item.kind].radius, item.input.squeeze)
      const ground = heightBelow(x, y, z)
      const height = clamp((y - ground - radius) / REACH, 0, 1)
      // Wider and fainter with height, and pushed away from the window.
      const size = radius * (1.5 + height * 5)
      matrix.makeScale(size, 1, size).setPosition(x - height * 0.15, ground + 0.004, z + radius * 0.25 + height * 0.35)
      mesh.setMatrixAt(i, matrix)
      strength.setX(i, 0.75 * (1 - height) ** 3)
    })
    mesh.count = items.length
    mesh.instanceMatrix.needsUpdate = true
    strength.needsUpdate = true
  })

  return <instancedMesh ref={ref} args={[geometry, material, MAX]} frustumCulled={false} renderOrder={2} />
}
