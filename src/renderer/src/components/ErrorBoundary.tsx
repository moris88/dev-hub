import { Component, type ErrorInfo, type ReactNode } from 'react'

/** Evita lo schermo nero: se la UI va in errore mostra il messaggio e permette di ricaricare. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }

  override render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-slate-950 p-8 text-slate-200">
        <h1 className="font-semibold text-lg">Qualcosa è andato storto</h1>
        <pre className="max-h-64 max-w-3xl overflow-auto whitespace-pre-wrap border border-slate-700 p-3 text-red-300 text-xs">
          {this.state.error.stack ?? this.state.error.message}
        </pre>
        <button
          type="button"
          className="border border-slate-600 px-4 py-2 text-sm hover:bg-slate-800"
          onClick={() => window.location.reload()}
        >
          Ricarica
        </button>
      </div>
    )
  }
}
