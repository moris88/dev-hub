import type { GitRepo } from '@shared/git'
import type { ClaudeContextPreview, ClaudeKind } from '@shared/git-claude'
import { Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import { btnPrimary, btnSecondary, field, useToast } from '../../components/ui'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'
import { cleanError } from './HistoryTab'
import { CLAUDE_ENGINE_KEY } from './PermissionsAi'

/** Cosa parte verso l'AI: file di cui si manda il testo ed esclusi. */
function ContextInfo({ repoId }: { repoId: string }) {
  const [info, setInfo] = useState<ClaudeContextPreview | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    window.desktop.git.claude
      .preview(repoId)
      .then(setInfo)
      .catch((e) => setError(cleanError(e)))
  }, [repoId])
  if (error)
    return (
      <p role="alert" className="text-red-300 text-xs">
        {error}
      </p>
    )
  if (!info) return <p className="text-slate-500 text-xs">Preparo il contesto…</p>
  return (
    <details className="text-slate-400 text-xs">
      <summary className="cursor-pointer">
        Cosa viene inviato: elenco di {info.tree} percorsi e {info.files.length} file (circa {info.tokens}{' '}
        token)
      </summary>
      <p className="mt-1">Contenuto di: {info.files.map((f) => f.path).join(', ') || 'nessun file'}.</p>
      {info.excluded.length > 0 && (
        <p className="mt-1">
          Mai inviati:{' '}
          {info.excluded
            .slice(0, 12)
            .map((e) => `${e.path} (${e.reason})`)
            .join(', ')}
          {info.excluded.length > 12 ? '…' : ''}
        </p>
      )}
    </details>
  )
}

/** Scrive o migliora il file con l'AI; nella configurazione generale senza contesto della repo. */
export function GeneratePanel({
  scopeId,
  repo,
  kind,
  name,
  onUse,
}: {
  scopeId: string
  repo: GitRepo | null
  kind: ClaudeKind
  name: string
  onUse: (text: string) => void
}) {
  const toast = useToast()
  const [engine, setEngine] = useAiEngineChoice(CLAUDE_ENGINE_KEY)
  const [request, setRequest] = useState('')
  const [busy, setBusy] = useState(false)
  const [out, setOut] = useState<{ content: string; notes: string; problem: string | null } | null>(null)
  const run = async () => {
    setBusy(true)
    try {
      setOut(await window.desktop.git.claude.generate(scopeId, { kind, name, request, engine }))
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-label="Scrivi con Claude" className="flex flex-col gap-2 border border-slate-800 p-3">
      <h4 className="flex items-center gap-1 font-semibold text-sm">
        <Sparkles size={14} /> Scrivi con Claude
      </h4>
      <textarea
        aria-label="Cosa deve contenere"
        className={`${field} min-h-20`}
        placeholder="Facoltativo: cosa deve contenere o cosa cambiare (se il file esiste viene migliorato)."
        value={request}
        onChange={(e) => setRequest(e.target.value)}
      />
      {repo ? (
        <ContextInfo repoId={repo.id} />
      ) : (
        <p className="text-slate-500 text-xs">Parte solo la tua richiesta e il contenuto attuale del file.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btnSecondary} disabled={busy} onClick={() => void run()}>
          {busy ? 'Scrivo…' : 'Genera'}
        </button>
        <AiEngineSwitch engine={engine} onChange={setEngine} />
      </div>
      {out && (
        <div className="flex flex-col gap-2">
          {out.notes && <p className="text-slate-300 text-xs">{out.notes}</p>}
          {out.problem && <p className="text-amber-200 text-xs">Da correggere: {out.problem}</p>}
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap bg-slate-950 p-2 font-mono text-xs">
            {out.content}
          </pre>
          <div className="flex gap-2">
            <button
              type="button"
              className={btnPrimary}
              onClick={() => {
                onUse(out.content)
                setOut(null)
              }}
            >
              Usa nell’editor
            </button>
            <button type="button" className={btnSecondary} onClick={() => setOut(null)}>
              Scarta
            </button>
          </div>
          <p className="text-slate-500 text-xs">Non viene salvato nulla finché non premi «Salva».</p>
        </div>
      )}
    </section>
  )
}
