import type { Game } from '../../game/game'
import { Bin } from './Bin'
import { CameraRig } from './CameraRig'
import { Door } from './Door'
import { Fan } from './Fan'
import { HitBurst } from './HitBurst'
import { Hand } from './Hand'
import { IbuKos } from './IbuKos'
import { ItemShadows } from './ItemShadows'
import { ThrownItems } from './Items'
import { Room } from './Room'

/** There are no lamps here: the room carries baked light, and lights everything else through its environment. */
export function Scene({ game }: { game: Game }) {
  return (
    <>
      {/* First, because it advances the game that the others draw. */}
      <ThrownItems game={game} />
      <CameraRig game={game} />
      <Room />
      <Door game={game} />
      <Fan game={game} />
      <Bin game={game} />
      <IbuKos game={game} />
      <HitBurst game={game} />
      <ItemShadows game={game} />
      <Hand game={game} />
    </>
  )
}
