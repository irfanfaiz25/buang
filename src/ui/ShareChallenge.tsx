import { useState, type FormEvent } from 'react'
import { count } from '../boot/stats'
import { MAX_NAME, type Challenge } from '../game/challenge'
import { challengeUrl } from '../game/challenge-link'
import { loadName, saveName } from '../game/storage'
import { shareLink, type ShareResult } from './share'
import { strings } from './strings'

interface Props {
  label: string
  message: string
  primary: boolean
  createChallenge: (name: string) => Challenge | null
}

export function ShareChallenge({ label, message, primary, createChallenge }: Props) {
  const [name, setName] = useState(loadName)
  const [sent, setSent] = useState<{ result: ShareResult; url: string } | null>(null)

  const share = async (e: FormEvent) => {
    e.preventDefault()
    const challenge = createChallenge(name)
    if (!challenge) return
    saveName(name)
    const url = challengeUrl(challenge, location)
    // Some in-app browsers never answer, so the button stays usable: a second tap copies instead.
    const result = await shareLink(message, url)
    if (result === 'shared' || result === 'copied') count('shares')
    setSent({ result, url })
  }

  return (
    <form className="share" onSubmit={share}>
      <div className="share-row">
        <input
          aria-label={strings.nameLabel}
          placeholder={strings.namePlaceholder}
          value={name}
          maxLength={MAX_NAME}
          autoComplete="nickname"
          enterKeyHint="send"
          onChange={(e) => setName(e.target.value)}
        />
        <button className={primary ? 'primary' : ''}>{label}</button>
      </div>
      <div role="status">
        {sent?.result === 'copied' && <p>{strings.copied}</p>}
        {sent?.result === 'manual' && (
          <>
            <p>{strings.copyManually}</p>
            <input aria-label={strings.copyManually} readOnly value={sent.url} onFocus={(e) => e.target.select()} />
          </>
        )}
      </div>
    </form>
  )
}
