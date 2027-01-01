import physicsUrl from '../../node_modules/@dimforge/rapier3d-compat/dist/rapier_wasm3d_bg.wasm?url'
import bagUrl from '../assets/bag.glb?url'
import binShadowUrl from '../assets/bin-shadow.webp?url'
import binUrl from '../assets/bin.glb?url'
import canUrl from '../assets/can.glb?url'
import fanUrl from '../assets/fan.glb?url'
import handUrl from '../assets/hand.glb?url'
import ibuKosUrl from '../assets/ibu-kos.glb?url'
import pageUrl from '../assets/page.glb?url'
import paperUrl from '../assets/paper.glb?url'
import roomEnvUrl from '../assets/room-env.hdr?url'
import roomLightUrl from '../assets/room-light.webp?url'
import roomUrl from '../assets/room.glb?url'

/** What has to arrive before the game can start. Sounds are not here: they may come later. */
export const FILES = {
  'physics.wasm': physicsUrl,
  'room.glb': roomUrl,
  'room-light.webp': roomLightUrl,
  'room-env.hdr': roomEnvUrl,
  'bin.glb': binUrl,
  'bin-shadow.webp': binShadowUrl,
  'paper.glb': paperUrl,
  'can.glb': canUrl,
  'bag.glb': bagUrl,
  'page.glb': pageUrl,
  'hand.glb': handUrl,
  'fan.glb': fanUrl,
  'ibu-kos.glb': ibuKosUrl,
}

export type FileName = keyof typeof FILES
export type Files = Record<FileName, ArrayBuffer>
