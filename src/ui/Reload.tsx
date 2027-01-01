import { strings } from './strings'

/** For a page that is older than the server. */
export const Reload = () => (
  <button className="primary" onClick={() => location.reload()}>
    {strings.reload}
  </button>
)
