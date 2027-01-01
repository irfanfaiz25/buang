const TRIES = 4
/** A connection that sends nothing for this long is given up. */
const SILENCE_MS = 20_000
const PAUSE_MS = 1000

/** Downloads one file and reports how much has arrived. Tries again when the connection drops. */
export async function download(url: string, onBytes: (bytes: number) => void): Promise<ArrayBuffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await downloadOnce(url, onBytes)
    } catch (error) {
      if (attempt === TRIES) throw error
      onBytes(0)
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS * attempt))
    }
  }
}

async function downloadOnce(url: string, onBytes: (bytes: number) => void) {
  const stop = new AbortController()
  let timer = setTimeout(() => stop.abort(), SILENCE_MS)
  try {
    const response = await fetch(url, { signal: stop.signal })
    if (!response.ok || !response.body) throw new Error(`Download failed (${response.status}): ${url}`)
    const reader = response.body.getReader()
    const parts: Uint8Array[] = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      clearTimeout(timer)
      timer = setTimeout(() => stop.abort(), SILENCE_MS)
      parts.push(value)
      size += value.length
      onBytes(size)
    }
    const file = new Uint8Array(size)
    let at = 0
    for (const part of parts) {
      file.set(part, at)
      at += part.length
    }
    return file.buffer
  } finally {
    clearTimeout(timer)
  }
}
