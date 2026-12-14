import type { QuickTask } from '@shared/types'
import { ArrowRightLeft, ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  Empty,
  field,
  iconBtn,
  ListRow,
  listBox,
  SectionTitle,
} from '../../components/ui'
import { usePersistedFlag } from '../../lib/usePersistedFlag'
import { useQuickTasks } from './useQuickTasks'

/**
 * Sezione «Task al volo» sotto l'elenco dei task: appunti con solo titolo e descrizione.
 * Nascosta di default, si mostra o nasconde (ricordato per computer). Non si salva su file: restano solo finché l'app è aperta.
 */
export function QuickTasks({ onConvert }: { onConvert: (quick: QuickTask) => void }) {
  const { items, add, remove, removeAll } = useQuickTasks()
  const [open, setOpen] = usePersistedFlag('devhub.work.quickTasks.open', false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (add(title, description)) {
      setTitle('')
      setDescription('')
    }
  }

  const discard = async (quick: QuickTask) => {
    const ok = await askConfirm({
      title: 'Elimina il task al volo',
      text: `«${quick.title}» sarà eliminato. Non è un task: non ha stime né progetto.`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (ok) remove(quick.id)
  }

  const discardAll = async () => {
    const ok = await askConfirm({
      title: 'Elimina tutti i task al volo',
      text: `Saranno eliminati ${items.length} task al volo. Non si possono recuperare.`,
      confirmLabel: 'Elimina tutti',
      danger: true,
    })
    if (ok) removeAll()
  }

  return (
    <section aria-label="Task al volo" className="space-y-3 border-slate-800 border-t pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle>Task al volo ({items.length})</SectionTitle>
        <div className="flex flex-wrap items-center gap-2">
          {open && items.length > 0 && (
            <button type="button" className={btnSecondary} onClick={() => void discardAll()}>
              <Trash2 size={14} aria-hidden="true" /> Elimina tutti
            </button>
          )}
          <button
            type="button"
            className={btnPrimary}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
            {open ? 'Nascondi' : 'Mostra'}
          </button>
        </div>
      </div>
      {open && (
        <>
          <p className="text-slate-400 text-sm">
            Appunti rapidi con solo titolo e descrizione. Non compaiono nel calendario né nel Planner: quando
            hai tempo, convertili in task completo.
          </p>
          <form onSubmit={submit} className="grid items-start gap-2 md:grid-cols-[1fr_2fr_auto]">
            <input
              className={field}
              aria-label="Titolo del task al volo"
              placeholder="Titolo"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
            <input
              className={field}
              aria-label="Descrizione del task al volo"
              placeholder="Descrizione (facoltativa)"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
            <button type="submit" className={btnPrimary} disabled={!title.trim()}>
              <Plus size={14} aria-hidden="true" /> Aggiungi
            </button>
          </form>
          {items.length === 0 ? (
            <Empty>Nessun task al volo.</Empty>
          ) : (
            <ul className={listBox}>
              {items.map((quick) => (
                <ListRow
                  key={quick.id}
                  title={quick.title}
                  subtitle={quick.description || 'senza descrizione'}
                  onSelect={() => onConvert(quick)}
                  actions={
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Converti «${quick.title}» in task`}
                      onClick={() => onConvert(quick)}
                    >
                      <ArrowRightLeft size={14} />
                    </button>
                  }
                  onDelete={() => void discard(quick)}
                  deleteLabel="Elimina il task al volo"
                />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
