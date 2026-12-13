import { COMMENT_QUERY, type CommentItem, groupComments, parseCommentLine } from '@shared/ide-comments'
import type { TextMatch } from '@shared/ide-search'
import { CircleDot, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Empty, iconBtn, ListRow, listBox } from '../../components/ui'
import { IssueFromCommentModal } from './IssueFromCommentModal'

/** Commento trovato, con la corrispondenza per aprirlo nell'editor. */
type Entry = CommentItem & { match: TextMatch }

/**
 * Commenti marcati (TODO, FIXME, BUG…) della cartella, raggruppati per marcatore.
 * Si cercano appena la scheda si apre; da ciascun commento si può aprire una issue GitHub.
 */
export function IdeComments({
  root,
  onOpen,
  onError,
}: {
  root: string
  onOpen: (path: string, match: TextMatch) => void
  onError: (message: string) => void
}) {
  const [items, setItems] = useState<Entry[]>([])
  const [truncated, setTruncated] = useState(false)
  const [busy, setBusy] = useState(false)
  const [issueFor, setIssueFor] = useState<CommentItem | null>(null)

  const scan = useCallback(async () => {
    setBusy(true)
    try {
      const r = await window.desktop.ide.search(root, COMMENT_QUERY, {
        matchCase: true,
        wholeWord: false,
        regex: true,
      })
      const found: Entry[] = []
      for (const file of r.files) {
        for (const m of file.matches) {
          const p = parseCommentLine(m.preview)
          if (p)
            found.push({
              path: file.path,
              line: m.line,
              tag: p.tag,
              text: p.text,
              source: m.preview,
              match: m,
            })
        }
      }
      setItems(found)
      setTruncated(r.truncated)
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [root, onError])

  useEffect(() => {
    void scan()
  }, [scan])

  const groups = groupComments(items)

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-auto p-2 text-xs">
      <div className="flex items-center gap-1">
        <span className="min-w-0 flex-1 text-slate-400">
          {busy ? 'Cerco i commenti…' : `${items.length} commenti marcati`}
        </span>
        <button
          type="button"
          className={iconBtn}
          title="Cerca di nuovo i commenti"
          aria-label="Cerca di nuovo i commenti"
          disabled={busy}
          onClick={() => void scan()}
        >
          <RefreshCw size={13} />
        </button>
      </div>
      {truncated && <p className="text-amber-300">Troppi risultati: ne vedi solo una parte.</p>}
      {!busy && items.length === 0 && (
        <Empty>Nessun commento marcato (TODO, FIXME, BUG…) in questa cartella.</Empty>
      )}
      {groups.map((g) => (
        <section key={g.tag} aria-label={`Commenti ${g.tag}`} className="space-y-1">
          <h3 className="font-semibold text-slate-300 uppercase tracking-wide">
            {g.tag} <span className="text-slate-500">({g.items.length})</span>
          </h3>
          <ul className={listBox}>
            {g.items.map((item) => (
              <li key={`${item.path}:${item.line}`}>
                <ListRow
                  title={item.text || '(senza testo)'}
                  subtitle={`${item.path}:${item.line}`}
                  onSelect={() => onOpen(item.path, item.match)}
                  actions={
                    <button
                      type="button"
                      className={iconBtn}
                      title="Apri una issue su GitHub da questo commento"
                      aria-label={`Apri issue da ${item.tag} in ${item.path}:${item.line}`}
                      onClick={() => setIssueFor(item)}
                    >
                      <CircleDot size={13} />
                    </button>
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {issueFor && <IssueFromCommentModal root={root} item={issueFor} onClose={() => setIssueFor(null)} />}
    </div>
  )
}
