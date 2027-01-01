import { addAfterEffect } from '@react-three/fiber'
import { mixer } from '../audio/mixer'
import type { Game } from '../game/game'
import { FilmPicture, type FilmFacts } from './film-picture'

const FPS = 30
const BITS_PER_SECOND = 5_000_000

/** Best accepted by other apps first. Without codecs a browser may put unusual ones in the same kind of file. */
const TYPES = [
  'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
  'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01F,opus',
  'video/mp4',
  'video/webm;codecs=h264,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
]

const bestType = () => TYPES.find((type) => MediaRecorder.isTypeSupported(type))

export const canRecord = () =>
  typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype && bestType() !== undefined

/** The player left, or started something else. */
export class Interrupted extends Error {}

/**
 * Plays the best throw as a film on the given canvas and records it, with sound. The room's picture
 * is copied right after it is drawn, because browsers clear it afterwards.
 */
export async function recordFilm(game: Game, room: HTMLCanvasElement, canvas: HTMLCanvasElement, facts: FilmFacts, onProgress: (share: number) => void): Promise<File> {
  const picture = await FilmPicture.on(canvas)
  const film = game.startFilm()
  if (!film) throw new Interrupted()
  const stream = canvas.captureStream(FPS)
  const sound = mixer.record()
  if (sound) stream.addTrack(sound.track)
  const clean: (() => void)[] = [
    () => sound?.stop(),
    () => stream.getTracks().forEach((track) => track.stop()),
    // Something else may be playing by now.
    () => game.film === film && game.endFilm(),
  ]

  try {
    const type = bestType()
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: BITS_PER_SECOND })
    return await new Promise<File>((resolve, reject) => {
      const parts: Blob[] = []
      let last = -Infinity
      clean.push(
        addAfterEffect((now) => {
          if (game.film !== film) return reject(new Interrupted())
          // A little early is fine: waiting for the exact moment would skip every other picture.
          if (now - last < 1000 / FPS - 4) return
          last = now
          picture.paint(room, film, facts)
          onProgress(film.progress)
          if (film.done && recorder.state === 'recording') recorder.stop()
        }),
      )
      // Pictures stop in a hidden page, but the recording would go on.
      const onHide = () => document.hidden && reject(new Interrupted())
      document.addEventListener('visibilitychange', onHide)
      clean.push(() => document.removeEventListener('visibilitychange', onHide))

      recorder.ondataavailable = ({ data }) => data.size > 0 && parts.push(data)
      recorder.onerror = () => reject(new Error('The recording broke off'))
      recorder.onstop = () => {
        // Codecs in the type confuse some apps.
        const [plain] = (recorder.mimeType || type!).split(';')
        const file = new File(parts, `buang.${plain.endsWith('mp4') ? 'mp4' : 'webm'}`, { type: plain })
        if (film.done && file.size > 0) resolve(file)
        else reject(new Error('The recording is not complete'))
      }
      recorder.start()
    })
  } finally {
    clean.forEach((undo) => undo())
  }
}
