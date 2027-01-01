import { Euler, PerspectiveCamera, Vector3 } from 'three'
import { CAMERA, clamp } from '../game/config'

/** Where a point in the room is on the screen during play, as fractions from the top left. */
export function onScreen(point: { x: number; y: number; z: number }, aspect: number) {
  const camera = new PerspectiveCamera(CAMERA.fov, aspect, 0.05, 20)
  camera.position.set(0, CAMERA.y, 0)
  camera.setRotationFromEuler(new Euler(CAMERA.pitch, 0, 0))
  camera.updateMatrixWorld()
  const p = new Vector3(point.x, point.y, point.z).project(camera)
  // Labels are wide, so keep their middle away from the sides.
  return { left: clamp((p.x + 1) / 2, 0.24, 0.76), top: clamp((1 - p.y) / 2, 0.2, 0.8) }
}
