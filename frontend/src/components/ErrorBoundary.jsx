import { Component } from 'react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' };
  }

  componentDidCatch(error, info) {
    console.error('UI ErrorBoundary caught:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center bg-slate-950 p-6 text-center text-slate-200">
          <h2 className="text-base font-semibold text-rose-300">Something went wrong</h2>
          <p className="mt-1 max-w-md text-xs text-slate-400">{this.state.message}</p>
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-4 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
