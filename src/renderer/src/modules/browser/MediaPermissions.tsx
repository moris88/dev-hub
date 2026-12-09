import type { MediaPermission } from '@shared/browser-permissions'
import { useEffect, useState } from 'react'
import { Empty, ListRow, listBox } from '../../components/ui'

/** Siti a cui è stato consentito o bloccato microfono e webcam: togliendoli si richiede di nuovo. */
export function MediaPermissions() {
  const [list, setList] = useState<MediaPermission[]>([])
  useEffect(() => {
    void window.desktop.browser.mediaPermissions().then(setList)
  }, [])
  const remove = async (origin: string) => setList(await window.desktop.browser.removeMediaPermission(origin))
  return (
    <div className="space-y-2">
      <p className="text-slate-400 text-sm">
        Microfono e webcam: la prima volta che un sito li chiede compare una conferma. Togliendo un sito qui,
        la richiesta ricompare alla prossima visita (ricarica la pagina se è già aperta).
      </p>
      {list.length === 0 ? (
        <Empty>Nessun sito ha ancora chiesto microfono o webcam.</Empty>
      ) : (
        <ul className={listBox} aria-label="Permessi di microfono e webcam">
          {list.map((p) => (
            <ListRow
              key={p.origin}
              title={p.origin}
              subtitle={p.decision === 'allow' ? 'Consentito' : 'Bloccato'}
              deleteLabel={`Togli il permesso di ${p.origin}`}
              onDelete={() => void remove(p.origin)}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
