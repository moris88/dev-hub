import {
  type ClientAnalysisRecord,
  classify,
  normalizeAnalysis,
  openQuestions,
} from '@shared/client-analysis'
import { newId, nowIso } from '@shared/factories'
import type { EstimateInput } from '@shared/types'
import { ClipboardList, Plus } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { askConfirm, btnPrimary, Empty, ListRow, listBox, SectionTitle, useToast } from '../../components/ui'
import { ClientAnalysis } from './ClientAnalysis'

/** Elenco delle analisi salvate e questionario: ogni modifica si salva da sola. */
export function AnalysesPanel({
  onEstimate,
}: {
  onEstimate: (name: string, initial: Partial<EstimateInput>) => void
}) {
  const toast = useToast()
  const [items, setItems] = useState<ClientAnalysisRecord[]>([])
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    window.desktop.analyses
      .list()
      .then(setItems)
      .catch(() => toast('error', 'Impossibile leggere le analisi salvate.'))
  }, [toast])

  const save = useCallback(async (record: ClientAnalysisRecord) => {
    const saved = await window.desktop.analyses.save(record)
    setItems((all) => [saved, ...all.filter((x) => x.id !== saved.id)])
    return saved
  }, [])

  const create = async () => {
    const at = nowIso()
    const record = normalizeAnalysis({
      id: newId(),
      createdAt: at,
      updatedAt: at,
    })
    try {
      await save(record)
      setOpenId(record.id)
    } catch {
      toast('error', 'Impossibile creare l’analisi.')
    }
  }

  const remove = (a: ClientAnalysisRecord) => {
    void askConfirm({
      title: `Eliminare l’analisi${a.client ? ` «${a.client}»` : ''}?`,
      text: 'L’analisi viene eliminata e non si può annullare. Documenti e stime creati da lei restano.',
      confirmLabel: 'Elimina',
      danger: true,
    }).then(async (ok) => {
      if (!ok) return
      await window.desktop.analyses.remove(a.id)
      setItems((all) => all.filter((x) => x.id !== a.id))
    })
  }

  const current = items.find((x) => x.id === openId)
  if (current)
    return (
      <ClientAnalysis
        key={current.id}
        record={current}
        onSave={save}
        onEstimate={onEstimate}
        onCancel={() => setOpenId(null)}
      />
    )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle>Analisi con il cliente</SectionTitle>
        <div className="flex gap-2">
          <button type="button" className={btnPrimary} onClick={() => void create()}>
            <Plus size={14} /> Nuova analisi
          </button>
        </div>
      </div>
      {items.length === 0 ? (
        <Empty>
          <ClipboardList size={16} className="mr-2 inline" />
          Nessuna analisi salvata.
        </Empty>
      ) : (
        <ul aria-label="Analisi salvate" className={listBox}>
          {items.map((a) => {
            const open = openQuestions(a.answers).length
            return (
              <ListRow
                key={a.id}
                title={a.client || 'Cliente senza nome'}
                subtitle={`${classify(a.answers)} · ${open ? `${open} da chiarire` : 'completa'} · ${new Date(a.updatedAt).toLocaleDateString('it-IT')}`}
                onSelect={() => setOpenId(a.id)}
                deleteLabel="Elimina"
                onDelete={() => remove(a)}
              />
            )
          })}
        </ul>
      )}
    </div>
  )
}
