import { useSyncExternalStore } from 'react'
import { isMuted, onMuteChange, setMuted } from '../audio/sound'
import { strings } from './strings'

/** In the middle while the score and the clock take the corners, otherwise aside. */
export function SoundButton({ aside }: { aside: boolean }) {
  const muted = useSyncExternalStore(onMuteChange, isMuted)
  return (
    <button type="button" className={aside ? 'sound aside' : 'sound'} aria-label={muted ? strings.unmute : strings.mute} onClick={() => setMuted(!muted)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z" fill="currentColor" />
        {muted ? <path d="m16 9.5 5 5m0-5-5 5" /> : <path d="M15.5 9.2a4 4 0 0 1 0 5.6M18.2 6.5a7.8 7.8 0 0 1 0 11" />}
      </svg>
    </button>
  )
}
