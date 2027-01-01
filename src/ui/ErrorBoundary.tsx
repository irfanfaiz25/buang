import { Component, type ReactNode } from 'react'

/** Reports a broken game, for example when 3D graphics are unavailable, instead of leaving an empty page. */
export class ErrorBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onFail()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}
