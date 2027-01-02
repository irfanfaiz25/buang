import { useEffect, useRef, useState } from 'react'
import { count } from '../boot/stats'
import type { Game, Result } from '../game/game'
import type { HitScore } from '../game/scoring'
import { Interrupted, recordFilm } from './record-film'
import { strings } from './strings'

interface Props {
  game: Game
  result: Result
  best: HitScore
  rank?: string
  /** Tells what went wrong, if anything did. */
  onClose: (problem?: string) => void
}

/** Turns the best throw into a video to share: first the recording, which starts at once, then the finished clip. */
export function VideoMaker({ game, result, best, rank, onClose }: Props) {
  const [clip, setClip] = useState<{ file: File; url: string } | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const bar = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let gone = false
    const facts = { throw: best, score: result.score, newBest: result.newBest, rank }
    const room = document.querySelector<HTMLCanvasElement>('.stage canvas')!
    const onProgress = (share: number) => bar.current?.style.setProperty('--done', `${share * 100}%`)
    recordFilm(game, room, canvas.current!, facts, onProgress).then(
      (file) => !gone && setClip({ file, url: URL.createObjectURL(file) }),
      (error) => {
        if (!(error instanceof Interrupted)) console.error(error)
        if (!gone) onClose(error instanceof Interrupted ? strings.videoLeft : strings.videoFailed)
      },
    )
    return () => {
      gone = true
      game.endFilm()
    }
  }, [game, best, result, rank, onClose])

  useEffect(() => {
    if (!clip) return
    // Nobody sees the room behind the finished video, and its sounds would mix.
    game.still = true
    return () => {
      game.still = false
      URL.revokeObjectURL(clip.url)
    }
  }, [clip, game])

  if (clip) return <FinishedVideo {...clip} onClose={() => onClose()} />
  return (
    <div className="video-screen">
      <canvas ref={canvas} />
      <div className="video-bar" ref={bar} role="status">
        {strings.makingVideo}
      </div>
    </div>
  )
}

function FinishedVideo({ file, url, onClose }: { file: File; url: string; onClose: () => void }) {
  const canShare = !!navigator.canShare?.({ files: [file] })
  const counted = useRef(false)
  /** One video counts once, also when it is both shared and saved. */
  const countVideo = () => {
    if (!counted.current) count('videos')
    counted.current = true
  }
  const share = async () => {
    try {
      // Only the file: with a text added, some apps leave the video out.
      await navigator.share({ files: [file] })
      countVideo()
    } catch {
      // Closed by the player, or refused. Saving is right beside it.
    }
  }
  return (
    <section className="video-screen" role="dialog" aria-label={strings.videoReady}>
      <video src={url} autoPlay muted loop playsInline controls />
      <div className="video-actions">
        {canShare && <button type="button" className="primary" onClick={share}>{strings.shareVideo}</button>}
        <a className={canShare ? '' : 'primary'} href={url} download={file.name} onClick={countVideo}>{strings.saveVideo}</a>
        <button type="button" className="quiet" onClick={onClose}>{strings.back}</button>
      </div>
    </section>
  )
}
