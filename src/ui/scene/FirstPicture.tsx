import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'

/** Tells once that the room is on screen. Preparing the first frame can take seconds on a slow phone. */
export function FirstPicture({ onReady }: { onReady: () => void }) {
  const frames = useRef(0)
  useFrame(() => {
    // This runs before drawing, so the second call means the first frame was drawn.
    if (++frames.current === 2) onReady()
  })
  return null
}
