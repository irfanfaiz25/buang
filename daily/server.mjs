// Runs the server on this computer, with its own databases and its own secret. Nothing here touches Cloudflare.
// `npm run dev` passes everything under /api on to it.
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const wrangler = (...args) => {
  const { status } = spawnSync('npx', ['wrangler', ...args], { cwd: root, stdio: 'inherit' })
  if (status) process.exit(status)
}

// Values for this computer only. Git ignores the file, and what is there already stays.
const vars = `${root}.dev.vars`
const random = () => randomBytes(32).toString('hex')
const present = existsSync(vars) ? readFileSync(vars, 'utf8') : ''
for (const [name, value] of [['DAILY_SECRET', random()], ['CHECK_KEY', random()], ['ADMIN_WITHOUT_SIGN_IN', 'yes'], ['ACCESS_TEAM', '']]) {
  if (!new RegExp(`^${name}=`, 'm').test(present)) appendFileSync(vars, `${name}=${value}\n`, { mode: 0o600 })
}
// Wrangler wants the folder of the built game, also when only the server is used.
mkdirSync(`${root}dist`, { recursive: true })
wrangler('d1', 'execute', 'buang-stats', '--local', '--file', 'stats/schema.sql')
wrangler('d1', 'execute', 'buang-daily', '--local', '--file', 'daily/schema.sql')
// Keeps the address the game was opened at, which the server compares with who is asking.
wrangler('dev', '--port', '8787', '--infer-origin-from-routes=false', ...process.argv.slice(2))
