import { resolveRequest, variableMap } from '@shared/api-collections'
import { SNIPPET_LANGS, type SnippetLang, toSnippet } from '@shared/codegen'
import type { ApiCollection, ApiEnvironment, ApiRequest } from '@shared/types'
import { Copy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { btnSecondary, Modal, Tabs, useToast } from '../../components/ui'

/** Codice pronto da incollare (fetch, axios, Python, PHP) con i valori reali di collezione ed environment. */
export function CodeSnippetModal({
  request,
  collection,
  environment,
  onClose,
}: {
  request: ApiRequest
  collection: ApiCollection | null
  environment: ApiEnvironment | null
  onClose: () => void
}) {
  const toast = useToast()
  const [lang, setLang] = useState<SnippetLang>('fetch')
  const code = useMemo(() => {
    const resolved = resolveRequest(request, variableMap(collection, environment)).request
    return toSnippet(lang, resolved)
  }, [request, collection, environment, lang])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      toast('success', 'Codice copiato.')
    } catch {
      toast('error', 'Copia non riuscita.')
    }
  }

  return (
    <Modal
      title="Codice della richiesta"
      onClose={onClose}
      wide
      footer={
        <button type="button" className={btnSecondary} onClick={() => void copy()}>
          <Copy size={14} /> Copia codice
        </button>
      }
    >
      <div className="space-y-4">
        <Tabs
          label="Linguaggio"
          tabs={SNIPPET_LANGS.map((l) => ({ id: l.id, label: l.label }))}
          value={lang}
          onChange={setLang}
          inline
        />
        <p className="text-xs text-amber-400">
          Il codice contiene i valori reali (anche le credenziali di autenticazione): non condividerlo.
        </p>
        <pre className="max-h-96 overflow-auto bg-canvas p-3 font-mono text-xs text-slate-200">{code}</pre>
      </div>
    </Modal>
  )
}
