/** Reports the time between frames in milliseconds, until the returned function is called. */
export function onEachFrame(report: (ms: number) => void): () => void {
  let last = 0
  let id = requestAnimationFrame(function frame(now) {
    id = requestAnimationFrame(frame)
    if (last) report(now - last)
    last = now
  })
  return () => cancelAnimationFrame(id)
}
