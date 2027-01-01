import { useEffect, useState } from 'react'
import type { View } from '../game/game'
import { onEachFrame } from './frame-loop'
import { reportFrames } from './frame-times'

const STORE = 'buang-fps-rounds'

function load(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) ?? '[]')
  } catch {
    return []
  }
}

function save(rounds: string[]) {
  try {
    sessionStorage.setItem(STORE, JSON.stringify(rounds))
  } catch {
    // The list then starts again after a reload.
  }
}

const pictureWidth = () => document.querySelector('canvas')?.width ?? 0

/** Frame rate of every round, to check real phones. Shown with ?debug=fps in the address. */
export function FpsTest({ view }: { view: View }) {
  const [rounds, setRounds] = useState(load)
  const [live, setLive] = useState('')
  const playing = view.screen === 'play' && view.phase !== 'ready'

  useEffect(() => {
    if (!playing) return
    const times: number[] = []
    const widths = [pictureWidth()]
    const stop = onEachFrame((ms) => times.push(ms))
    const timer = setInterval(() => {
      const width = pictureWidth()
      if (width !== widths[widths.length - 1]) widths.push(width)
      setLive(`${reportFrames(times.slice(-60))?.fps.toFixed(0) ?? '-'} fps, ${width} px`)
    }, 500)
    return () => {
      stop()
      clearInterval(timer)
      const r = reportFrames(times)
      if (!r) return
      const line = `${r.fps.toFixed(0)} fps, slowest ${r.slowest.toFixed(0)}, hitches ${r.hitches} (${r.worst.toFixed(0)} ms), ${widths.join('>')} px`
      setRounds((old) => {
        const next = [...old, line].slice(-6)
        save(next)
        return next
      })
    }
  }, [playing])

  // One short line while playing: drawing the list must not change what it measures.
  if (playing) return <pre className="debug">{live}</pre>
  if (rounds.length === 0) return null
  return <pre className="debug rounds">{rounds.map((line, i) => `${i + 1}. ${line}`).join('\n')}</pre>
}
