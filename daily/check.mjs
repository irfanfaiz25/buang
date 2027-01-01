// Plays the best scores of today and yesterday again and tells the server which are right.
// Runs at GitHub, see .github/workflows/check-scores.yml. On this computer: npm run check
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const local = process.argv.includes('--local')
const url = `${local ? 'http://localhost:8787' : 'https://buang.my.id'}/api/daily/check`
if (local) process.loadEnvFile(new URL('../.dev.vars', import.meta.url))
const key = process.env.CHECK_KEY
if (!key) throw new Error('CHECK_KEY is missing')

/** The server cannot be used now. The next run tries again, so this is no reason for a mail from GitHub. */
class Away extends Error {}

async function ask(init = {}) {
  let answer
  try {
    answer = await fetch(url, { ...init, headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) })
  } catch (error) {
    throw new Away(String(error))
  }
  if (answer.status === 429 || answer.status >= 500) throw new Away(`The server answered ${answer.status}`)
  if (!answer.ok) throw new Error(`The server answered ${answer.status}`)
  return answer.json()
}

const { module } = await runnerImport(fileURLToPath(new URL('./check-scores.ts', import.meta.url)), { configFile: false, logLevel: 'error' })
try {
  const { right, wrong } = await module.checkScores(ask)
  // The log of a public repository can be read by everybody: no names or ids.
  console.log(`Checked ${right + wrong} scores: ${right} right, ${wrong} made up.`)
} catch (error) {
  if (!(error instanceof Away)) throw error
  console.log(`::warning::${error.message}`)
}
