import {AlertTriangle, RefreshCw} from 'lucide-react';
import {Component, type ErrorInfo, type ReactNode} from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string | number;
  compact?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({hasError: false, message: ''});
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, info);
  }

  private handleReset = () => {
    this.setState({hasError: false, message: ''});
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let parsedError = this.state.message;
    try {
      const json = JSON.parse(this.state.message) as {
        error?: string;
        operationType?: string;
      };
      if (json?.error) {
        parsedError =
          json.error.includes('Missing or insufficient permissions')
            ? 'Cloud sync permission check paused this action. Sign in with a verified Google account or continue using local storage.'
            : json.error;
      }
    } catch {
      // plain text error
    }

    const containerClass = this.props.compact
      ? 'min-h-[360px] flex items-center justify-center rounded-2xl bg-[var(--gb-canvas-warm)] dark:bg-[var(--gb-canvas-warm-dark)] px-4 py-10'
      : 'min-h-screen flex items-center justify-center bg-[var(--gb-canvas-warm)] dark:bg-[var(--gb-canvas-warm-dark)] px-4 py-10';

    return (
      <div className={containerClass}>
        <div className="w-full max-w-md rounded-2xl bg-[var(--gb-surface)] p-6 shadow-xl text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-[var(--gb-text)]">
              Something went wrong
            </h1>
            <p className="text-xs leading-relaxed text-[var(--gb-text-muted)]">
              {parsedError}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-brand)] px-4 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Try again</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--gb-surface-alt)] px-4 text-xs font-semibold text-[var(--gb-text)] hover:opacity-90"
            >
              Reload app
            </button>
          </div>
        </div>
      </div>
    );
  }
}
