import type { PlanningTask, TaskDiff } from '@shared/planning/types'
import { Check, FileDiff, Play, RotateCcw, SkipForward, Wrench } from 'lucide-react'
import { useState } from 'react'
import { btnSecondary, useToast } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'
import { PatchView } from '../git/PatchView'
import { CheckList } from './CommandPanels'
import { MARK } from './MarkdownPane'

const ACTION: Record<TaskDiff['action'], string> = {
  created: 'nuovo',
  modified: 'modificato',
  deleted: 'cancellato',
}

export interface TaskControls {
  /** Durante l'esecuzione non si decide niente a mano. */
  locked: boolean
  /** Il task rimasto a metà (l'esecuzione si è interrotta mentre scriveva). */
  interrupted: boolean
  canRevert: boolean
  canSkip: boolean
  loadDiff: () => Promise<TaskDiff[]>
  mark: (action: 'done' | 'skip') => void
  /** Presenti solo sull'ultimo task, se ci sono script approvati. */
  check?: () => void
  fix?: () => void
  revert: () => void
}

export function TaskRow({ task, ...c }: { task: PlanningTask } & TaskControls) {
  const toast = useToast()
  const [diff, setDiff] = useState<TaskDiff[] | null>(null)
  const mark = MARK[task.status]
  const toggle = async () => {
    if (diff) return setDiff(null)
    try {
      setDiff(await c.loadDiff())
    } catch (e) {
      toast('error', cleanError(e))
    }
  }
  return (
    <li className="space-y-2 border border-slate-800 p-3 text-sm">
      <div className="flex gap-3">
        <span className={`shrink-0 font-mono ${mark.tone}`} role="img" aria-label={mark.label}>
          {mark.box}
        </span>
        <div className="min-w-0 space-y-1">
          <p className="text-slate-100">{task.title}</p>
          {task.note && <p className="whitespace-pre-wrap text-slate-500 text-xs">{task.note}</p>}
          {task.result && <p className="whitespace-pre-wrap text-slate-300 text-xs">{task.result}</p>}
          {task.files.length > 0 && (
            <p className="break-all font-mono text-slate-500 text-xs">{task.files.join(' · ')}</p>
          )}
        </div>
      </div>
      {task.checks.length > 0 && <CheckList checks={task.checks} />}
      {c.interrupted && (
        <p role="alert" className="text-amber-300 text-xs">
          Interrotto a metà: controlla le modifiche, poi tienile oppure annullale e riprova.
        </p>
      )}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {(task.files.length > 0 || c.interrupted) && (
          <button type="button" className={btnSecondary} onClick={() => void toggle()}>
            <FileDiff size={13} /> {diff ? 'Nascondi modifiche' : 'Vedi modifiche'}
          </button>
        )}
        {(task.status === 'manual' || c.interrupted) && (
          <button type="button" className={btnSecondary} disabled={c.locked} onClick={() => c.mark('done')}>
            <Check size={13} /> {c.interrupted ? 'Tieni le modifiche e segna fatto' : 'Segna come fatto'}
          </button>
        )}
        {c.check && (
          <button type="button" className={btnSecondary} disabled={c.locked} onClick={c.check}>
            <Play size={13} /> Esegui i controlli
          </button>
        )}
        {c.fix && (
          <button type="button" className={btnSecondary} disabled={c.locked} onClick={c.fix}>
            <Wrench size={13} /> Fai correggere all’AI
          </button>
        )}
        {c.canRevert && (
          <button type="button" className={btnSecondary} disabled={c.locked} onClick={c.revert}>
            <RotateCcw size={13} /> {c.interrupted ? 'Annulla le modifiche e riprova' : 'Annulla questo task'}
          </button>
        )}
        {c.canSkip && (
          <button type="button" className={btnSecondary} disabled={c.locked} onClick={() => c.mark('skip')}>
            <SkipForward size={13} /> Salta, lo faccio io
          </button>
        )}
      </div>
      {diff && (
        <div className="space-y-2">
          {diff.length === 0 && <p className="text-slate-500 text-xs">Nessun file modificato.</p>}
          {diff.map((d) => (
            <div key={d.path} className="space-y-1">
              <p className="font-mono text-slate-300 text-xs">
                {d.path} · {ACTION[d.action]}
              </p>
              <PatchView patch={d.patch || '(nessuna differenza nel testo)'} />
            </div>
          ))}
        </div>
      )}
    </li>
  )
}
