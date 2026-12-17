import type { CommitAiPreview, CommitSplit, CommitSuggestion } from '@shared/git-commit-prompt'
import { Sparkles, X } from 'lucide-react'
import { btnPrimary, btnSecondary, iconBtn, Modal } from '../../components/ui'
import { SecretFindings } from './SecretFindings'

/** Riepilogo di ciò che sta per andare all'AI: si mostra la prima volta per repo e ogni volta che ci sono segreti. */
export function AiSendDialog({
  repoId,
  preview,
  onRecheck,
  onCancel,
  onConfirm,
}: {
  repoId: string
  preview: CommitAiPreview
  /** Rifà il riepilogo dopo un falso positivo. */
  onRecheck: () => Promise<void>
  onCancel: () => void
  onConfirm: () => void
}) {
  const secretFiles = [...new Set(preview.secrets.map((s) => s.path))]
  return (
    <Modal
      title="Cosa viene inviato all’AI"
      wide
      onClose={onCancel}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onCancel}>
            Annulla
          </button>
          <button type="button" className={btnPrimary} onClick={onConfirm}>
            {secretFiles.length > 0 ? 'Escludi questi file e invia' : 'Invia e suggerisci'}
          </button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <p className="text-slate-300">
          Solo le righe modificate dei file JavaScript e TypeScript (js, jsx, ts, tsx) in stage (circa{' '}
          <b>{preview.tokens.toLocaleString('it-IT')}</b> token), più gli ultimi messaggi della repo per
          copiarne lo stile. Nessun altro file viene letto.
        </p>
        {secretFiles.length > 0 && (
          <div
            role="alert"
            className="space-y-1 border border-amber-400/50 bg-amber-950/30 p-3 text-amber-100"
          >
            <p className="font-medium">Possibili segreti: questi file non verranno inviati.</p>
            <SecretFindings repoId={repoId} secrets={preview.secrets} onAllowed={onRecheck} />
          </div>
        )}
        <section aria-label="File inviati">
          <h3 className="mb-1 font-semibold text-slate-300 text-xs uppercase">
            Inviati ({preview.included.length})
          </h3>
          <ul className="max-h-40 overflow-auto border border-slate-800 font-mono text-xs">
            {preview.included
              .filter((f) => !secretFiles.includes(f.path))
              .map((f) => (
                <li key={f.path} className="flex justify-between gap-3 px-3 py-1">
                  <span className="truncate">{f.path}</span>
                  <span className="shrink-0 text-slate-500">
                    +{f.additions} −{f.deletions}
                    {f.truncated ? ' · parziale' : ''}
                  </span>
                </li>
              ))}
          </ul>
        </section>
        {preview.excluded.length > 0 && (
          <section aria-label="File esclusi">
            <h3 className="mb-1 font-semibold text-slate-300 text-xs uppercase">
              Non inviati ({preview.excluded.length})
            </h3>
            <ul className="max-h-32 overflow-auto border border-slate-800 font-mono text-xs">
              {preview.excluded.map((f) => (
                <li key={f.path} className="flex justify-between gap-3 px-3 py-1">
                  <span className="truncate">{f.path}</span>
                  <span className="shrink-0 text-slate-500">{f.reason}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {preview.rulesFrom.length > 0 && (
          <p className="text-slate-500 text-xs">
            Regole sui commit lette da: {preview.rulesFrom.join(', ')}.
          </p>
        )}
      </div>
    </Modal>
  )
}

/** Note, avvisi e proposta di divisione in commit atomici dopo un suggerimento. */
export function AiSuggestionInfo({
  suggestion,
  busy,
  onUseGroup,
  onCommitAll,
  onDismiss,
}: {
  suggestion: CommitSuggestion
  busy: boolean
  onUseGroup: (group: CommitSplit) => void
  onCommitAll: (groups: CommitSplit[]) => void
  /** Toglie la proposta: il messaggio e i gruppi restano solo in ciò che hai già committato o scritto. */
  onDismiss: () => void
}) {
  const { notes, warnings, split, sent } = suggestion
  return (
    <section
      className="space-y-2 border border-sky-400/30 bg-sky-950/20 p-3 text-sm"
      aria-label="Suggerimento AI"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-2 text-sky-200 text-xs">
          <Sparkles size={13} aria-hidden="true" /> Proposta dell’AI su {sent.files} file (~
          {sent.tokens.toLocaleString('it-IT')} token): controllala e modificala prima di committare.
        </p>
        <button type="button" className={iconBtn} aria-label="Togli la proposta dell’AI" onClick={onDismiss}>
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      {warnings.length > 0 && (
        <ul className="list-disc pl-5 text-amber-200 text-xs">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {notes && <p className="text-slate-300 text-xs">{notes}</p>}
      {split.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-slate-300 text-xs">
            Le modifiche sembrano di argomenti diversi: l’AI suggerisce di farne {split.length} commit
            separati.
          </p>
          <ol className="space-y-1.5">
            {split.map((g, i) => (
              <li key={g.message} className="space-y-1 border border-slate-800 p-2 text-xs">
                <p className="font-mono text-slate-200">{g.message.split('\n')[0]}</p>
                <p className="truncate font-mono text-slate-500" title={g.files.join(', ')}>
                  {g.files.join(', ')}
                </p>
                {g.reason && <p className="text-slate-400">{g.reason}</p>}
                <button
                  type="button"
                  className="text-sky-300 hover:underline disabled:opacity-40"
                  disabled={busy}
                  onClick={() => onUseGroup(g)}
                >
                  Prepara il commit {i + 1}
                </button>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-slate-500 text-xs">
              «Prepara» lascia in stage solo i file del gruppo e ne scrive il messaggio; gli altri restano
              modificati.
            </p>
            <button type="button" className={btnPrimary} disabled={busy} onClick={() => onCommitAll(split)}>
              Crea tutti i {split.length} commit
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
