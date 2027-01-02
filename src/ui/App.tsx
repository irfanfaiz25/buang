import { Canvas } from '@react-three/fiber'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ACESFilmicToneMapping } from 'three'
import { CAMERA } from '../game/config'
import type { Game, View } from '../game/game'
import { useBoards } from '../online/useBoards'
import { BoardPanel } from './BoardPanel'
import { ChallengeIntro } from './ChallengeIntro'
import { DailyButton } from './DailyButton'
import { DailyScreen, DailyWaiting } from './DailyScreen'
import { FpsTest } from './FpsTest'
import { Hud } from './Hud'
import { Logo } from './Logo'
import { ResultPanel } from './ResultPanel'
import { SoundButton } from './SoundButton'
import { VideoMaker } from './VideoMaker'
import { FirstPicture } from './scene/FirstPicture'
import { Scene } from './scene/Scene'
import { useChallengeLink } from './useChallengeLink'
import { canRecord } from './record-film'
import { Watching } from './Watching'
import { usePicture } from './usePicture'
import { useThrowGesture } from './useThrowGesture'

const EXPOSURE = 1.5
const debug = new URLSearchParams(location.search).get('debug')

export function App({ game, onReady }: { game: Game; onReady: () => void }) {
  const view = useSyncExternalStore(game.subscribe, game.getView)
  const gesture = useThrowGesture(game)
  const link = useChallengeLink(game)
  const boards = useBoards(game, view)
  /** The screen below stays as it was, for when the player comes back. */
  const covered = !!view.watching || boards.open !== null
  const picture = usePicture(view)
  /** A video of the best throw covers everything else. */
  const [video, setVideo] = useState(false)
  /** The player's place for the end card. Fixed when the recording starts. */
  const [rank, setRank] = useState<string>()
  const [videoProblem, setVideoProblem] = useState<string>()
  const closeVideo = useCallback((problem?: string) => {
    setVideo(false)
    setVideoProblem(problem)
  }, [])
  // Also when a new round or a friend's link takes over halfway.
  useEffect(() => {
    if (view.screen !== 'result') closeVideo()
  }, [view.screen, closeVideo])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // R must stay a letter while typing a nickname.
      if (e.target instanceof HTMLInputElement) return
      // A slip of the finger must not cost a try of the day.
      const { daily, screen, phase } = game.getView()
      if (daily && screen === 'play' && phase !== 'ready') return
      if (e.key.toLowerCase() === 'r' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) game.restart()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [game])

  // The title shows until the first throw of the visit, then only between rounds.
  const started = useRef(false)
  if (view.phase !== 'ready') started.current = true
  const onVideo = view.result?.replayed && canRecord() ? (place?: string) => {
    setRank(place)
    setVideo(true)
  } : undefined
  const title = view.screen === 'play' && !started.current && !link.invalid
  /** Before the first throw there is nothing to count yet, only something to beat. */
  const counting = view.screen === 'play' && (!title || !!view.rival || !!view.daily)

  return (
    <>
      <div className="stage" {...gesture} onContextMenu={(e) => e.preventDefault()}>
        <Canvas
          dpr={picture.dpr}
          gl={{ antialias: picture.antialias, toneMapping: ACESFilmicToneMapping, toneMappingExposure: EXPOSURE }}
          camera={{ fov: CAMERA.fov, near: 0.05, far: 20 }}
        >
          <Scene game={game} />
          <FirstPicture onReady={onReady} />
        </Canvas>
      </div>
      {title && !view.daily && !view.rival && <Logo />}
      {view.screen === 'intro' && view.rival && (
        <ChallengeIntro
          rival={view.rival}
          hasReplay={game.replay !== null}
          onAccept={() => game.restart()}
          onFreePlay={link.leave}
        />
      )}
      {view.watching && <Watching champion={view.watching} onBack={() => game.endWatching()} />}
      {view.screen === 'daily' &&
        (view.daily ? (
          <div hidden={covered}>
            <DailyScreen game={game} daily={view.daily} online={boards.day} onBoard={() => boards.show('day')} onFreePlay={link.leave} />
          </div>
        ) : (
          <DailyWaiting state={view.waiting ?? 'loading'} onRetry={() => void game.openDaily()} onFreePlay={link.leave} />
        ))}
      {title && !view.rival && !view.daily && <DailyButton game={game} />}
      {view.screen === 'play' && <Hud view={view} counting={counting} invalidLink={link.invalid} />}
      {view.screen === 'result' && view.result && (
        <>
          <div hidden={video || covered}>
            {view.daily ? (
              <DailyScreen
                game={game}
                daily={view.daily}
                online={boards.day}
                onBoard={() => boards.show('day')}
                result={view.result}
                onFreePlay={link.leave}
                onVideo={onVideo}
                videoProblem={videoProblem}
              />
            ) : (
              <ResultPanel
                result={view.result}
                rival={view.rival}
                week={boards.week}
                onBoard={() => boards.show('week')}
                onAgain={() => game.restart()}
                onFreePlay={link.leave}
                onDaily={() => void game.openDaily()}
                createChallenge={(name) => game.createChallenge(name)}
                onVideo={onVideo && (() => onVideo())}
                videoProblem={videoProblem}
              />
            )}
          </div>
          {video && view.result.replayed && (
            <VideoMaker game={game} result={view.result} best={view.result.replayed} rank={rank} onClose={closeVideo} />
          )}
        </>
      )}
      {boards.open && (
        <div hidden={!!view.watching}>
          <BoardPanel game={game} boards={boards} kind={boards.open} />
        </div>
      )}
      {!video && <SoundButton aside={!counting} />}
      {debug === 'fps' && <FpsTest view={view} />}
      {debug === '' && <DebugInfo view={view} />}
    </>
  )
}

/** Numbers behind the last throw, for tuning. Shown with ?debug in the address. */
function DebugInfo({ view: { lastThrow } }: { view: View }) {
  if (!lastThrow) return null
  const { flick, input } = lastThrow
  return (
    <pre className="debug">
      {[
        `flick   ${flick.speed.toFixed(0)} px/s`,
        `angle   ${((flick.angle * 180) / Math.PI).toFixed(1)} deg`,
        `curve   ${flick.curve.toFixed(2)}`,
        `throw   ${input.speed.toFixed(2)} m/s`,
        `squeeze ${(input.squeeze * 100).toFixed(0)}%`,
      ].join('\n')}
    </pre>
  )
}
