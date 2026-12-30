import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface PanelErrorBoundaryProps {
  panelName: string;
  children: ReactNode;
  fallback?: ReactNode;
  compact?: boolean;
}

interface PanelErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Isolates rendering crashes (such as WebGL context failures or tab-level runtime bugs)
 * so the rest of VSmart AI stays responsive and usable.
 */
export class PanelErrorBoundary extends Component<PanelErrorBoundaryProps, PanelErrorBoundaryState> {
  state: PanelErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): PanelErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error in this panel.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[PanelErrorBoundary:${this.props.panelName}]`, error, info);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }
    if (this.props.fallback) {
      return this.props.fallback;
    }

    if (this.props.compact) {
      return (
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-amber-500/35 bg-[#0A132C]/90 p-4 text-center text-slate-200"
        >
          <AlertTriangle className="h-5 w-5 text-amber-400" aria-hidden="true" />
          <p className="text-xs font-semibold text-amber-200">{this.props.panelName} unavailable</p>
          <p className="max-w-xs text-[11px] text-slate-400 break-words">{this.state.message}</p>
          <button
            type="button"
            onClick={this.handleRetry}
            aria-label={`Retry ${this.props.panelName}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/20 px-3 py-1.5 text-[11px] font-medium text-cyan-200 ring-1 ring-cyan-400/35 hover:bg-cyan-500/30 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      );
    }

    return (
      <div
        role="alert"
        className="flex flex-1 items-center justify-center p-6"
      >
        <div className="w-full max-w-md space-y-3 rounded-2xl border border-amber-500/35 bg-[#0A132C] p-6 text-center shadow-xl">
          <AlertTriangle className="mx-auto h-7 w-7 text-amber-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-amber-200">
            {this.props.panelName} encountered an error
          </h2>
          <p className="text-xs leading-relaxed text-slate-300 break-words">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={this.handleRetry}
            aria-label={`Reload ${this.props.panelName}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reload Panel
          </button>
        </div>
      </div>
    );
  }
}
