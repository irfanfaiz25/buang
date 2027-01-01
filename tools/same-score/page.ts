import RAPIER from '@dimforge/rapier3d-compat'
import expected from './expected.json'
import { SEEDS, mathPrints, outcomeOf } from './rounds'

/** Plays the rounds on this device and compares them with what Node got. */
const show = (id: string, text: string) => (document.getElementById(id)!.textContent = text)
const breathe = () => new Promise((resolve) => setTimeout(resolve))

async function run() {
  await RAPIER.init()
  const lines: string[] = []
  let [sameScore, samePath, time] = [0, 0, 0]
  for (const [i, seed] of SEEDS.entries()) {
    show('status', `Memainkan ronde ${i + 1} dari ${SEEDS.length}…`)
    await breathe()
    const start = performance.now()
    const mine = outcomeOf(seed)
    time += performance.now() - start
    const node = expected.rounds[i]
    if (mine.score === node.score && mine.hits === node.hits && mine.throws === node.throws) sameScore++
    else lines.push(`Ronde ${i + 1}: di sini ${mine.score}, seharusnya ${node.score}`)
    if (mine.path === node.path) samePath++
  }
  const other = Object.entries(mathPrints()).filter(([name, print]) => expected.math[name as keyof typeof expected.math] !== print)
  const good = sameScore === SEEDS.length
  document.body.dataset.result = good && samePath === SEEDS.length ? 'same' : good ? 'close' : 'different'
  show('status', good ? 'SKOR SAMA SEMUA' : 'ADA SKOR YANG BERBEDA')
  show(
    'report',
    [
      `Skor sama: ${sameScore}/${SEEDS.length}`,
      `Gerakan sama persis: ${samePath}/${SEEDS.length}`,
      `Fungsi berbeda: ${other.map(([name]) => name).join(', ') || 'tidak ada'}`,
      `Waktu per ronde: ${Math.round(time / SEEDS.length / 2)} ms`,
      ...lines,
      '',
      navigator.userAgent,
    ].join('\n'),
  )
}

run().catch((error) => {
  document.body.dataset.result = 'failed'
  show('status', 'UJI GAGAL')
  show('report', String(error))
})
