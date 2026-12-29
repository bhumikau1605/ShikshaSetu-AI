import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('UI ErrorBoundary caught:', error, errorInfo);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center bg-paper p-6 text-center text-ink">
          <h2 className="text-base font-semibold text-red-600">Something went wrong</h2>
          <p className="mt-1 max-w-md text-xs text-slate-500">{this.state.message}</p>
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-4 rounded-md bg-cobalt px-3.5 py-1.5 text-xs font-medium text-white hover:bg-cobalt/90"
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
