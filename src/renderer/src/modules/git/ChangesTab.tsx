import type { FileChange, FileState, GitStatus } from '@shared/git'
import { Empty } from '../../components/ui'

const LETTER: Record<FileState, string> = {
  modified: 'M',
  added: 'A',
  deleted: 'D',
  renamed: 'R',
  copied: 'C',
  typechange: 'T',
  untracked: 'U',
}
const LABEL: Record<FileState, string> = {
  modified: 'Modificato',
  added: 'Aggiunto',
  deleted: 'Eliminato',
  renamed: 'Rinominato',
  copied: 'Copiato',
  typechange: 'Tipo cambiato',
  untracked: 'Non tracciato',
}
const TONE: Record<FileState, string> = {
  modified: 'text-amber-300',
  added: 'text-emerald-300',
  deleted: 'text-red-300',
  renamed: 'text-sky-300',
  copied: 'text-sky-300',
  typechange: 'text-amber-300',
  untracked: 'text-slate-400',
}

export const OPERATION_LABEL = {
  merge: 'merge',
  rebase: 'rebase',
  'cherry-pick': 'cherry-pick',
  revert: 'revert',
} as const

function Row({ file, state }: { file: FileChange; state: FileState | null }) {
  return (
    <li className="flex items-center gap-3 px-3 py-1.5 text-sm">
      {state ? (
        <span
          role="img"
          aria-label={LABEL[state]}
          title={LABEL[state]}
          className={`w-4 shrink-0 text-center font-bold font-mono ${TONE[state]}`}
        >
          {LETTER[state]}
        </span>
      ) : (
        <span aria-hidden="true" className="w-4 shrink-0 text-center font-bold font-mono text-red-400">
          !
        </span>
      )}
      <span className="min-w-0 truncate font-mono" title={file.path}>
        {file.origPath && <span className="text-slate-500">{file.origPath} → </span>}
        {file.path}
      </span>
    </li>
  )
}

function Group({
  title,
  files,
  pick,
}: {
  title: string
  files: FileChange[]
  pick: (f: FileChange) => FileState | null
}) {
  if (!files.length) return null
  return (
    <section aria-label={title} className="border border-slate-800">
      <h3 className="border-slate-800 border-b bg-slate-900 px-3 py-2 font-semibold text-slate-300 text-xs uppercase">
        {title} <span className="font-normal text-slate-500">({files.length})</span>
      </h3>
      <ul className="divide-y divide-slate-800/60">
        {files.map((f) => (
          <Row key={`${title}:${f.path}`} file={f} state={pick(f)} />
        ))}
      </ul>
    </section>
  )
}

/** Stato della repo in sola lettura (stage, diff e commit arrivano con la fase successiva). */
export function ChangesTab({ status }: { status: GitStatus }) {
  const conflicts = status.files.filter((f) => f.conflict)
  const staged = status.files.filter((f) => !f.conflict && f.index)
  const unstaged = status.files.filter((f) => !f.conflict && f.worktree && f.worktree !== 'untracked')
  const untracked = status.files.filter((f) => f.worktree === 'untracked')
  return (
    <div className="space-y-4">
      {status.operation && (
        <p
          role="status"
          className="border-amber-400 border-l-2 bg-amber-950/30 px-4 py-3 text-amber-100 text-sm"
        >
          C’è un <b>{OPERATION_LABEL[status.operation]}</b> in corso: portalo a termine (o annullalo) dal
          terminale.
        </p>
      )}
      {status.files.length === 0 ? (
        <Empty>Nessuna modifica: l’albero di lavoro è pulito.</Empty>
      ) : (
        <>
          <Group title="Conflitti" files={conflicts} pick={() => null} />
          <Group title="In stage" files={staged} pick={(f) => f.index} />
          <Group title="Modificati" files={unstaged} pick={(f) => f.worktree} />
          <Group title="Non tracciati" files={untracked} pick={(f) => f.worktree} />
        </>
      )}
      {status.truncated && (
        <p className="text-slate-500 text-xs">Elenco tagliato: ci sono più di 5000 file modificati.</p>
      )}
    </div>
  )
}
