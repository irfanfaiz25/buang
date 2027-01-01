import type { ReactNode } from 'react'
import { BLUE, CREAM, INK, LIGHT_BLUE, RED } from '../colors'

interface CutProps {
  /** Left, top, width and height of the picture. */
  box: [number, number, number, number]
  /** The outline that is cut out. */
  shape: ReactNode
  children: ReactNode
}

/** A die-cut sticker: the picture with a cream edge, and around that the ink line of the logo. */
function Cut({ box: [x, y, w, h], shape, children }: CutProps) {
  return (
    <svg viewBox={`${x - 11} ${y - 11} ${w + 22} ${h + 22}`} aria-hidden="true">
      <g fill={INK} stroke={INK} strokeWidth={20} strokeLinejoin="round">
        {shape}
      </g>
      <g fill={CREAM} stroke={CREAM} strokeWidth={13} strokeLinejoin="round">
        {shape}
      </g>
      {children}
    </svg>
  )
}

const WAVES = 14
const MEDAL = `M${Array.from({ length: 144 }, (_, i) => {
  const angle = (i * Math.PI) / 72
  const r = 47 + 3 * Math.cos(WAVES * angle)
  return `${(50 + r * Math.cos(angle)).toFixed(1)} ${(50 + r * Math.sin(angle)).toFixed(1)}`
}).join('L')}Z`

export const Medal = ({ color }: { color: string }) => (
  <Cut box={[0, 0, 100, 100]} shape={<path d={MEDAL} />}>
    <path d={MEDAL} fill={color} />
  </Cut>
)

/** A ball of crumpled paper in a box of 100 by 100. */
const PAPER = (
  <>
    <path d="M27 9 45 4l13 5 17-3 12 15 10 11-3 19 4 15-12 14-5 13-20 1-14 5-16-8-15-2-4-17L2 58l6-17-2-15 14-6Z" fill={CREAM} />
    <path d="M58 9 47 27l21 6 19-12-12-15ZM8 41l19-6 9 21-24 16L2 58ZM61 94l-3-21 24-9 4 16-5 13Z" fill="#ddd6c8" />
    <path d="m47 27-20 8 9 21 22 17 10-24V33Z" fill="#f1ebdf" />
    <path d="m68 33 29-1-3 19-26-2ZM36 56l22 17 3 21-14 5-16-8Z" fill="#cbc3b3" />
    <path d="m27 9 20 18-20 8L6 26M68 49l14 15 12-13M36 56 31 91" stroke="#a79f8f" strokeWidth={1.6} fill="none" strokeLinejoin="round" />
  </>
)

export const PaperBall = () => (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    {PAPER}
  </svg>
)

const BIN_BODY = 'M12 28h96l-9 92q-1 10-11 10H32q-10 0-11-10Z'
const BIN_RIM = 'M4 20q0-8 8-8h96q8 0 8 8v10H4Z'

export const Bin = () => (
  <Cut
    box={[0, -26, 120, 156]}
    shape={
      <>
        <path d={BIN_RIM + BIN_BODY} />
        <circle cx={62} cy={2} r={27} />
      </>
    }
  >
    <g transform="translate(34 -27) scale(.56)">{PAPER}</g>
    <path d={BIN_BODY} fill={BLUE} />
    <path d={BIN_RIM} fill={LIGHT_BLUE} />
  </Cut>
)

export const Calendar = () => (
  <Cut box={[0, 0, 100, 106]} shape={<rect width={100} height={106} rx={13} />}>
    <rect width={100} height={106} rx={13} fill={CREAM} />
    <path d="M0 28V13A13 13 0 0 1 13 0h74a13 13 0 0 1 13 13v15Z" fill={RED} />
    <circle cx={28} cy={13} r={5} fill={INK} />
    <circle cx={72} cy={13} r={5} fill={INK} />
  </Cut>
)
