import { Group, Mesh, type Camera, type Object3D, type Scene, type WebGLRenderer } from 'three'
import type { Assets } from '../assets'

/**
 * Draws all there is once, also what is hidden or out of view. The first time something is drawn the
 * device has to translate its effects and take in its shapes and pictures, which stops the game for a
 * moment. Done behind the loading screen, nobody sees it. What it draws is replaced by the next picture.
 */
export function drawEverything(gl: WebGLRenderer, scene: Scene, camera: Camera, { items }: Assets) {
  // Thrown and held items only join the scene when they are needed.
  const thrown = new Group()
  for (const stages of Object.values(items)) {
    for (const { geometry, material } of stages) thrown.add(new Mesh(geometry, material))
  }
  scene.add(thrown)

  const before: [Object3D, boolean, boolean][] = []
  scene.traverse((object) => {
    before.push([object, object.visible, object.frustumCulled])
    object.visible = true
    object.frustumCulled = false
  })
  try {
    gl.render(scene, camera)
  } finally {
    for (const [object, visible, frustumCulled] of before) Object.assign(object, { visible, frustumCulled })
    scene.remove(thrown)
  }
}
