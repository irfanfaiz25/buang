import { CREAM, INK } from './colors'

/** Shown on everything that is shared as a picture. */
export const ADDRESS = 'buang.my.id'

const LOGO = { width: 704, height: 268 }

/** The logo and the font for it, ready to draw. Drawing a vector picture again for every frame is slow on phones. */
export async function loadLogo(): Promise<HTMLCanvasElement> {
  const image = new Image()
  image.src = '/logo.svg'
  await Promise.all([image.decode(), document.fonts.load('40px Display')])
  const logo = Object.assign(document.createElement('canvas'), LOGO)
  logo.getContext('2d')!.drawImage(image, 0, 0, LOGO.width, LOGO.height)
  return logo
}

/** Large outlined letters, chips and the logo, centred on a canvas. */
export class Lettering {
  constructor(
    private readonly draw: CanvasRenderingContext2D,
    private readonly logo: CanvasImageSource,
  ) {
    draw.textAlign = 'center'
    draw.textBaseline = 'middle'
    draw.lineJoin = 'round'
  }

  /** The logo, by its middle and width. */
  sign(y: number, width: number) {
    const height = (width * LOGO.height) / LOGO.width
    this.draw.drawImage(this.logo, (this.draw.canvas.width - width) / 2, y - height / 2, width, height)
  }

  text(text: string, y: number, size: number, color: string, scale = 1, tilt = 0) {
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

  chip(text: string, y: number, size: number, color: string, scale = 1) {
    this.around(y, scale, 0, () => {
      const { draw } = this
      this.fit(text, size)
      const [w, h] = [draw.measureText(text).width + size * 1.1, size * 1.5]
      draw.fillStyle = color
      draw.beginPath()
      draw.roundRect(-w / 2, -h / 2, w, h, size * 0.45)
      draw.fill()
      draw.fillStyle = CREAM
      draw.fillText(text, 0, size * 0.04)
    })
  }

  /** Sets the font, smaller when the text would not fit. */
  private fit(text: string, size: number) {
    const font = (px: number) => (this.draw.font = `${px}px Display, system-ui, sans-serif`)
    font(size)
    const room = this.draw.canvas.width - 90 - size / 5
    const { width } = this.draw.measureText(text)
    if (width > room) font((size * room) / width)
  }

  private around(y: number, scale: number, tilt: number, paint: () => void) {
    if (scale <= 0) return
    const { draw } = this
    draw.save()
    draw.translate(draw.canvas.width / 2, y)
    draw.rotate(tilt)
    draw.scale(scale, scale)
    paint()
    draw.restore()
  }
}

/** The room over the whole canvas, cut off where the shapes differ. */
export function coverWith(draw: CanvasRenderingContext2D, room: HTMLCanvasElement) {
  const { width, height } = draw.canvas
  const scale = Math.max(width / room.width, height / room.height)
  const [w, h] = [room.width * scale, room.height * scale]
  draw.drawImage(room, (width - w) / 2, (height - h) / 2, w, h)
}
