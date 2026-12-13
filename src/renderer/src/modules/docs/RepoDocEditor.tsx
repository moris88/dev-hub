import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { btnPrimary, btnSecondary, Empty, field, useToast } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'

/** Un file .md della cartella di lavoro: anteprima e modifica, salvato nel file (non in Documenti). */
export function RepoDocEditor({
  folder,
  rel,
  onDirty,
}: {
  folder: string
  rel: string
  onDirty: (dirty: boolean) => void
}) {
  const toast = useToast()
  const [loaded, setLoaded] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = loaded !== null && text !== loaded

  useEffect(() => {
    setLoaded(null)
    setError(null)
    window.desktop.ide
      .read(folder, rel)
      .then((content) => {
        setLoaded(content)
        setText(content)
      })
      .catch((e: unknown) => setError(cleanError(e)))
  }, [folder, rel])

  useEffect(() => onDirty(dirty), [dirty, onDirty])

  const save = async () => {
    if (loaded === null) return
    setSaving(true)
    try {
      // Il main rifiuta se il file è cambiato su disco da quando l'abbiamo letto.
      await window.desktop.ide.save(folder, rel, text, loaded)
      setLoaded(text)
      toast('success', 'File salvato.')
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setSaving(false)
    }
  }

  if (error) return <Empty>{error}</Empty>
  if (loaded === null) return <Empty>Carico il file…</Empty>

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 truncate font-medium text-slate-100 text-sm" title={rel}>
          {rel}
          {dirty && <span className="ml-2 text-amber-300 text-xs">· modifiche non salvate</span>}
        </p>
        <button type="button" className={btnSecondary} onClick={() => setEditing((v) => !v)}>
          {editing ? 'Anteprima' : 'Modifica'}
        </button>
        {editing && (
          <button
            type="button"
            className={btnPrimary}
            disabled={!dirty || saving}
            onClick={() => void save()}
          >
            {saving ? 'Salvo…' : 'Salva'}
          </button>
        )}
      </div>
      {editing ? (
        <textarea
          className={`${field} min-h-0 flex-1 resize-none font-mono text-xs`}
          aria-label={`Modifica ${rel}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      ) : (
        <div className="md min-h-0 flex-1 overflow-y-auto">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{ img: ({ alt }) => (alt ? <span className="text-slate-500">[{alt}]</span> : null) }}
          >
            {text}
          </ReactMarkdown>
        </div>
      )}
    </div>
  )
}
