import { COMMIT_TEMPLATES } from '@shared/git-commit'
import { FileText, PenLine } from 'lucide-react'
import { useState } from 'react'
import { askConfirm, chip } from '../../components/ui'
import { CommitComposer } from './CommitComposer'

/**
 * Modelli di messaggio da completare a mano: cliccando copiano il testo nel campo, mai committano.
 * Il pulsante «Guida alla scrittura» apre il popup per comporre il messaggio passo passo.
 */
export function CommitTemplates({
  current,
  disabled,
  stagedPaths,
  onPick,
}: {
  current: string
  disabled: boolean
  stagedPaths: string[]
  onPick: (text: string) => void
}) {
  const [composing, setComposing] = useState(false)

  const pick = async (text: string) => {
    // Quello che è già scritto non si perde senza una conferma.
    if (current.trim() && current !== text) {
      const ok = await askConfirm({
        title: 'Sostituire il messaggio?',
        text: 'Il messaggio scritto verrà sostituito dal modello. Potrai modificarlo prima di committare.',
        confirmLabel: 'Sostituisci',
      })
      if (!ok) return
    }
    onPick(text)
  }

  const compose = async (message: string) => {
    setComposing(false)
    if (current.trim() && current !== message) {
      const ok = await askConfirm({
        title: 'Sostituire il messaggio?',
        text: 'Il messaggio scritto verrà sostituito da quello composto. Potrai modificarlo prima di committare.',
        confirmLabel: 'Sostituisci',
      })
      if (!ok) return
    }
    onPick(message)
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Modelli di messaggio">
      <span className="flex items-center gap-1.5 text-slate-500 text-xs">
        <FileText size={13} aria-hidden="true" />
        Modelli:
      </span>
      {COMMIT_TEMPLATES.map((t) => (
        <button
          key={t.id}
          type="button"
          className={chip(false, true)}
          disabled={disabled}
          title={t.text}
          onClick={() => void pick(t.text)}
        >
          {t.label}
        </button>
      ))}
      <button
        type="button"
        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border border-slate-600 px-2.5 py-1 font-medium text-slate-200 text-xs hover:bg-slate-800 disabled:cursor-not-allowed disabled:text-slate-500"
        disabled={disabled}
        title="Apre la guida per scegliere tipo, ambito, titolo e descrizione, con le regole Conventional Commits"
        onClick={() => setComposing(true)}
      >
        <PenLine size={13} aria-hidden="true" />
        Guida alla scrittura
      </button>
      {composing && (
        <CommitComposer
          initialType="feat"
          stagedPaths={stagedPaths}
          onConfirm={(message) => void compose(message)}
          onClose={() => setComposing(false)}
        />
      )}
    </div>
  )
}
