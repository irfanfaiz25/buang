/**
 * Draws the logo and the icons:
 *   node art/logo.mjs <BagelFatOne-Regular.ttf> <path to opentype.js>
 * Writes public/logo.svg and public/icon.svg. The letters become shapes, so no font is needed to show them.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [fontFile, library] = process.argv.slice(2)
if (!fontFile || !library) throw new Error('Usage: node art/logo.mjs <font.ttf> <path to opentype.js>')
const opentype = createRequire(import.meta.url)(resolve(library))
const data = readFileSync(fontFile)
const font = opentype.parse(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
const out = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url))

const INK = '#24211c'
const PAPER = '#fffdf8'
const BIN = '#1f5fa8'
const RUST = '#c8402f'
const SIZE = 200

/** A crumpled ball: a ring of uneven corners around a few folds. */
function ball(x, y, r) {
  const corner = (angle, share) => [x + Math.cos(angle) * r * share, y + Math.sin(angle) * r * share]
  const ring = [1, 0.9, 1.04, 0.92, 1, 0.88, 1.05, 0.93, 0.98].map((share, i) => corner((i / 9) * 2 * Math.PI - 0.4, share))
  const inner = [0.5, 0.35, 0.55].map((share, i) => corner((i / 3) * 2 * Math.PI + 0.5, share))
  const shape = (points) => `M${points.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join('L')}Z`
  const shades = ['#ffffff', '#efeadd', '#ddd6c6', '#d2cab8', '#e6dfd0', '#f6f2e8', '#ffffff', '#f3eee2', '#fbf8f0']
  const flaps = ring.map((point, i) => {
    const next = ring[(i + 1) % ring.length]
    return `<path fill="${shades[(i + 7) % 9]}" d="${shape([point, next, inner[Math.floor((((i + 1) % 9) / 9) * 3)]])}"/>`
  })
  return { outline: shape(ring), drawing: `<path fill="#e9e3d5" d="${shape(ring)}"/>${flaps.join('')}<path fill="#faf7ef" d="${shape(inner)}"/>` }
}

/** Letters dance a little, as on a hand-painted sign. */
const LETTERS = [['B', -5, 4], ['u', 3, -2], ['a', -3, 3], ['n', 3, -3], ['g', -2, 0]]
let x = 40
const base = 190
const shapes = LETTERS.map(([letter, turn, lift]) => {
  const width = font.getAdvanceWidth(letter, SIZE)
  const shape = `<path transform="rotate(${turn} ${(x + width / 2).toFixed(1)} ${base - 60})" d="${font.getPath(letter, x, base - lift, SIZE).toPathData(1)}"/>`
  x += width - 3
  return shape
})
// The exclamation mark is an item flying into the bin: its dot is the paper ball.
const stem = `M${x + 14} ${base - 148}q26 -14 52 2q-2 56 -14 98q-9 9 -21 -1q-14 -48 -17 -99Z`
const dot = ball(x + 33, base - 14, 25)
const word = shapes.join('')
const width = Math.round(x + 110)
const height = 268

writeFileSync(out('logo.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Buang!">
<g transform="rotate(-3 ${width / 2} ${height / 2})" stroke-linejoin="round">
<g fill="${INK}" stroke="${INK}" stroke-width="30"><g transform="translate(0 8)">${word}<path d="${stem}"/><path d="${dot.outline}"/></g>${word}<path d="${stem}"/><path d="${dot.outline}"/></g>
<g fill="${PAPER}">${word}</g>
<path fill="${RUST}" d="${stem}"/>
${dot.drawing}
</g>
</svg>
`)

const paper = ball(262, 118, 84)
writeFileSync(out('icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" fill="#e9c46a"/>
<g stroke="${INK}" stroke-width="26" stroke-linejoin="round"><path d="${paper.outline}"/></g>${paper.drawing}
<g stroke="${INK}" stroke-width="22" stroke-linejoin="round"><path fill="${BIN}" d="M118 268h276l-32 186q-2 14 -16 14H166q-14 0 -16 -14Z"/><path fill="#2f77c6" d="M96 232h320q14 0 14 14v24q0 14 -14 14H96q-14 0 -14 -14v-24q0 -14 14 -14Z"/></g>
<path stroke="#174a85" stroke-width="16" stroke-linecap="round" d="M200 318l12 110M256 318v110M312 318l-12 110"/>
</svg>
`)
console.log(`logo ${width} x ${height}`)
