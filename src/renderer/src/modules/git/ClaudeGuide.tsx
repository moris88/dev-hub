import { CLAUDE_GUIDE } from '@shared/claude-guide'
import type { ClaudeKind, ClaudeLayout } from '@shared/git-claude'
import { BookOpen } from 'lucide-react'

/** Riquadro richiudibile: cos'è il file, quando si carica, come scriverlo, un esempio e consigli. */
export function ClaudeGuide({ kind, layout }: { kind: ClaudeKind; layout: ClaudeLayout }) {
  const g = CLAUDE_GUIDE[kind]
  if (!g) return null
  return (
    <details className="mt-2 border border-slate-800 p-3 text-sm">
      <summary className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-200">
        <BookOpen size={14} /> Guida: come funziona e come scriverlo
      </summary>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <p>
            <span className="font-medium">Cos’è.</span> <span className="text-slate-300">{g.what}</span>
          </p>
          <p>
            <span className="font-medium">Quando si usa.</span>{' '}
            <span className="text-slate-300">{g.when}</span>
            {layout === 'user' && (
              <span className="text-slate-400">
                {' '}
                Qui sei nella configurazione generale: vale per tutte le repo.
              </span>
            )}
          </p>
          <div>
            <p className="font-medium">Come scriverlo</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-slate-300">
              {g.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
          <div>
            <p className="font-medium">Consigli</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-400 text-xs">
              {g.tips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        </div>
        <div>
          <p className="mb-1 font-medium">Esempio</p>
          <pre className="overflow-x-auto bg-slate-950 p-2 font-mono text-slate-300 text-xs">{g.example}</pre>
        </div>
      </div>
    </details>
  )
}
