/** Adds up downloads of known size. */
export class Progress {
  private readonly done = new Map<string, number>()
  private shown = 0
  private readonly total: number

  constructor(private readonly sizes: Record<string, number>) {
    this.total = Object.values(sizes).reduce((sum, size) => sum + size, 0)
  }

  set(name: string, bytes: number) {
    this.done.set(name, Math.min(bytes, this.sizes[name] ?? 0))
  }

  /** Never goes back, also when a file starts again. 100 is for when the game is really there. */
  get percent() {
    const done = [...this.done.values()].reduce((sum, bytes) => sum + bytes, 0)
    this.shown = Math.max(this.shown, Math.min(99, Math.floor((done / this.total) * 100)))
    return this.shown
  }
}
