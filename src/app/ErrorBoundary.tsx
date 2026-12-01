import { Component, type ErrorInfo, type ReactNode } from 'react'
import { UnexpectedErrorScreen } from './ErrorScreens'

interface Props {
  children: ReactNode
}
interface State {
  code: string | null
}

export function makeReferenceCode(): string {
  const hex = () =>
    Math.floor(Math.random() * 0xffff)
      .toString(16)
      .toUpperCase()
      .padStart(4, '0')
  return `${hex()}-${hex()}`
}

/** Last line of defense: never shows a blank screen or technical details. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { code: null }

  static getDerivedStateFromError(): State {
    return { code: makeReferenceCode() }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Only the reference code and error name are logged: no user data.
    console.error('Unexpected error', this.state.code, error.name, info.componentStack?.length)
  }

  render() {
    if (this.state.code) {
      return (
        <UnexpectedErrorScreen
          code={this.state.code}
          onRetry={() => this.setState({ code: null })}
        />
      )
    }
    return this.props.children
  }
}
