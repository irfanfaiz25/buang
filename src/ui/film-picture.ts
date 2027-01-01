import type { HitScore } from '../game/scoring'
import type { Film } from '../game/film'
import { hitExtras } from './hit-extras'
import { formatNumber, strings } from './strings'

/** Upright, the shape of stories and reels. */
export const FILM_SIZE = { width: 720, height: 1280 }

const INK = '#24211c'
const PAPER = '#fffdf8'
const GOLD = '#f3c94f'
const RUST = '#8a3a14'
const TEAL = '#24565a'
const MIDDLE = FILM_SIZE.width / 2
const FLASH = 0.16
const ADDRESS = 'buang.my.id'

/** 0 to 1 within seconds from a moment on. */
const part = (time: number, from: number, seconds: number) => Math.min(1, Math.max(0, (time - from) / seconds))
/** Grows from nothing and a little past its size, like the texts in the game. */
const pop = (time: number, from: number) => {
  const t = part(time, from, 0.28) - 1
  return 1 + 2.7 * t * t * t + 1.7 * t * t
}
const countUp = (value: number, time: number, from: number, seconds: number) =>
  formatNumber(Math.round(value * (1 - (1 - part(time, from, seconds)) ** 3)))

export interface FilmFacts {
  /** What the throw was worth. */
  throw: HitScore
  /** Result of the whole round. */
  score: number
  newBest: boolean
  /** The place on the public list, in words. */
  rank?: string
}

/**
 * Puts together one picture of the video: the room with texts on top. They stay in the middle,
 * because apps lay their own buttons over the bottom and the right side.
 */
export class FilmPicture {
  private readonly draw: CanvasRenderingContext2D

  private constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly logo: CanvasImageSource,
  ) {
    Object.assign(canvas, FILM_SIZE)
    this.draw = canvas.getContext('2d', { alpha: false })!
    this.draw.textAlign = 'center'
    this.draw.textBaseline = 'middle'
    this.draw.lineJoin = 'round'
  }

  static async on(canvas: HTMLCanvasElement): Promise<FilmPicture> {
    const image = new Image()
    image.src = '/logo.svg'
    await Promise.all([image.decode(), document.fonts.load('40px Display')])
    // Drawing a vector picture again for every frame is slow on phones.
    const logo = Object.assign(document.createElement('canvas'), { width: 704, height: 268 })
    logo.getContext('2d')!.drawImage(image, 0, 0, 704, 268)
    return new FilmPicture(canvas, logo)
  }

  paint(room: HTMLCanvasElement, film: Film, facts: FilmFacts) {
    this.room(room)
    if (film.shot === 'throw') this.throwShot(film)
    else if (film.shot === 'again') this.againShot(film, facts.throw)
    else this.card(film.age, facts)
    if (film.shot !== 'throw' && film.age < FLASH) this.cover('#fff', 0.85 * (1 - film.age / FLASH))
  }

  private room(room: HTMLCanvasElement) {
    const { width, height } = FILM_SIZE
    const scale = Math.max(width / room.width, height / room.height)
    const [w, h] = [room.width * scale, room.height * scale]
    this.draw.drawImage(room, (width - w) / 2, (height - h) / 2, w, h)
  }

  private throwShot({ age, sinceHit }: Film) {
    if (sinceHit < 0) this.text(strings.film.question, 170, 88, PAPER, pop(age, 0.05), -0.05)
    else this.text(strings.film.answer, 220, 150, GOLD, pop(sinceHit, 0), 0.04)
  }

  private againShot({ age, sinceHit }: Film, score: HitScore) {
    this.chip(strings.film.slow, 120, 34, RUST, pop(age, 0.1))
    if (sinceHit < 0) return
    this.text(`+${countUp(score.points, sinceHit, 0, 0.4)}`, 270, 170, GOLD, pop(sinceHit, 0), -0.04)
    hitExtras(score).forEach((extra, i) => this.chip(extra, 400 + i * 68, 38, INK, pop(sinceHit, 0.25 + i * 0.15)))
  }

  private card(age: number, { score, newBest, rank }: FilmFacts) {
    this.cover(INK, 0.62 * part(age, 0, 0.3))
    this.sign(300, 540 * pop(age, 0.05))
    this.text(newBest ? strings.film.newBest : strings.film.score, 490, 54, PAPER, pop(age, 0.25))
    this.text(countUp(score, age, 0.3, 0.7), 620, 190, GOLD, pop(age, 0.3))
    if (rank) this.chip(rank, 770, 46, RUST, pop(age, 0.6))
    const lower = rank ? 90 : 0
    this.text(strings.film.dare, 790 + lower, 78, PAPER, pop(age, 0.75), -0.04)
    this.chip(ADDRESS, 930 + lower, 60, TEAL, pop(age, 1))
  }

  private cover(color: string, strength: number) {
    this.draw.globalAlpha = strength
    this.draw.fillStyle = color
    this.draw.fillRect(0, 0, FILM_SIZE.width, FILM_SIZE.height)
    this.draw.globalAlpha = 1
  }

  /** The logo, by its middle and width. */
  private sign(y: number, width: number) {
    const height = (width * 268) / 704
    this.draw.drawImage(this.logo, MIDDLE - width / 2, y - height / 2, width, height)
  }

  private text(text: string, y: number, size: number, color: string, scale: number, tilt = 0) {
    this.around(y, scale, tilt, () => {
      const { draw } = this
      this.fit(text, size)
      draw.lineWidth = size / 5
      draw.strokeStyle = INK
      draw.strokeText(text, 0, 0)
      draw.fillStyle = color
      draw.fillText(text, 0, 0)
    })
  }

  private chip(text: string, y: number, size: number, color: string, scale: number) {
    this.around(y, scale, 0, () => {
      const { draw } = this
      this.fit(text, size)
      const [w, h] = [draw.measureText(text).width + size * 1.1, size * 1.5]
      draw.fillStyle = color
      draw.beginPath()
      draw.roundRect(-w / 2, -h / 2, w, h, size * 0.45)
      draw.fill()
      draw.fillStyle = PAPER
      draw.fillText(text, 0, size * 0.04)
    })
  }

  /** Sets the font, smaller when the text would not fit. */
  private fit(text: string, size: number) {
    const font = (px: number) => (this.draw.font = `${px}px Display, system-ui, sans-serif`)
    font(size)
    const room = FILM_SIZE.width - 90 - size / 5
    const { width } = this.draw.measureText(text)
    if (width > room) font((size * room) / width)
  }

  private around(y: number, scale: number, tilt: number, paint: () => void) {
    if (scale <= 0) return
    const { draw } = this
    draw.save()
    draw.translate(MIDDLE, y)
    draw.rotate(tilt)
    draw.scale(scale, scale)
    paint()
    draw.restore()
  }
}
