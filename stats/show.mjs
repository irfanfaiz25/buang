/** Prints the visitor numbers. npm run stats [-- days] [--local] */
import { spawnSync } from 'node:child_process'

const args = process.argv.slice(2)
const days = Math.min(Math.max(Number(args.find((arg) => /^\d+$/.test(arg))) || 14, 1), 365)
const where = args.includes('--local') ? '--local' : '--remote'
/** Reports in a day from which the shared free allowance needs attention. */
const BUSY = 30_000

const { status, stdout, stderr } = spawnSync(
  'npx',
  ['wrangler', 'd1', 'execute', 'buang-stats', where, '--json', '--command', `SELECT * FROM daily ORDER BY day DESC LIMIT ${days}`],
  { encoding: 'utf8' },
)
if (status !== 0) {
  console.error(stderr || stdout)
  process.exit(1)
}
const rows = JSON.parse(stdout.slice(stdout.indexOf('[')))[0].results
if (rows.length === 0) {
  console.log('Belum ada kunjungan.')
  process.exit()
}

const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '-')
const visits = (label, r) => ({
  Hari: label,
  Kunjungan: r.visits,
  'Pernah main': r.came_back,
  'Dari tantangan': r.invited,
  'Game terbuka': percent(r.loaded, r.visits),
  'Rata-rata loading': r.loaded ? `${(r.load_seconds / r.loaded).toFixed(1)} dtk` : '-',
  Gagal: r.failed,
  'Tanpa 3D': r.no_3d,
  Main: percent(r.played, r.visits),
  'Ronde selesai': r.rounds,
  'Tantangan dikirim': r.shares,
})
const daily = (label, r) => ({
  Hari: label,
  'Main harian': r.daily_players,
  'Kesempatan per pemain': r.daily_players ? (r.daily_tries / r.daily_players).toFixed(1) : '-',
  'Kemarin juga main': percent(r.daily_again, r.daily_players),
  '7 hari beruntun': r.daily_week,
  'Buka papan skor': r.board_opened,
  'Masuk papan skor': r.board_joined,
  'Masuk papan minggu ini': r.weekly_joined,
  'Hasil dibagikan': r.daily_shares,
  'Datang dari link harian': r.daily_invited,
  'Video dibagikan': r.videos,
})
const total = rows.reduce((sum, row) => Object.fromEntries(Object.keys(row).map((key) => [key, (sum[key] ?? 0) + row[key]])), {})
for (const [title, line] of [['Kunjungan', visits], ['Tantangan harian dan video', daily]]) {
  console.log(`\n${title}`)
  console.table([...rows.map((row) => line(row.day, row)), line('Total', total)])
}
if (rows.some((row) => row.reports > BUSY)) {
  console.log('Ramai! Jatah gratis Cloudflare (100.000 per hari, dipakai bersama proyek lain) mulai terpakai banyak. Lihat stats/README.md.')
}
