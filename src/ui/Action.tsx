import type { ReactNode } from 'react'

interface Props {
  icon: ReactNode
  /** One word: three of these share the width of a phone. */
  text: string
  /** When one word says too little. */
  label?: string
  disabled?: boolean
  onClick: () => void
}

/** A smaller choice in the bar under the main button. */
export function Action({ icon, text, label, disabled, onClick }: Props) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick}>
      {icon}
      {text}
    </button>
  )
}
