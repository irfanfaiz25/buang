import { Vector3, type Camera, type Material } from 'three'

/**
 * Darkens the skin next to the held item. The room light comes from everywhere, so without this
 * the item seems to float in front of the hand. Treats the item as a ball, which costs almost nothing.
 */
export function addHeldShade(material: Material) {
  const heldPlace = { value: new Vector3() }
  const heldRadius = { value: 0 }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { heldPlace, heldRadius })
    shader.fragmentShader = heldShade(shader.fragmentShader)
  }
  material.needsUpdate = true
  /** Radius 0 means an empty hand. */
  return (place: Vector3, radius: number, camera: Camera) => {
    heldPlace.value.copy(place).applyMatrix4(camera.matrixWorldInverse)
    heldRadius.value = radius
  }
}

const HOOK = '#include <normal_fragment_maps>'

export function heldShade(fragmentShader: string) {
  if (!fragmentShader.includes(HOOK)) throw new Error('three.js changed its shaders: update hand-material.ts')
  return `uniform vec3 heldPlace;
uniform float heldRadius;
${fragmentShader.replace(
  HOOK,
  `${HOOK}
  vec3 toHeld = heldPlace + vViewPosition;
  float heldDistance = max( length( toHeld ), 0.001 );
  float covered = clamp( dot( normal, toHeld / heldDistance ) + 0.15, 0.0, 1.0 ) * min( 1.0, pow2( heldRadius / heldDistance ) );
  diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.34, 0.24, 0.2 ), covered );`,
)}`
}
