import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { BIN, BIN_SPOTS, CAMERA, FINALE } from '../../game/config'
import type { Game } from '../../game/game'
import { prefersCalm } from '../calm'
import { FilmCamera } from '../film-camera'

/** How much the view narrows (degrees) and turns towards the bin when time slows down. */
const ZOOM = 13
const TURN = 0.55

/** The player's eyes during play; beside the bin for the replay; all over the room for the film. */
export function CameraRig({ game }: { game: Game }) {
  const { straight, look, bin } = useMemo(() => ({ straight: new Quaternion(), look: new Quaternion(), bin: new Vector3() }), [])
  const filmCamera = useMemo(() => new FilmCamera(), [])
  useFrame(({ camera, size }, delta) => {
    const { x, z } = BIN_SPOTS[game.sim.spot]
    let fov = CAMERA.fov
    if (game.film) {
      fov = filmCamera.follow(camera, game.film, size.width / size.height, delta)
    } else if (game.replay) {
      camera.position.set(1.35, 1.35, z + 1.5)
      // Look below the bin, so it sits above the result panel.
      camera.lookAt(x, -0.25, z)
    } else {
      camera.position.set(0, CAMERA.y, 0)
      camera.rotation.set(CAMERA.pitch, 0, 0)
      const close = prefersCalm() ? 0 : (1 - game.pace) / (1 - FINALE.pace)
      if (close > 0) {
        straight.copy(camera.quaternion)
        camera.lookAt(bin.set(x, BIN.height, z))
        look.copy(camera.quaternion)
        camera.quaternion.copy(straight).slerp(look, close * TURN)
        fov -= close * ZOOM
      }
    }
    if (camera instanceof PerspectiveCamera && camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
  })
  return null
}
