import type { PlanningExecutor, PlanningSession } from '@shared/planning/types'
import { useEffect, useState } from 'react'
import { chip, useToast } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'

interface Props {
  folder: string
  session: PlanningSession
  keep: (session: PlanningSession) => void
  locked: boolean
}

const LABELS: Record<PlanningExecutor, string> = {
  api: 'API',
  'claude-code': 'Claude Code',
}

/** Chi scrive il codice dei task: l'API (con anteprima) o Claude Code in background. */
export function ExecutorChoice({ folder, session, keep, locked }: Props) {
  const toast = useToast()
  const [claude, setClaude] = useState<{
    installed: boolean
    version: string
  } | null>(null)
  const current = session.settings.executor

  useEffect(() => {
    let alive = true
    window.desktop.planning.execution.info(folder, session.id).then(
      (info) => alive && setClaude(info.claude),
      () => alive && setClaude({ installed: false, version: '' }),
    )
    return () => {
      alive = false
    }
  }, [folder, session.id])

  const choose = (value: PlanningExecutor) =>
    void window.desktop.planning.execution
      .setExecutor(folder, session.id, value)
      .then(keep, (e) => toast('error', cleanError(e)))

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2 text-slate-300 text-sm">
        <span>Esecutore dei task:</span>
        {(['api', 'claude-code'] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={chip(current === value, true)}
            aria-pressed={current === value}
            disabled={locked || (value === 'claude-code' && !claude?.installed && current !== value)}
            onClick={() => value !== current && choose(value)}
          >
            {LABELS[value]}
          </button>
        ))}
      </div>
      {current === 'claude-code' ? (
        <p className="text-slate-500 text-xs">
          Claude Code {claude?.version} lavora in background con i soli strumenti sui file (niente comandi).
          Le modifiche si vedono dopo il task, con il diff e l’annullamento; se tocca file vietati vengono
          ripristinate.
        </p>
      ) : (
        claude &&
        !claude.installed && (
          <p className="text-slate-500 text-xs">
            Per usare Claude Code serve l’eseguibile nativo «claude» installato e una cartella con git.
          </p>
        )
      )}
    </div>
  )
}
