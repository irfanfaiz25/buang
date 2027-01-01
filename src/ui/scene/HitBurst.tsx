import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, DoubleSide, Object3D, type InstancedMesh } from 'three'
import { BIN, BIN_SPOTS, GRAVITY } from '../../game/config'
import type { Game } from '../../game/game'
import { prefersCalm } from '../calm'

const COUNT = 30
const SECONDS = 1.1
const COLORS = ['#fffdf8', '#fffdf8', '#e9c46a', '#c8402f', '#2f77c6']

const random = (low: number, high: number) => low + Math.random() * (high - low)

/** Scraps of paper jump out of the bin after a hit: more of them for a longer streak. */
export function HitBurst({ game }: { game: Game }) {
  const ref = useRef<InstancedMesh>(null)
  const state = useMemo(
    () => ({
      hit: null as object | null,
      age: SECONDS,
      count: 0,
      dummy: new Object3D(),
      scraps: Array.from({ length: COUNT }, () => ({ vx: 0, vy: 0, vz: 0, turn: 0, spin: 0, size: 1 })),
    }),
    [],
  )

  useLayoutEffect(() => {
    COLORS.forEach((_, i) => {
      for (let n = i; n < COUNT; n += COLORS.length) ref.current?.setColorAt(n, new Color(COLORS[i]))
    })
  }, [])

  useFrame((_, delta) => {
    const mesh = ref.current
    if (!mesh) return
    const s = state
    const { film, view } = game
    // A new object for every hit, in the game as well as in the film.
    const hit = (film ? film.hit : view.lastHit) ?? null
    if (hit !== s.hit) {
      s.hit = hit
      // A new shot starts without the scraps of the one before.
      s.age = SECONDS
      if (hit && !prefersCalm()) {
        const combo = 'score' in hit ? hit.score.combo : hit.combo
        s.age = 0
        s.count = Math.min(COUNT, Math.round(10 * combo))
        const { x, z } = BIN_SPOTS[hit.spot]
        mesh.position.set(x, BIN.height - 0.03, z)
        for (const scrap of s.scraps) {
          const [way, out] = [random(0, 2 * Math.PI), random(0.15, 0.75)]
          Object.assign(scrap, {
            vx: Math.cos(way) * out, vz: Math.sin(way) * out, vy: random(1.6, 2.9),
            turn: random(0, 6), spin: random(-12, 12), size: random(0.6, 1.3),
          })
        }
      }
    }
    s.age += delta * game.pace
    mesh.visible = s.age < SECONDS && (view.screen === 'play' || film !== null)
    if (!mesh.visible) return
    const { age, dummy } = s
    s.scraps.forEach(({ vx, vy, vz, turn, spin, size }, i) => {
      // Paper falls slowly and sways.
      dummy.position.set(vx * age + Math.sin(age * 9 + turn) * 0.02, vy * age - GRAVITY * 0.28 * age * age, vz * age)
      dummy.rotation.set(turn + spin * age, turn * 2 + spin * 0.7 * age, 0)
      dummy.scale.setScalar(i < s.count ? size * Math.min(1, (SECONDS - age) * 4) : 0)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, COUNT]} visible={false} frustumCulled={false}>
      <planeGeometry args={[0.032, 0.024]} />
      <meshBasicMaterial side={DoubleSide} toneMapped={false} />
    </instancedMesh>
  )
}
