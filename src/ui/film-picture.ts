import type { HitScore } from '../game/scoring'
import type { Film } from '../game/film'
import { BLUE, BUTTER, CREAM, INK, RED } from './colors'
import { hitExtras } from './hit-extras'
import { ADDRESS, coverWith, Lettering, loadLogo } from './lettering'
import { formatNumber, strings } from './strings'

/** Upright, the shape of stories and reels. */
export const FILM_SIZE = { width: 720, height: 1280 }

const FLASH = 0.16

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
  private readonly letters: Lettering

  private constructor(
    readonly canvas: HTMLCanvasElement,
    logo: CanvasImageSource,
  ) {
    Object.assign(canvas, FILM_SIZE)
    this.draw = canvas.getContext('2d', { alpha: false })!
    this.letters = new Lettering(this.draw, logo)
  }

  static on = async (canvas: HTMLCanvasElement) => new FilmPicture(canvas, await loadLogo())

  paint(room: HTMLCanvasElement, film: Film, facts: FilmFacts) {
    coverWith(this.draw, room)
    if (film.shot === 'throw') this.throwShot(film)
    else if (film.shot === 'again') this.againShot(film, facts.throw)
    else this.card(film.age, facts)
    if (film.shot !== 'throw' && film.age < FLASH) this.cover('#fff', 0.85 * (1 - film.age / FLASH))
  }

  private throwShot({ age, sinceHit }: Film) {
    if (sinceHit < 0) this.letters.text(strings.film.question, 170, 88, CREAM, pop(age, 0.05), -0.05)
    else this.letters.text(strings.film.answer, 220, 150, BUTTER, pop(sinceHit, 0), 0.04)
  }

  private againShot({ age, sinceHit }: Film, score: HitScore) {
    this.letters.chip(strings.film.slow, 120, 34, RED, pop(age, 0.1))
    if (sinceHit < 0) return
    this.letters.text(`+${countUp(score.points, sinceHit, 0, 0.4)}`, 270, 170, BUTTER, pop(sinceHit, 0), -0.04)
    hitExtras(score).forEach((extra, i) => this.letters.chip(extra, 400 + i * 68, 38, INK, pop(sinceHit, 0.25 + i * 0.15)))
  }

  private card(age: number, { score, newBest, rank }: FilmFacts) {
    this.cover(INK, 0.62 * part(age, 0, 0.3))
    this.letters.sign(300, 540 * pop(age, 0.05))
    this.letters.text(newBest ? strings.film.newBest : strings.film.score, 490, 54, CREAM, pop(age, 0.25))
    this.letters.text(countUp(score, age, 0.3, 0.7), 620, 190, BUTTER, pop(age, 0.3))
    if (rank) this.letters.chip(rank, 770, 46, RED, pop(age, 0.6))
    const lower = rank ? 90 : 0
    this.letters.text(strings.film.dare, 790 + lower, 78, CREAM, pop(age, 0.75), -0.04)
    this.letters.chip(ADDRESS, 930 + lower, 60, BLUE, pop(age, 1))
  }

  private cover(color: string, strength: number) {
    this.draw.globalAlpha = strength
    this.draw.fillStyle = color
    this.draw.fillRect(0, 0, FILM_SIZE.width, FILM_SIZE.height)
    this.draw.globalAlpha = 1
  }
}
