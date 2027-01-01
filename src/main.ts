import { download } from './boot/download'
import { FILES, type FileName, type Files } from './boot/files'
import { loadingScreen } from './boot/loading-screen'
import { physicsFile } from './boot/physics-file'
import { Progress } from './boot/progress'
import { count, startStats } from './boot/stats'

/** This file stays small: it shows progress while the heavy parts arrive. */

/** Browsers do not tell how much of a script has arrived, so the game's code counts at once. About its compressed size. */
const CODE_BYTES = 400_000
const names = Object.keys(FILES) as FileName[]
const progress = new Progress({ code: CODE_BYTES, ...Object.fromEntries(names.map((name) => [name, __FILE_SIZES__[name].transfer])) })
const report = (name: string, bytes: number) => {
  progress.set(name, bytes)
  loadingScreen.progress(progress.percent)
}

async function loadCode() {
  const code = await Promise.all([import('./game-start'), import('@dimforge/rapier3d-compat')])
  report('code', CODE_BYTES)
  return code
}

function ready() {
  loadingScreen.done()
  count('loaded')
  count('load_seconds', Math.ceil(performance.now() / 1000))
}

function fail() {
  loadingScreen.fail()
  // Leaving the page also breaks off downloads. By then nobody is here for this timer.
  setTimeout(() => count(has3d() ? 'failed' : 'no_3d'), 1000)
}

const has3d = () => document.createElement('canvas').getContext('webgl2') !== null

async function start() {
  const files = {} as Files
  const [[game, physics]] = await Promise.all([
    loadCode(),
    ...names.map(async (name) => {
      const { bytes, transfer } = __FILE_SIZES__[name]
      files[name] = await download(FILES[name], (arrived) => report(name, (arrived / bytes) * transfer))
    }),
  ])
  loadingScreen.preparing()
  physicsFile.bytes = files['physics.wasm']
  await physics.default.init()
  await game.startGame(files, { onReady: ready, onFail: fail })
}

startStats()
count('visits')
start().catch((error) => {
  console.error(error)
  fail()
})
