import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { useAssets } from '../assets'
import { drawEverything } from './draw-everything'

/** Prepares everything for drawing, then tells once that the room is on screen. Can take seconds on a slow phone. */
export function FirstPicture({ onReady }: { onReady: () => void }) {
  const assets = useAssets()
  const frames = useRef(0)
  useFrame(({ gl, scene, camera }) => {
    frames.current++
    if (frames.current === 1) drawEverything(gl, scene, camera, assets)
    // This runs before drawing, so the second call means the first frame was drawn.
    if (frames.current === 2) onReady()
  })
  return null
}
