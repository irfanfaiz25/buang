import { useEffect, useState } from 'react'
import type { View } from '../game/game'
import { loadPictureProof, savePictureProof } from '../game/storage'
import { onEachFrame } from './frame-loop'
import { LIGHT_SCALE, PictureQuality } from './picture-quality'

/** More than two picture dots per point cost a lot and are hardly seen. */
const SHARPEST = 2
/** Screens with fewer dots than this would show the lighter picture as blur and stairs. */
const SHARP_SCREEN = 1.5

/** How sharp the 3D picture is drawn. Text and buttons are not part of it and always stay sharp. */
export function usePicture({ screen, phase }: View): { dpr: number; antialias: boolean } {
  const full = Math.min(SHARPEST, Math.max(1, devicePixelRatio))
  const canBeLighter = full >= SHARP_SCREEN
  const [quality] = useState(() => new PictureQuality(canBeLighter ? loadPictureProof() : 0, savePictureProof))
  const [light, setLight] = useState(quality.light)
  // Fixed once the picture exists, so only a device that is known to need it starts without.
  const [antialias] = useState(!quality.light)
  const playing = canBeLighter && screen === 'play' && phase !== 'ready'

  useEffect(() => {
    if (!playing) return
    quality.startRound()
    setLight(quality.light)
    const stop = onEachFrame((ms) => {
      quality.frame(ms)
      setLight(quality.light)
    })
    return () => {
      stop()
      quality.endRound()
    }
  }, [playing, quality])

  return { dpr: light ? full * LIGHT_SCALE : full, antialias }
}
