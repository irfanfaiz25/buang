import type { CSSProperties, ReactNode } from 'react'
import { useToss } from './useToss'

interface Props {
  /** Says what it looks like and where it sits, see styles/result.css. */
  kind: string
  /** Degrees. */
  tilt: number
  /** Seconds until it jumps out. */
  delay: number
  picture?: ReactNode
  children: ReactNode
}

/** Jumps out of the pouch, and can be moved and tossed around after that. Only for fun: nothing depends on it. */
export function Sticker({ kind, tilt, delay, picture, children }: Props) {
  const toss = useToss<HTMLDivElement>()
  const style = { '--tilt': `${tilt}deg`, '--delay': `${delay}s` } as CSSProperties
  return (
    <div className={`sticker ${kind}`} style={style} {...toss}>
      {picture}
      <span>{children}</span>
    </div>
  )
}
