export type ShareResult = 'shared' | 'cancelled' | 'copied' | 'manual'

/**
 * Share sheet on phones, clipboard on computers. Falls back step by step, because both
 * need HTTPS and in-app browsers often block them. 'manual' means the player must copy.
 */
export const shareLink = (text: string, url: string) => share({ text, url }, url)

/** For a text that has its link inside, so that apps keep them together. With a picture where the phone can send one. */
export function shareText(text: string, picture?: File) {
  const files = picture && [picture]
  return share(files && navigator.canShare?.({ files, text }) ? { files, text } : { text }, text)
}

async function share(data: ShareData, toCopy: string): Promise<ShareResult> {
  const isPhone = window.matchMedia('(pointer: coarse)').matches
  if (isPhone && typeof navigator.share === 'function') {
    try {
      await navigator.share(data)
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    }
  }
  return (await copy(toCopy)) ? 'copied' : 'manual'
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return copyOldWay(text)
  }
}

/** Works without HTTPS, for example when testing from a phone over Wi-Fi. */
function copyOldWay(text: string): boolean {
  const field = document.createElement('textarea')
  field.value = text
  field.readOnly = true
  field.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px;user-select:text;-webkit-user-select:text'
  document.body.append(field)
  field.select()
  field.setSelectionRange(0, text.length)
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    field.remove()
  }
}
