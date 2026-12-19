import type { BarTerminal } from '@shared/bar-terminals'
import { useEffect } from 'react'
import { useRunningTerminals } from './terminal-session'

/** Pubblica alla barra i terminali aperti: il menu del robottino e la sua icona beige li usano. */
export function useTerminalsPublish(): void {
  const running = useRunningTerminals()
  useEffect(() => {
    const list: BarTerminal[] = running.map((t) => ({
      key: t.key,
      title: t.title,
      detail: t.detail,
      view: t.place.view,
      tool: t.place.view === 'tools' ? (t.place.tool ?? null) : null,
      repoId: t.place.view === 'git' ? t.place.repoId : null,
    }))
    void window.desktop.barEvents.publishTerminals(list).catch(() => undefined)
  }, [running])
}
