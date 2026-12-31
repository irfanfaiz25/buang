import type { Game } from '../../game/game'
import { Bin } from './Bin'
import { CameraRig } from './CameraRig'
import { Fan } from './Fan'
import { HeldItem, ThrownItems } from './Items'
import { Room } from './Room'

export function Scene({ game }: { game: Game }) {
  return (
    <>
      {/* First, because it advances the game that the others draw. */}
      <ThrownItems game={game} />
      <CameraRig game={game} />
      <hemisphereLight args={['#fff6e6', '#8d8375', 1.5]} />
      <directionalLight
        castShadow
        position={[1.3, 4, 0.6]}
        target-position={[0, 0, -2.4]}
        intensity={2}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-2.4}
        shadow-camera-right={2.4}
        shadow-camera-top={3}
        shadow-camera-bottom={-3}
        shadow-camera-far={9}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <Room />
      <Fan game={game} />
      <Bin game={game} />
      <HeldItem game={game} />
    </>
  )
}
