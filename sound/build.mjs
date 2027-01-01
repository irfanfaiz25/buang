/**
 * Cuts the recordings in sound/source into the files the game loads. Needs ffmpeg.
 *   npm run sound
 * Writes to src/assets:
 *   sounds.mp3, sounds.json   all short sounds in one file, and where each one is
 *   street.mp3, fan.mp3       sounds that repeat without a seam
 */
import { spawnSync } from 'node:child_process'
import { existsSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RATE = 44100
const here = fileURLToPath(new URL('.', import.meta.url))
const out = join(here, '../src/assets')

/** Every short sound has a few versions, so it does not repeat like a machine. [recording, start, seconds] */
const CLIPS = {
  'squeeze-paper': [[851248, 0.6, 0.32], [851248, 1.1, 0.32], [851248, 1.75, 0.3], [851248, 6.5, 0.32], [108449, 6.4, 0.34], [108449, 12.2, 0.34]],
  'squeeze-can': [[780536, 0.58, 0.32], [780537, 0, 0.42], [780537, 0.54, 0.4], [780539, 0, 0.3], [689774, 0.51, 0.36]],
  'squeeze-bag': [[663672, 4.2, 0.36], [663672, 5.6, 0.36], [663672, 7.3, 0.36], [663672, 9.4, 0.36], [663672, 11.5, 0.36]],
  throw: [[463763, 1.29, 0.27], [463763, 4.69, 0.29], [463763, 7.11, 0.28], [463763, 8.66, 0.29]],
  'land-paper': [[613296, 0.19, 0.4], [851248, 6.03, 0.24], [851248, 8.13, 0.27], [851248, 5.51, 0.28]],
  'land-can': [[851584, 1.47, 0.4], [851584, 3.52, 0.42], [851584, 6.9, 0.3], [851584, 12.71, 0.36], [851584, 13.77, 0.38], [851584, 15.73, 0.4]],
  'land-bag': [[850722, 0.12, 0.45], [365520, 1.7, 0.32], [365520, 5.75, 0.36]],
  bin: [[128618, 0.62, 0.42], [128618, 4.53, 0.42], [128618, 9.74, 0.38], [648723, 9.17, 0.26], [648723, 12.3, 0.36]],
  'bin-move': [[128618, 14.4, 0.6]],
  soft: [[582114, 0.18, 0.22], [872227, 0.01, 0.3], [108521, 2.74, 0.22]],
  wood: [[855312, 0.11, 0.22], [855312, 1.11, 0.22], [855312, 3.11, 0.22]],
  knock: [[571671, 1.28, 0.75], [571671, 4.86, 0.75]],
  'door-open': [[216878, 0.27, 0.32], [367052, 0.55, 0.7]],
  'door-creak': [[367052, 1.3, 0.8]],
  'door-close': [[213404, 0.17, 0.45], [125958, 1.86, 0.6]],
  'kos-angry': [['kos-berisik', 0.23, 0.76], ['kos-beresin', 0.27, 1.68], ['kos-uang', 0.15, 1.16]],
  'kos-happy': [['kos-gitu-dong', 0.15, 1.57]],
}
/** The ibu kos in the open door: less noise and even loudness, with a little of the room. */
const DOORWAY = ['highpass=f=130', 'afftdn=nr=12:nf=-45', 'acompressor=threshold=0.08:ratio=3:attack=5:release=80:makeup=2', 'aecho=0.9:0.8:13|29:0.18|0.1'].join(',')
/**
 * And through the closed door: less noise, even loudness, dull highs and a small hallway.
 * Not duller than this, or her words get lost on a phone speaker.
 */
const DOOR = [
  'highpass=f=170', 'afftdn=nr=12:nf=-45', 'acompressor=threshold=0.08:ratio=3:attack=5:release=80:makeup=2',
  'lowpass=f=1700:p=1', 'equalizer=f=450:t=q:w=1:g=3', 'aecho=0.9:0.8:19|37|61:0.28|0.2|0.12',
].join(',')
/** Recordings with a hum below their real sound, and the ones of the ibu kos. */
const FILTERS = {
  'kos-berisik': DOORWAY, 'kos-beresin': DOORWAY, 'kos-uang': DOORWAY, 'kos-gitu-dong': DOOR,
  663672: 'highpass=f=250,highpass=f=250', 365520: 'highpass=f=150', 851248: 'highpass=f=120',
}
/** filter is for ffmpeg. The street is heard through a window; the fan was recorded far too close, which makes it boom. */
const LOOPS = {
  street: { source: 567314, start: 1, seconds: 24, blend: 2, bitrate: '56k', filter: 'highpass=f=120,lowpass=f=5000' },
  fan: { source: 170870, start: 1, seconds: 7, blend: 1, bitrate: '48k', filter: 'highpass=f=110,highpass=f=110,treble=g=6:f=1500' },
}

/** Silence between sounds, so MP3 smearing never reaches the next one. */
const GAP = 0.12
/** MP3 adds silence at the start, and browsers differ in how much they remove. The loader looks for this click. */
const MARK = 0.05
/** Loops have extra on both ends for the same reason. */
const MARGIN = 0.2
/** Loudness of the loudest 50 ms, or of a whole loop, as RMS. */
const CLIP_LEVEL = 0.2
const LOOP_LEVEL = 0.1


function ffmpeg(args, input) {
  const { status, stdout, stderr, error } = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 2 ** 30 })
  if (error) throw new Error('Could not start ffmpeg. Install it first.')
  if (status !== 0) throw new Error(stderr.toString())
  return stdout
}

function read(source, filter = 'highpass=f=60') {
  const file = ['ogg', 'm4a'].map((type) => join(here, 'source', `${source}.${type}`)).find(existsSync)
  if (!file) throw new Error(`No recording called "${source}"`)
  const raw = ffmpeg(['-i', file, '-af', filter, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'])
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length))
}

function write(name, samples, quality) {
  const file = join(out, name)
  ffmpeg(['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', ...quality, file], Buffer.from(samples.buffer))
  console.log(`${name}: ${(samples.length / RATE).toFixed(1)} s, ${Math.round(statSync(file).size / 1024)} KB`)
}

const rms = (samples) => Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)

function clip(samples, start, seconds) {
  const from = Math.round(start * RATE)
  const part = samples.slice(from, from + Math.round(seconds * RATE))
  if (part.length < seconds * RATE - 1) throw new Error('Clip runs past the end of its recording')
  const [fadeIn, fadeOut] = [0.003 * RATE, Math.min(0.12, seconds * 0.4) * RATE]
  for (let i = 0; i < part.length; i++) part[i] *= Math.min(1, i / fadeIn, ((part.length - i) / fadeOut) ** 1.5)
  const window = Math.round(0.05 * RATE)
  let loudest = 0
  for (let i = 0; i + window <= part.length; i += window >> 1) loudest = Math.max(loudest, rms(part.subarray(i, i + window)))
  const gain = CLIP_LEVEL / loudest
  // Rounds off the few peaks that would clip.
  return part.map((v) => Math.tanh(v * gain * 0.9) * 0.95)
}

function loop(samples, { start, seconds, blend }) {
  const from = Math.round(start * RATE)
  const [length, mix] = [Math.round(seconds * RATE), Math.round(blend * RATE)]
  if (from + length + mix > samples.length) throw new Error('Loop runs past the end of its recording')
  const once = samples.slice(from, from + length)
  // The start fades in over what comes after the end, so the end leads into the start.
  for (let i = 0; i < mix; i++) {
    const t = (i / mix) * (Math.PI / 2)
    once[i] = once[i] * Math.sin(t) + samples[from + length + i] * Math.cos(t)
  }
  const gain = LOOP_LEVEL / rms(once)
  const margin = Math.round(MARGIN * RATE)
  return Float32Array.from({ length: length + 2 * margin }, (_, i) => Math.tanh(once[(i - margin + length) % length] * gain))
}

const recordings = new Map()
const recording = (source) => recordings.get(source) ?? recordings.set(source, read(source, FILTERS[source])).get(source)

const pieces = []
const places = {}
let at = 0
const add = (samples) => {
  pieces.push(samples)
  at += samples.length
}
const silence = (seconds) => new Float32Array(Math.round(seconds * RATE))
add(silence(MARK))
add(new Float32Array(44).fill(0.9))
add(silence(GAP))
for (const [name, versions] of Object.entries(CLIPS)) {
  places[name] = versions.map(([source, start, seconds]) => {
    const place = [+(at / RATE).toFixed(4), seconds]
    add(clip(recording(source), start, seconds))
    add(silence(GAP))
    return place
  })
}
const all = new Float32Array(at)
pieces.reduce((offset, piece) => (all.set(piece, offset), offset + piece.length), 0)

write('sounds.mp3', all, ['-q:a', '3'])
for (const [name, { source, filter, bitrate, ...cut }] of Object.entries(LOOPS)) write(`${name}.mp3`, loop(read(source, filter), cut), ['-b:a', bitrate])
const loops = Object.fromEntries(Object.entries(LOOPS).map(([name, { seconds }]) => [name, { start: MARGIN / 2, seconds }]))
writeFileSync(join(out, 'sounds.json'), `${JSON.stringify({ mark: MARK, clips: places, loops }, null, 1)}\n`)
