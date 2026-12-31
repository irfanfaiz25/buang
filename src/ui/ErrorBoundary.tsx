import { Component, type ReactNode } from 'react'
import { strings } from './strings'

/** Shows a message instead of an empty page, for example when 3D graphics are unavailable. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <p className="hint">{strings.failed}</p> : this.props.children
  }
}
