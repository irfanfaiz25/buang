import { addAfterEffect } from '@react-three/fiber'
import { BLUE, CREAM, INK, RED } from '../colors'
import { ADDRESS, coverWith, Lettering, loadLogo } from '../lettering'

/** Upright, the shape of stories. */
const SIZE = { width: 1080, height: 1920 }
/** What came out of the round lies above this, the logo and the address below. */
const PRIZES_END = 1440
const TOP = 70
/** Without a new picture of the room in this time, the background stays plain (ms). */
const ROOM_PATIENCE = 500
/** The same colours as .holo in styles/result.css. */
const HOLOGRAM = ['#ffd873', '#ffb3a1', '#d9c4ff', '#a9d8ff', '#bff0c9', '#ffd873']

interface Word {
  text: string
  /** Middle and top, from the middle of its sticker. */
  x: number
  y: number
  font: string
  color: string
  outline: number
}

/** One sticker, tape or number as it lies on the screen, in px of the page. */
interface Piece {
  x: number
  y: number
  width: number
  height: number
  /** Radians. */
  tilt: number
  layer: number
  background: string
  radius: number
  hologram: boolean
  drawing?: HTMLImageElement
  words: Word[]
}

/** The result on the screen as a picture to share: the player's own arrangement on the room, without the buttons. */
export async function stickerPicture(title: string, fileName: string): Promise<File> {
  const loot = document.querySelector<HTMLElement>('.prizes .loot')!
  const pieces = await readPieces(loot)
  const logo = await loadLogo()
  const canvas = Object.assign(document.createElement('canvas'), SIZE)
  const draw = canvas.getContext('2d', { alpha: false })!
  draw.fillStyle = '#a9b89a'
  draw.fillRect(0, 0, SIZE.width, SIZE.height)
  await drawRoom(draw)

  const area = loot.getBoundingClientRect()
  const top = Math.min(...pieces.filter(({ words }) => words.some(({ outline }) => outline > 0)).map(({ y, height }) => y - height / 2))
  const scale = Math.min(SIZE.width / area.width, (PRIZES_END - TOP) / (area.bottom - top))
  for (const piece of pieces) {
    // A sticker tossed far away still comes along.
    const inside = (value: number, size: number, end: number) => Math.min(end - (size * scale) / 2, Math.max((size * scale) / 2, value))
    const x = inside(SIZE.width / 2 + (piece.x - (area.left + area.width / 2)) * scale, piece.width, SIZE.width)
    const y = inside(TOP + (piece.y - top) * scale, piece.height, PRIZES_END)
    draw.save()
    draw.translate(x, y)
    draw.rotate(piece.tilt)
    draw.scale(scale, scale)
    paint(draw, piece)
    draw.restore()
  }

  const letters = new Lettering(draw, logo)
  letters.sign(1560, 500)
  letters.chip(title, 1712, 44, RED)
  letters.chip(ADDRESS, 1812, 60, BLUE)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
  if (!blob) throw new Error('The picture could not be made')
  return new File([blob], fileName, { type: 'image/jpeg' })
}

/** Right after the room is drawn, because browsers clear its picture afterwards. */
function drawRoom(draw: CanvasRenderingContext2D): Promise<void> {
  const room = document.querySelector<HTMLCanvasElement>('.stage canvas')!
  return new Promise((resolve) => {
    const finish = () => {
      stop()
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(finish, ROOM_PATIENCE)
    const stop = addAfterEffect(() => {
      coverWith(draw, room)
      finish()
    })
  })
}

/** From the bottom one to the top one. */
async function readPieces(loot: HTMLElement): Promise<Piece[]> {
  const elements = [...loot.querySelectorAll<HTMLElement>('.out, .tape, .sticker')]
  // Somebody was faster than the stickers.
  for (const element of elements) element.getAnimations().forEach((animation) => animation.finish())
  const pieces = elements.map(readPiece).sort((a, b) => a.layer - b.layer)
  await Promise.all(pieces.map(({ drawing }) => drawing?.decode()))
  return pieces
}

function readPiece(element: HTMLElement): Piece {
  const style = getComputedStyle(element)
  const tilt = (parseFloat(style.rotate) * Math.PI) / 180 || 0
  const tilted = element.getBoundingClientRect()
  // Straight for a moment to measure what is inside. Nothing is drawn in between.
  const { rotate } = element.style
  element.style.rotate = 'none'
  const box = element.getBoundingClientRect()
  const middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
  const words = readWords(element, middle)
  element.style.rotate = rotate
  const svg = element.querySelector('svg')
  return {
    x: tilted.left + tilted.width / 2,
    y: tilted.top + tilted.height / 2,
    width: box.width,
    height: box.height,
    tilt,
    layer: parseInt(style.zIndex) || 0,
    background: style.backgroundColor,
    radius: parseFloat(style.borderTopLeftRadius) || 0,
    hologram: element.classList.contains('holo'),
    drawing: svg ? toImage(svg, box) : undefined,
    words,
  }
}

/** Word by word, so that line breaks come out as on the screen. */
function readWords(element: HTMLElement, middle: { x: number; y: number }): Word[] {
  const words: Word[] = []
  const nodes = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  while (nodes.nextNode()) {
    const node = nodes.currentNode as Text
    const parent = node.parentElement!
    if (parent.closest('.sr-only')) continue
    const style = getComputedStyle(parent)
    for (const { 0: text, index } of node.data.matchAll(/\S+/g)) {
      range.setStart(node, index)
      range.setEnd(node, index + text.length)
      const box = range.getBoundingClientRect()
      words.push({
        // A number that still runs up is drawn as it will end.
        text: parent.dataset.final ?? text,
        x: box.left + box.width / 2 - middle.x,
        y: box.top - middle.y,
        font: `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,
        color: style.color,
        outline: parseFloat(style.webkitTextStrokeWidth) || 0,
      })
    }
  }
  return words
}

function toImage(svg: SVGElement, { width }: DOMRect): HTMLImageElement {
  const copy = svg.cloneNode(true) as SVGElement
  const { width: w, height: h } = (svg as SVGSVGElement).viewBox.baseVal
  // Large enough to stay sharp on the picture.
  copy.setAttribute('width', String(width * 4))
  copy.setAttribute('height', String((width * 4 * h) / w))
  const image = new Image()
  image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`
  return image
}

function paint(draw: CanvasRenderingContext2D, { width, height, background, radius, hologram, drawing, words }: Piece) {
  const plate = (fill: string | CanvasGradient, grow: number) => {
    draw.fillStyle = fill
    draw.beginPath()
    draw.roundRect(-width / 2 - grow, -height / 2 - grow, width + 2 * grow, height + 2 * grow, Math.max(0, radius + grow))
    draw.fill()
  }
  if (hologram) {
    plate(INK, 3)
    plate(CREAM, 0)
    const shine = draw.createLinearGradient(-width / 2, -height / 2, width / 2, height / 2)
    HOLOGRAM.forEach((color, i) => shine.addColorStop(i / (HOLOGRAM.length - 1), color))
    plate(shine, -5)
  } else {
    plate(background, 0)
  }
  if (drawing) draw.drawImage(drawing, -width / 2, -height / 2, width, height)

  draw.textAlign = 'center'
  draw.textBaseline = 'alphabetic'
  draw.lineJoin = 'round'
  for (const { text, x, y, font, color, outline } of words) {
    draw.font = font
    const baseline = y + draw.measureText(text).fontBoundingBoxAscent
    if (outline > 0) {
      draw.lineWidth = outline
      draw.strokeStyle = INK
      draw.strokeText(text, x, baseline)
    }
    draw.fillStyle = color
    draw.fillText(text, x, baseline)
  }
}
