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
      ? 'min-h-[360px] flex items-center justify-center rounded-2xl bg-[#FAFAF8] dark:bg-[#121016] px-4 py-10'
      : 'min-h-screen flex items-center justify-center bg-[#FAFAF8] dark:bg-[#121016] px-4 py-10';

    return (
      <div className={containerClass}>
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 p-6 shadow-xl text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Something went wrong
            </h1>
            <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              {parsedError}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-orange-700 px-4 text-xs font-semibold text-white hover:bg-orange-800"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Try again</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[42px] items-center rounded-xl bg-zinc-100 dark:bg-zinc-800 px-4 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700"
            >
              Reload app
            </button>
          </div>
        </div>
      </div>
    );
  }
}
