import { useState } from 'react'
import { askConfirm, Empty, ListRow, listBox } from '../../components/ui'
import { deleteSavedReview, readSavedReviews, type SavedReview } from '../../lib/ideReviews'
import { IdeReviewView } from './IdeReviewView'

/** Revisioni salvate del file aperto: si riaprono in ogni momento, senza chiamare l'AI. */
export function IdeAiSaved({ root, path }: { root: string; path: string }) {
  const [list, setList] = useState<SavedReview[]>(() =>
    readSavedReviews().filter((r) => r.root === root && r.path === path),
  )
  const [openId, setOpenId] = useState<string | null>(null)
  const opened = list.find((r) => r.id === openId) ?? null

  const remove = async (item: SavedReview) => {
    const ok = await askConfirm({
      title: 'Eliminare la revisione?',
      text: `La revisione del ${new Date(item.savedAt).toLocaleString('it-IT')} verrà eliminata.`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    const all = deleteSavedReview(item.id)
    setList(all.filter((r) => r.root === root && r.path === path))
    if (openId === item.id) setOpenId(null)
  }

  if (!list.length) return <Empty>Nessuna revisione salvata per questo file.</Empty>

  return (
    <div className="space-y-4">
      <ul className={listBox} aria-label="Revisioni salvate">
        {list.map((item) => {
          const count = item.review.findings.length
          return (
            <li key={item.id}>
              <ListRow
                active={item.id === openId}
                title={`Revisione del ${new Date(item.savedAt).toLocaleString('it-IT')}`}
                subtitle={count ? `${count} segnalazioni` : 'Nessun problema'}
                onSelect={() => setOpenId(item.id)}
                onDelete={() => void remove(item)}
                deleteLabel="Elimina la revisione"
              />
            </li>
          )
        })}
      </ul>
      {opened && <IdeReviewView review={opened.review} />}
    </div>
  )
}
