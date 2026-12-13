import { COMMIT_TEMPLATES } from '@shared/git-commit'
import { FileText } from 'lucide-react'
import { askConfirm, chip } from '../../components/ui'

/** Modelli di messaggio da completare a mano: cliccando copiano il testo nel campo, mai committano. */
export function CommitTemplates({
  current,
  disabled,
  onPick,
}: {
  current: string
  disabled: boolean
  onPick: (text: string) => void
}) {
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
    </div>
  )
}
