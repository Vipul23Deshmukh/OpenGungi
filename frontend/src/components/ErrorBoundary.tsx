import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Gungi 3D scene error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#090706] p-8 text-center text-[#e9d8b4]">
          <h1 className="font-display text-3xl tracking-[0.2em]">GUNGI</h1>
          <p className="mt-3 max-w-md text-sm text-[#b9aa93]">
            The 3D tabletop renderer encountered an error: {this.state.message}
          </p>
        </div>
      )
    }

    return this.props.children
  }
}
