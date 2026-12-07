import { requestTitle } from '@shared/api'
import { docTitle } from '@shared/documents'
import { emailTitle } from '@shared/email/titles'
import { messageSubject } from '@shared/mail'
import { promptTitle } from '@shared/prompts'
import { snippetTitle } from '@shared/snippets'
import { useAtomValue, useSetAtom } from 'jotai'
import { RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Badge, btnDanger, btnSecondary, Confirm, Empty, iconBtn, PageHeader } from '../../components/ui'
import { mailMessagesAtom } from '../../store/atoms'
import { usePrompts, useRequests, useSnippets } from '../../store/codeApi'
import { diagramsAtom, purgeDiagram, setDiagramTrashed } from '../../store/diagrams'
import { useDocs } from '../../store/documents'
import { useEmails } from '../../store/emails'
import { displayTitle, useNotes } from '../../store/notes'
import { useWork } from '../../store/work'

/** Quante voci ci sono nel cestino (per il numero accanto alla voce del menu). */
export function useTrashCount(): number {
  const work = useWork()
  const { trashed } = useNotes()
  const { trashed: trashedDocs } = useDocs()
  const { trashed: trashedEmails } = useEmails()
  const { trashed: trashedSnippets } = useSnippets()
  const { trashed: trashedPrompts } = usePrompts()
  const { trashed: trashedRequests } = useRequests()
  const mailTrashed = useAtomValue(mailMessagesAtom).filter((m) => m.deletedAt)
  const diagramsCount = useAtomValue(diagramsAtom)?.filter((d) => d.deletedAt).length
  return (
    work.tasks.filter((t) => t.deletedAt).length +
    work.projects.filter((p) => p.deletedAt).length +
    work.sprints.filter((s) => s.deletedAt).length +
    work.estimates.filter((e) => e.deletedAt).length +
    trashed.length +
    trashedDocs.length +
    trashedEmails.length +
    trashedSnippets.length +
    trashedPrompts.length +
    trashedRequests.length +
    mailTrashed.length +
    (diagramsCount ?? 0)
  )
}

export function TrashView() {
  const work = useWork()
  const notes = useNotes()
  const docs = useDocs()
  const emails = useEmails()
  const snippets = useSnippets()
  const prompts = usePrompts()
  const requests = useRequests()
  const mailTrashed = useAtomValue(mailMessagesAtom).filter((m) => m.deletedAt)
  const diagrams = useAtomValue(diagramsAtom) ?? []
  const setDiagrams = useSetAtom(diagramsAtom)
  const [purge, setPurge] = useState<{ label: string; run: () => void } | null>(null)
  const items = [
    ...work.projects
      .filter((p) => p.deletedAt)
      .map((p) => ({
        key: `p${p.id}`,
        kind: 'Progetto',
        name: p.name,
        at: p.deletedAt ?? '',
        restore: () => work.restoreProject(p.id),
        purge: () => work.purgeProject(p.id),
      })),
    ...work.sprints
      .filter((s) => s.deletedAt)
      .map((s) => ({
        key: `s${s.id}`,
        kind: 'Sprint',
        name: s.name,
        at: s.deletedAt ?? '',
        restore: () => work.restoreSprint(s.id),
        purge: () => work.purgeSprint(s.id),
      })),
    ...work.tasks
      .filter((t) => t.deletedAt)
      .map((t) => ({
        key: `t${t.id}`,
        kind: 'Task',
        name: t.title,
        at: t.deletedAt ?? '',
        restore: () => work.restoreTask(t.id),
        purge: () => work.purgeTask(t.id),
      })),
    ...work.estimates
      .filter((e) => e.deletedAt)
      .map((e) => ({
        key: `e${e.id}`,
        kind: 'Stima',
        name: e.name,
        at: e.deletedAt ?? '',
        restore: () => work.restoreEstimate(e.id),
        purge: () => work.purgeEstimate(e.id),
      })),
    ...notes.trashed.map((n) => ({
      key: `n${n.id}`,
      kind: 'Nota',
      name: displayTitle(n),
      at: n.deletedAt ?? '',
      restore: () => void notes.restore(n),
      purge: () => void notes.remove(n.id),
    })),
    ...docs.trashed.map((d) => ({
      key: `d${d.id}`,
      kind: 'Documento',
      name: docTitle(d),
      at: d.deletedAt ?? '',
      restore: () => void docs.restore(d),
      purge: () => void docs.remove(d.id),
    })),
    ...mailTrashed.map((m) => ({
      key: `posta${m.id}`,
      kind: 'Posta',
      name: messageSubject(m),
      at: m.deletedAt ?? '',
      restore: () => void window.desktop.mail.trash(m.id, false),
      purge: () => void window.desktop.mail.purge(m.id),
    })),
    ...emails.trashed.map((m) => ({
      key: `m${m.id}`,
      kind: 'Email',
      name: emailTitle(m),
      at: m.deletedAt ?? '',
      restore: () => void emails.restore(m),
      purge: () => void emails.remove(m.id),
    })),
    ...prompts.trashed.map((p) => ({
      key: `p${p.id}`,
      kind: 'Prompt',
      name: promptTitle(p),
      at: p.deletedAt ?? '',
      restore: () => void prompts.restore(p),
      purge: () => void prompts.remove(p.id),
    })),
    ...snippets.trashed.map((s) => ({
      key: `c${s.id}`,
      kind: 'Snippet',
      name: snippetTitle(s),
      at: s.deletedAt ?? '',
      restore: () => void snippets.restore(s),
      purge: () => void snippets.remove(s.id),
    })),
    ...diagrams
      .filter((d) => d.deletedAt)
      .map((d) => ({
        key: `g${d.id}`,
        kind: 'Diagramma',
        name: d.title,
        at: d.deletedAt ?? '',
        restore: () => void setDiagramTrashed(d, false, setDiagrams),
        purge: () => void purgeDiagram(d.id, setDiagrams),
      })),
    ...requests.trashed.map((r) => ({
      key: `r${r.id}`,
      kind: 'Richiesta',
      name: requestTitle(r),
      at: r.deletedAt ?? '',
      restore: () => void requests.restore(r),
      purge: () => void requests.remove(r.id),
    })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <div className="h-full space-y-4 overflow-y-auto px-6 py-5">
      <PageHeader
        title="Cestino"
        text="Task, progetti, sprint, stime AI, note, documenti, email, snippet, richieste API e diagrammi eliminati restano qui: puoi ripristinarli o eliminarli definitivamente."
      >
        {items.length > 0 && (
          <button
            type="button"
            className={btnDanger}
            onClick={() =>
              setPurge({
                label: `tutti i ${items.length} elementi del cestino`,
                run: () => {
                  for (const i of items) i.purge()
                },
              })
            }
          >
            <Trash2 size={15} /> Svuota tutto
          </button>
        )}
      </PageHeader>
      {items.length === 0 ? (
        <Empty>Il cestino è vuoto.</Empty>
      ) : (
        <ul className="divide-y divide-slate-800 border border-slate-800">
          {items.map((i) => (
            <li key={i.key} className="flex items-center gap-3 px-3 py-2.5">
              <Badge>{i.kind}</Badge>
              <span className="min-w-0 flex-1 truncate text-sm">{i.name}</span>
              <span className="text-slate-500 text-xs">{new Date(i.at).toLocaleDateString('it-IT')}</span>
              <button type="button" className={btnSecondary} onClick={i.restore}>
                <RotateCcw size={14} /> Ripristina
              </button>
              <button
                type="button"
                className={iconBtn}
                aria-label={`Elimina definitivamente ${i.name}`}
                onClick={() => setPurge({ label: `«${i.name}»`, run: i.purge })}
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {purge && (
        <Confirm
          danger
          title="Elimina definitivamente"
          confirmLabel="Elimina"
          text={`Eliminare definitivamente ${purge.label}? L'operazione non si può annullare.`}
          onConfirm={purge.run}
          onClose={() => setPurge(null)}
        />
      )}
    </div>
  )
}
