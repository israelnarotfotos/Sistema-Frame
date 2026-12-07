import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let display = error.message || 'Ocorreu um erro inesperado na interface.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed.error) {
        display = parsed.path
          ? `Permissão ou consulta recusada em "${parsed.path}": ${parsed.error}`
          : parsed.error;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: display };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F5F0] text-[#111111] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#111111]/12 p-8 space-y-5">
            <div className="flex items-center gap-3 text-[#111111]">
              <AlertTriangle className="w-5 h-5 text-[#B99A65] shrink-0" />
              <h1 className="font-editorial text-2xl font-medium tracking-tight">
                Algo interrompeu a visualização
              </h1>
            </div>
            <p className="text-sm text-[#8C8C8C] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#111111] text-white text-sm font-medium hover:bg-[#202020] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              Recarregar aplicação
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
