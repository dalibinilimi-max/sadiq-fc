import React from 'react';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Application error caught by ErrorBoundary:', error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F3F6FA] p-6">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E1E8F0] p-6 text-center">
            <h1 className="text-xl font-bold text-[#0F172A]">Something went wrong</h1>
            <p className="mt-2 text-sm text-[#475569]">
              Reload the page to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-[#0A1E3D] text-white text-sm font-semibold hover:bg-[#12305E] transition-colors cursor-pointer"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
