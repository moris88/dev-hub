import type { FileMatches, SearchOptions, TextMatch } from '@shared/ide-search'
import { Loader2, ReplaceAll, Search } from 'lucide-react'
import { useState } from 'react'
import { askConfirm, field, iconBtn } from '../../components/ui'
import { SearchOptionsBar } from './SearchOptionsBar'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/** Cerca e sostituisci in tutti i file della cartella, come il pannello «Cerca» di VS Code. */
export function FolderSearch({
  root,
  dirtyPaths,
  onOpen,
  onReplaced,
}: {
  root: string
  /** File aperti con modifiche non salvate: restano fuori dalla sostituzione. */
  dirtyPaths: string[]
  onOpen: (path: string, match: TextMatch) => void
  onReplaced: (paths: string[]) => void
}) {
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [opts, setOpts] = useState<SearchOptions>({
    matchCase: false,
    wholeWord: false,
    regex: false,
  })
  const [results, setResults] = useState<FileMatches[] | null>(null)
  const [truncated, setTruncated] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const search = async (o = opts) => {
    if (!query) return setResults(null)
    setBusy(true)
    setMessage('')
    try {
      const r = await window.desktop.ide.search(root, query, o)
      setResults(r.files)
      setTruncated(r.truncated)
    } catch (e) {
      setResults(null)
      setMessage(cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const total = results?.reduce((n, f) => n + f.matches.length, 0) ?? 0

  const replace = async () => {
    if (!results?.length) return
    const paths = results.map((f) => f.path).filter((p) => !dirtyPaths.includes(p))
    const skipped = results.length - paths.length
    const ok = await askConfirm({
      title: `Sostituire in ${paths.length} file?`,
      text: `Le ${total} corrispondenze di «${query}» diventano «${replacement}» e i file vengono salvati subito.${
        skipped ? ` ${skipped} file aperti con modifiche non salvate restano esclusi.` : ''
      }`,
      confirmLabel: 'Sostituisci',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      const r = await window.desktop.ide.replace(root, query, replacement, opts, paths)
      setMessage(
        `${r.count} sostituzioni in ${r.files} file.${r.errors.length ? ` Non riuscite: ${r.errors.join('; ')}` : ''}`,
      )
      onReplaced(paths)
    } catch (e) {
      setMessage(cleanError(e))
    } finally {
      setBusy(false)
    }
    await search()
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-1.5 border-slate-800 border-b p-2">
        <div className="flex items-center gap-1">
          <input
            aria-label="Cerca nella cartella"
            placeholder="Cerca"
            className={`${field} py-1 text-xs`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void search()}
          />
          <button
            type="button"
            className={iconBtn}
            aria-label="Cerca"
            title="Cerca (Invio)"
            onClick={() => void search()}
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
          </button>
        </div>
        <SearchOptionsBar
          value={opts}
          onChange={(o) => {
            setOpts(o)
            if (query) void search(o)
          }}
        />
        <div className="flex items-center gap-1">
          <input
            aria-label="Sostituisci nella cartella"
            placeholder="Sostituisci"
            className={`${field} py-1 text-xs`}
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
          />
          <button
            type="button"
            className={iconBtn}
            aria-label="Sostituisci in tutti i file"
            title="Sostituisci in tutti i file trovati"
            disabled={busy || !total}
            onClick={() => void replace()}
          >
            <ReplaceAll size={14} />
          </button>
        </div>
        {results && (
          <p role="status" className="text-slate-500 text-xs">
            {total} risultati in {results.length} file
            {truncated ? ' (elenco troncato)' : ''}
          </p>
        )}
        {message && <p className="text-amber-300 text-xs">{message}</p>}
      </div>
      <ul aria-label="Risultati della ricerca" className="min-h-0 flex-1 overflow-auto py-1 text-xs">
        {results?.map((f) => (
          <li key={f.path}>
            <p className="truncate px-2 pt-1.5 font-medium text-slate-300" title={f.path}>
              {f.path.split('/').pop()}{' '}
              <span className="font-normal text-slate-500">
                {f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/')) : ''} · {f.matches.length}
              </span>
            </p>
            <ul>
              {f.matches.map((m) => (
                <li key={m.start}>
                  <button
                    type="button"
                    className="flex w-full gap-2 px-2 py-0.5 text-left hover:bg-slate-800/60"
                    onClick={() => onOpen(f.path, m)}
                  >
                    <span className="w-8 shrink-0 text-right text-slate-500 tabular-nums">{m.line}</span>
                    <span className="truncate font-mono text-slate-400">{m.preview.trim()}</span>
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  )
}
