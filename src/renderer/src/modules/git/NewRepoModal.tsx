import { Cloud, Download, FolderPlus, type LucideIcon } from 'lucide-react'
import { listItem, Modal } from '../../components/ui'

export type NewRepoChoice = 'clone' | 'local' | 'github'

const CHOICES: { id: NewRepoChoice; icon: LucideIcon; title: string; text: string }[] = [
  {
    id: 'clone',
    icon: Download,
    title: 'Clona una repo esistente',
    text: 'Da GitHub o da qualsiasi indirizzo git: la copi sul computer e la aggiungi all’elenco.',
  },
  {
    id: 'local',
    icon: FolderPlus,
    title: 'Crea una repo nuova sul computer',
    text: 'Una cartella con git init, anche con un progetto iniziale; se vuoi la pubblichi anche su GitHub.',
  },
  {
    id: 'github',
    icon: Cloud,
    title: 'Crea solo su GitHub',
    text: 'Una repo vuota nel tuo account GitHub, da clonare subito o più tardi.',
  },
]

/** Primo passo di «Nuova repo»: clonare, creare in locale (anche su GitHub) o creare solo su GitHub. */
export function NewRepoModal({
  onClose,
  onChoose,
}: {
  onClose: () => void
  onChoose: (choice: NewRepoChoice) => void
}) {
  return (
    <Modal title="Nuova repo" onClose={onClose}>
      <ul className="space-y-2">
        {CHOICES.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className={`${listItem(false)} flex w-full items-start gap-3 p-3 text-left`}
              onClick={() => onChoose(c.id)}
            >
              <c.icon size={18} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden />
              <span>
                <span className="block font-medium text-slate-100 text-sm">{c.title}</span>
                <span className="mt-0.5 block text-slate-400 text-xs">{c.text}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
