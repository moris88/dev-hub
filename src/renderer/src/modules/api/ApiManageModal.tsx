import { newApiCollection, newApiEnvironment } from '@shared/factories'
import type { ApiCollection, ApiEnvironment } from '@shared/types'
import { FolderTree, Plus, Variable } from 'lucide-react'
import { useState } from 'react'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  Empty,
  field,
  listItem,
  Modal,
  Tabs,
  useToast,
} from '../../components/ui'
import { KeyValueEditor } from './KeyValueEditor'

type Draft = { tab: 'collections'; value: ApiCollection } | { tab: 'environments'; value: ApiEnvironment }

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/** Gestione di collezioni ed environment: elenco a sinistra, modulo a destra. */
export function ApiManageModal({
  collections,
  environments,
  onReload,
  onClose,
}: {
  collections: ApiCollection[]
  environments: ApiEnvironment[]
  onReload: () => Promise<void>
  onClose: () => void
}) {
  const toast = useToast()
  const [tab, setTab] = useState<'collections' | 'environments'>('collections')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)

  const isSaved = draft
    ? draft.tab === 'collections'
      ? collections.some((c) => c.id === draft.value.id)
      : environments.some((e) => e.id === draft.value.id)
    : false

  const patch = (p: Partial<ApiCollection> & Partial<ApiEnvironment>) =>
    setDraft((d) => (d ? ({ ...d, value: { ...d.value, ...p } } as Draft) : d))

  const switchTab = (next: 'collections' | 'environments') => {
    setTab(next)
    setDraft(null)
  }

  const startNew = () =>
    setDraft(
      tab === 'collections'
        ? { tab: 'collections', value: newApiCollection() }
        : { tab: 'environments', value: newApiEnvironment() },
    )

  const save = async () => {
    if (!draft || busy) return
    setBusy(true)
    try {
      if (draft.tab === 'collections') await window.desktop.apiCollections.save(draft.value)
      else await window.desktop.apiEnvironments.save(draft.value)
      await onReload()
      setDraft(null)
      toast('success', 'Salvato.')
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!draft) return
    if (!isSaved) {
      setDraft(null)
      return
    }
    const ok = await askConfirm({
      title: draft.tab === 'collections' ? 'Eliminare la collezione?' : 'Eliminare l’environment?',
      text:
        draft.tab === 'collections'
          ? 'Le richieste della collezione restano nell’elenco e diventano «non assegnate».'
          : 'Le richieste che lo usavano restano invariate, ma i loro segnaposto non si risolvono più.',
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    try {
      if (draft.tab === 'collections') await window.desktop.apiCollections.remove(draft.value.id)
      else await window.desktop.apiEnvironments.remove(draft.value.id)
      await onReload()
      setDraft(null)
      toast('success', 'Eliminato.')
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const list = tab === 'collections' ? collections : environments

  return (
    <Modal
      title="Collezioni ed environment"
      onClose={onClose}
      wide
      footer={
        draft ? (
          <div className="flex w-full items-center justify-between gap-2">
            {isSaved ? (
              <button type="button" className={btnSecondary} onClick={() => void remove()}>
                Elimina
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" className={btnSecondary} onClick={() => setDraft(null)}>
                Annulla
              </button>
              <button type="button" className={btnPrimary} onClick={() => void save()} disabled={busy}>
                Salva
              </button>
            </div>
          </div>
        ) : null
      }
    >
      <div className="space-y-3">
        <Tabs<'collections' | 'environments'>
          inline
          label="Tipo"
          value={tab}
          onChange={switchTab}
          tabs={[
            { id: 'collections', icon: FolderTree, label: `Collezioni (${collections.length})` },
            { id: 'environments', icon: Variable, label: `Environment (${environments.length})` },
          ]}
        />
        <div className="grid min-w-0 gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
          <div className="min-w-0 space-y-1">
            <button type="button" className={`${btnSecondary} w-full`} onClick={startNew}>
              <Plus size={14} /> {tab === 'collections' ? 'Nuova collezione' : 'Nuovo environment'}
            </button>
            {list.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  setDraft(
                    tab === 'collections'
                      ? { tab: 'collections', value: item as ApiCollection }
                      : { tab: 'environments', value: item as ApiEnvironment },
                  )
                }
                className={`block w-full truncate px-3 py-2 text-left text-sm ${listItem(draft?.value.id === item.id)}`}
              >
                {item.name || 'Senza nome'}
              </button>
            ))}
            {list.length === 0 && <p className="px-1 text-slate-500 text-sm">Ancora nessuna voce.</p>}
          </div>

          <div className="min-w-0">
            {!draft && (
              <Empty>
                {tab === 'collections'
                  ? 'Scegli una collezione o creane una nuova.'
                  : 'Scegli un environment o creane uno nuovo.'}
              </Empty>
            )}
            {draft?.tab === 'collections' && (
              <div className="min-w-0 space-y-3">
                <input
                  aria-label="Nome della collezione"
                  className={field}
                  placeholder="Nome"
                  value={draft.value.name}
                  onChange={(e) => patch({ name: e.target.value })}
                />
                <input
                  aria-label="Descrizione della collezione"
                  className={field}
                  placeholder="Descrizione (facoltativa)"
                  value={draft.value.description}
                  onChange={(e) => patch({ description: e.target.value })}
                />
                <input
                  aria-label="URL di base"
                  className={`${field} font-mono`}
                  placeholder="https://api.esempio.it"
                  spellCheck={false}
                  value={draft.value.baseUrl}
                  onChange={(e) => patch({ baseUrl: e.target.value })}
                />
                <p className="text-slate-500 text-xs">
                  Nelle richieste della collezione puoi scrivere {'{{baseUrl}}'} al posto dell'indirizzo.
                </p>
                <p className="font-medium text-slate-400 text-xs">Variabili della collezione</p>
                <KeyValueEditor
                  label="Variabili della collezione"
                  items={draft.value.variables}
                  onChange={(variables) => patch({ variables })}
                  keyPlaceholder="Nome"
                  valuePlaceholder="Valore"
                />
              </div>
            )}
            {draft?.tab === 'environments' && (
              <div className="min-w-0 space-y-3">
                <input
                  aria-label="Nome dell'environment"
                  className={field}
                  placeholder="Nome (es. dev, staging, prod)"
                  value={draft.value.name}
                  onChange={(e) => patch({ name: e.target.value })}
                />
                <p className="font-medium text-slate-400 text-xs">Variabili</p>
                <KeyValueEditor
                  label="Variabili dell'environment"
                  items={draft.value.variables}
                  onChange={(variables) => patch({ variables })}
                  keyPlaceholder="Nome"
                  valuePlaceholder="Valore"
                />
                <p className="text-slate-500 text-xs">
                  Nelle richieste scrivi il nome tra doppie graffe, per esempio {'{{token}}'}. Un environment
                  scelto nell'elenco ha la precedenza sulle variabili della collezione.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}
