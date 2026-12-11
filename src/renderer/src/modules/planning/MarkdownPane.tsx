import { parseTodo } from '@shared/planning/docs'
import type { TaskStatus } from '@shared/planning/types'
import { Eye, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Tabs } from '../../components/ui'
import { MarkdownView } from './MarkdownView'

export const MARK: Record<TaskStatus, { box: string; label: string; tone: string }> = {
  todo: { box: '[ ]', label: 'Da fare', tone: 'text-slate-400' },
  running: { box: '[~]', label: 'In esecuzione', tone: 'text-amber-300' },
  done: { box: '[X]', label: 'Terminato', tone: 'text-green-300' },
  manual: { box: '[#]', label: 'Richiede azione utente', tone: 'text-sky-300' },
}

/** La checklist di TODO.md come elenco di task con il loro stato. */
export function Checklist({ markdown }: { markdown: string }) {
  return (
    <ol aria-label="Task" className="space-y-2">
      {parseTodo(markdown).map((t) => (
        <li key={t.id} className="flex gap-3 border border-slate-800 p-2 text-sm">
          <span className={`shrink-0 font-mono ${MARK[t.status].tone}`} title={MARK[t.status].label}>
            {MARK[t.status].box}
          </span>
          <span className="min-w-0">
            <span className="block text-slate-100">{t.title}</span>
            {t.note && <span className="block whitespace-pre-wrap text-slate-500 text-xs">{t.note}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** Un documento in revisione: anteprima oppure modifica a mano del testo. */
export function MarkdownPane({
  file,
  value,
  onChange,
}: {
  file: string
  value: string
  onChange: (value: string) => void
}) {
  const [view, setView] = useState<'preview' | 'edit'>('preview')
  return (
    <div className="space-y-3">
      <Tabs
        inline
        label={`Vista di ${file}`}
        tabs={[
          { id: 'preview', icon: Eye, label: 'Anteprima' },
          { id: 'edit', icon: Pencil, label: 'Modifica' },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'edit' ? (
        <textarea
          aria-label={`Contenuto di ${file}`}
          className="h-96 w-full resize-y border border-slate-700 bg-slate-950 p-3 font-mono text-slate-100 text-xs outline-none focus:border-emerald-400"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <div className="max-h-[28rem] overflow-auto border border-slate-800 p-4">
          {file === 'TODO.md' ? <Checklist markdown={value} /> : <MarkdownView text={value} />}
        </div>
      )}
    </div>
  )
}
