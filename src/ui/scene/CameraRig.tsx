import { useFrame } from '@react-three/fiber'
import { BIN_SPOTS, CAMERA } from '../../game/config'
import type { Game } from '../../game/game'

/** The player's eyes during play; beside the bin for the replay. */
export function CameraRig({ game }: { game: Game }) {
  useFrame(({ camera }) => {
    if (game.replay) {
      const { x, z } = BIN_SPOTS[game.sim.spot]
      camera.position.set(1.35, 1.35, z + 1.5)
      // Look below the bin, so it sits above the result panel.
      camera.lookAt(x, -0.25, z)
    } else {
      camera.position.set(0, CAMERA.y, 0)
      camera.rotation.set(CAMERA.pitch, 0, 0)
    }
  })
  return null
}
