import { useAtom } from 'jotai'
import { askConfirm, Empty, ListRow, listBox } from '../../components/ui'
import { browserBookmarksAtom } from '../../store/browser'

/** Pagina «Preferiti» della sezione Browser (la stella nella barra aggiunge e toglie). */
export function BookmarksPage({ onOpen }: { onOpen: (url: string) => void }) {
  const [bookmarks, setBookmarks] = useAtom(browserBookmarksAtom)
  const remove = async (id: string, name: string) => {
    const ok = await askConfirm({
      title: 'Togli dai preferiti',
      text: `Togliere «${name}» dai preferiti?`,
      confirmLabel: 'Togli',
      danger: true,
    })
    if (!ok) return
    await window.desktop.browser.removeBookmark(id)
    setBookmarks((all) => all.filter((b) => b.id !== id))
  }
  return (
    <div className="h-full space-y-4 overflow-y-auto px-6 py-5">
      {bookmarks.length === 0 ? (
        <Empty>Nessun preferito: apri una pagina e premi la stella nella barra.</Empty>
      ) : (
        <ul className={listBox} aria-label="Preferiti">
          {bookmarks.map((b) => (
            <ListRow
              key={b.id}
              title={b.name}
              subtitle={b.url}
              onSelect={() => onOpen(b.url)}
              deleteLabel="Togli dai preferiti"
              onDelete={() => void remove(b.id, b.name)}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
