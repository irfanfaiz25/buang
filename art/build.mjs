/**
 * Rebuilds the 3D assets in src/assets with Blender.
 *   npm run art              everything, final quality
 *   npm run art -- room      only some parts: room, bin, paper, page, can, bag, hand, fan, ibu_kos
 *   npm run art -- --draft   fast and noisy, to check a change
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
// Node runs TypeScript without extra tools as long as config.ts has no imports.
import { BIN, DOOR, FAN, FURNITURE, ITEMS, ROOM, SQUEEZE_STAGES } from '../src/game/config.ts'

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, '../src/assets')
const parts = ['room', 'bin', 'paper', 'page', 'can', 'bag', 'hand', 'fan', 'ibu_kos']
const args = process.argv.slice(2)
const draft = args.includes('--draft')
const wanted = args.filter((arg) => arg !== '--draft')
const unknown = wanted.filter((part) => !parts.includes(part))
if (unknown.length) {
  console.error(`Unknown part: ${unknown.join(', ')}. Choose from: ${parts.join(', ')}`)
  process.exit(1)
}

mkdirSync(out, { recursive: true })
const blender = process.env.BLENDER ?? 'blender'
const settings = JSON.stringify({ room: ROOM, bin: BIN, items: ITEMS, furniture: FURNITURE, door: DOOR, fan: FAN, stages: SQUEEZE_STAGES, out, draft })

for (const part of wanted.length ? wanted : parts) {
  console.log(`\n== ${part}`)
  const { status, error } = spawnSync(
    blender,
    ['--background', '--factory-startup', '--python-exit-code', '1', '--python', join(here, `${part}.py`), '--', settings],
    { stdio: ['ignore', 'inherit', 'inherit'] },
  )
  if (error) console.error(`Could not start Blender ("${blender}"). Install it or set BLENDER to its path.`)
  if (status !== 0) process.exit(1)
}
