import { newDoc } from '@shared/factories'
import { type ApiResponseSample, aiDigest, buildOpenApi } from '@shared/openapi'
import type { ApiCollection, ApiRequest } from '@shared/types'
import { Braces, FileCode } from 'lucide-react'
import { useEffect, useState } from 'react'
import { stringify } from 'yaml'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import { btnPrimary, btnSecondary, field, Modal, Tabs, useToast } from '../../components/ui'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

interface Result {
  yaml: string
  json: string
  warnings: string[]
}

/** Genera la documentazione OpenAPI dalle richieste salvate; le descrizioni possono venire dall'AI. */
export function ApiDocsModal({
  requests,
  collections,
  onClose,
}: {
  requests: ApiRequest[]
  collections: ApiCollection[]
  onClose: () => void
}) {
  const toast = useToast()
  // Ultime risposte salvate su disco: diventano gli esempi di risposta.
  const [responses, setResponses] = useState<Record<string, ApiResponseSample>>({})
  useEffect(() => {
    window.desktop.apiResponses
      .list()
      .then((list) =>
        setResponses(
          Object.fromEntries(
            list.map((r) => [r.id, { status: r.status, contentType: r.contentType, body: r.body }]),
          ),
        ),
      )
      .catch(() => undefined)
  }, [])
  const withExample = requests.filter((r) => responses[r.id]).length
  const [title, setTitle] = useState('API')
  const [version, setVersion] = useState('1.0.0')
  const [scope, setScope] = useState('all')
  const [useAi, setUseAi] = useState(false)
  const [aiEngine, setAiEngine] = useAiEngineChoice('devhub.apiDocs.aiEngine')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [tab, setTab] = useState<'yaml' | 'json'>('yaml')

  const selection = (): ApiRequest[] =>
    scope === 'all'
      ? requests
      : scope === 'none'
        ? requests.filter((r) => !r.collectionId)
        : requests.filter((r) => r.collectionId === scope)

  const generate = async () => {
    if (busy) return
    const list = selection()
    if (list.length === 0) {
      toast('error', 'Nessuna richiesta da documentare in questo ambito.')
      return
    }
    setBusy(true)
    try {
      const notes = useAi ? await window.desktop.apiDocs.ai(aiDigest(list, collections), aiEngine) : {}
      const { document, warnings } = buildOpenApi({
        title,
        version,
        collections,
        requests: list,
        responses,
        notes,
      })
      setResult({ yaml: stringify(document), json: JSON.stringify(document, null, 2), warnings })
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    if (!result) return
    try {
      await navigator.clipboard.writeText(tab === 'yaml' ? result.yaml : result.json)
      toast('success', 'Copiato.')
    } catch {
      toast('error', 'Copia non riuscita.')
    }
  }

  const saveAsDoc = async () => {
    if (!result) return
    try {
      await window.desktop.documents.save(
        newDoc({
          title: `OpenAPI: ${title.trim() || 'API'}`,
          content: `\`\`\`yaml\n${result.yaml}\`\`\`\n`,
          tags: ['openapi'],
        }),
      )
      toast('success', 'Salvato tra i documenti.')
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  return (
    <Modal title="Documentazione OpenAPI" onClose={onClose} xl>
      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-[1fr_8rem_1fr]">
          <label className="space-y-1 text-slate-400 text-xs">
            Titolo
            <input
              className={`${field} text-slate-100`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-slate-400 text-xs">
            Versione
            <input
              className={`${field} text-slate-100`}
              value={version}
              onChange={(e) => setVersion(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-slate-400 text-xs">
            Richieste da includere
            <select
              className={`${field} text-slate-100`}
              value={scope}
              onChange={(e) => setScope(e.target.value)}
            >
              <option value="all">Tutte</option>
              <option value="none">Solo non assegnate</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name || 'Senza nome'}
                </option>
              ))}
            </select>
          </label>
        </div>

        <p className="text-slate-500 text-xs">
          Richieste con un esempio di risposta salvato: {withExample} su {requests.length}. Invia una
          richiesta per aggiungere il suo esempio.
        </p>

        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={useAi}
            onChange={(e) => setUseAi(e.target.checked)}
            className="mt-1"
          />
          <span>
            Scrivi riepilogo, descrizione e gruppo con l'AI
            <span className="block text-slate-500 text-xs">
              Invia solo metodo, percorso e nomi di campi e header: mai valori, token o password. Lo schema
              resta quello ricavato dalle richieste.
            </span>
          </span>
        </label>
        {useAi && (
          <div className="pl-6">
            <AiEngineSwitch engine={aiEngine} onChange={setAiEngine} />
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnPrimary} onClick={() => void generate()} disabled={busy}>
            {busy ? 'Generazione in corso…' : 'Genera'}
          </button>
          {result && (
            <>
              <button type="button" className={btnSecondary} onClick={() => void copy()}>
                Copia
              </button>
              <button type="button" className={btnSecondary} onClick={() => void saveAsDoc()}>
                Salva come documento
              </button>
            </>
          )}
        </div>

        {result && (
          <div className="space-y-2">
            {result.warnings.length > 0 && (
              <ul className="space-y-1 border border-amber-900 bg-amber-950/30 px-3 py-2 text-amber-200 text-xs">
                {result.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
            <Tabs<'yaml' | 'json'>
              inline
              label="Formato"
              value={tab}
              onChange={setTab}
              tabs={[
                { id: 'yaml', icon: FileCode, label: 'YAML' },
                { id: 'json', icon: Braces, label: 'JSON' },
              ]}
            />
            <pre
              role="region"
              aria-label="Documento OpenAPI"
              className="max-h-[50vh] overflow-auto whitespace-pre font-mono text-sm text-slate-200"
            >
              {tab === 'yaml' ? result.yaml : result.json}
            </pre>
          </div>
        )}
      </div>
    </Modal>
  )
}
