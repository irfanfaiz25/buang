import type { ReactNode } from 'react'

const line = (d: string): ReactNode => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
)

/** Always beside a word or on a labelled button, so they say nothing themselves. */
export const icons = {
  tear: line('M5 12h14m-6-6 6 6-6 6'),
  share: line('M12 15V3m-4 4 4-4 4 4M5 12v8h14v-8'),
  video: line('M6 6h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3ZM15 11l6-3v8l-6-3'),
  board: line('M5 20v-7M12 20V5M19 20v-4'),
  again: line('M20 12a8 8 0 1 1-2.5-5.8M20 3v4.5h-4.5'),
  calendar: line('M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM4 10h16M8.5 3v4M15.5 3v4'),
  ball: line('M8.5 4 15 3l5 5 1 6-4 6-8 1-6-5 1-7ZM8.5 4 11 9l9-1M11 9l-2 6-6 1M9 15l8 5'),
  pencil: line('M5 19l1-4L16 5l3 3L9 18Z'),
  bin: line('M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13'),
  check: line('m5 12.5 4.5 4.5L19 7.5'),
  play: (
    <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 5.5v13l10.5-6.5Z" />
    </svg>
  ),
  crown: (
    <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="m4 8 4.5 4L12 6l3.5 6L20 8l-1.5 10h-13Z" />
    </svg>
  ),
}
