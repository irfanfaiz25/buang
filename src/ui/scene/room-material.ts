import { ShaderChunk, type MeshStandardMaterial, type Texture, type Vector3 } from 'three'
import { ROOM } from '../../game/config'

/** Fails loudly when a three.js update changes the code we build on. */
function swap(source: string, from: string, to: string): string {
  if (!source.includes(from)) throw new Error(`three.js shader changed: "${from}" not found`)
  return source.replace(from, to)
}

/**
 * Baked light already contains all soft light in the room, so the environment
 * may only add reflections. Without this the room would be lit twice.
 */
export const lightChunk = () =>
  swap(ShaderChunk.lights_fragment_maps, 'irradiance += getIBLIrradiance( geometryNormal );', '')

/**
 * Reflections normally act as if the surroundings were infinitely far away. This bends them
 * to the walls of the room, so the window appears in the floor tiles where it should.
 * The open door is outside those walls, and reflects what the doorway does.
 */
export const reflectionChunk = () =>
  swap(
    ShaderChunk.envmap_physical_pars_fragment,
    'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );',
    `vec3 inRoom = clamp( vRoomPosition, roomMin, roomMax );
			vec3 toWall = ( mix( roomMin, roomMax, step( vec3( 0.0 ), reflectVec ) ) - inRoom ) / reflectVec;
			reflectVec = inRoom + reflectVec * min( min( toWall.x, toWall.y ), toWall.z ) - roomProbe;
			vec4 envMapColor = textureLod( envMap, envMapRotation * normalize( reflectVec ), roughnessToMip( roughness ) );`,
  )

/** Lights a room surface with the light map plus correct reflections. */
export function applyRoomLight(material: MeshStandardMaterial, light: Texture, lightScale: number, probe: Vector3) {
  material.lightMap = light
  // The map stores outgoing light of a white surface; three.js expects incoming light.
  material.lightMapIntensity = lightScale * Math.PI
  material.onBeforeCompile = (shader) => {
    const { halfWidth, height, back, front } = ROOM
    shader.uniforms.roomMin = { value: [-halfWidth, 0, back] }
    shader.uniforms.roomMax = { value: [halfWidth, height, front] }
    shader.uniforms.roomProbe = { value: probe }
    shader.vertexShader = swap(
      swap(shader.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vRoomPosition;'),
      '#include <project_vertex>',
      '#include <project_vertex>\nvRoomPosition = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;',
    )
    shader.fragmentShader = swap(
      swap(
        shader.fragmentShader,
        '#include <envmap_physical_pars_fragment>',
        `uniform vec3 roomMin;\nuniform vec3 roomMax;\nuniform vec3 roomProbe;\nvarying vec3 vRoomPosition;\n${reflectionChunk()}`,
      ),
      '#include <lights_fragment_maps>',
      lightChunk(),
    )
  }
  material.customProgramCacheKey = () => 'room'
}
