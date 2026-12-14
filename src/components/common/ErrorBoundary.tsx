import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ErrorState } from './States'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  errorMessage: string
}

/** Catches unexpected runtime rendering errors so the POS shell remains recoverable. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected UI error occurred.',
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SmartMart ErrorBoundary caught:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6">
          <ErrorState
            title="Unable to render this view"
            message={this.state.errorMessage}
            onRetry={() => this.setState({ hasError: false, errorMessage: '' })}
          />
        </div>
      )
    }
    return this.props.children
  }
}
