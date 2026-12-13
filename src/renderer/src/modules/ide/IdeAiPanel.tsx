import type { IdeAiEngine } from '@shared/ide-ai'
import { useAtomValue } from 'jotai'
import { History, Pencil, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import { Modal, Tabs } from '../../components/ui'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'
import { settingsAtom } from '../../store/atoms'
import { IdeAiEdit } from './IdeAiEdit'
import { IdeAiReview } from './IdeAiReview'
import { IdeAiSaved } from './IdeAiSaved'

/** Chiave del motore scelto per l'assistente dell'IDE (API o Claude Code), ricordata su questo computer. */
export const IDE_ENGINE_KEY = 'devhub.ide.aiEngine'

type Tab = 'edit' | 'review' | 'saved'

/** Assistente AI dell'IDE: modifica del file, revisione del codice e revisioni salvate. */
export function IdeAiPanel({
  root,
  path,
  content,
  onApply,
  onClose,
}: {
  root: string
  path: string
  content: string
  onApply: (content: string) => void
  onClose: () => void
}) {
  const hasKey = useAtomValue(settingsAtom).ai.hasKey
  const [engine, setEngine] = useAiEngineChoice(IDE_ENGINE_KEY)
  const [claude, setClaude] = useState<boolean | null>(null)
  const [tab, setTab] = useState<Tab>('edit')

  useEffect(() => {
    window.desktop.ide
      .claudeState()
      .then((s) => setClaude(s.installed))
      .catch(() => setClaude(false))
  }, [])

  const available = engine === 'api' ? hasKey : claude === true
  const note =
    engine === 'api'
      ? hasKey
        ? 'Usa la chiave API e il modello di Impostazioni → Intelligenza artificiale.'
        : 'Manca la chiave API: aggiungila in Impostazioni → Intelligenza artificiale.'
      : claude === false
        ? 'Claude Code non risulta installato come eseguibile nativo.'
        : 'Usa Claude Code installato sul computer, in background e senza accesso ai file: riceve solo questo file.'

  return (
    <Modal
      title={`Assistente AI · ${path}`}
      wide
      onClose={() => {
        void window.desktop.ide.aiCancel()
        onClose()
      }}
    >
      <div className="space-y-4">
        <AiEngineSwitch engine={engine as IdeAiEngine} onChange={setEngine} />
        <p className="text-slate-500 text-xs">{note}</p>
        <Tabs<Tab>
          label="Sezioni dell'assistente"
          inline
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'edit', label: 'Modifica', icon: Pencil },
            { id: 'review', label: 'Revisione', icon: ShieldCheck },
            { id: 'saved', label: 'Revisioni salvate', icon: History },
          ]}
        />
        {tab === 'edit' && (
          <IdeAiEdit
            root={root}
            path={path}
            content={content}
            engine={engine as IdeAiEngine}
            available={available}
            onApply={(text) => {
              onApply(text)
              onClose()
            }}
          />
        )}
        {tab === 'review' && (
          <IdeAiReview
            root={root}
            path={path}
            content={content}
            engine={engine as IdeAiEngine}
            available={available}
          />
        )}
        {tab === 'saved' && <IdeAiSaved root={root} path={path} />}
      </div>
    </Modal>
  )
}
