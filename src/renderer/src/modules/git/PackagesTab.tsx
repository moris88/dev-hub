import type { GitRepo } from '@shared/git'
import type { OutdatedPackage } from '@shared/git-outdated'
import {
  DEP_TYPE_LABEL,
  DEP_TYPES,
  type DepType,
  npmPageUrl,
  type PackageAction,
  type PackagesInfo,
  parsePackageJson,
  parsePackageList,
} from '@shared/git-packages'
import { useAtom } from 'jotai'
import {
  Download,
  ExternalLink,
  FileJson,
  Package,
  Play,
  Plus,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { CodeEditor } from '../../components/CodeEditor'
import {
  askConfirm,
  Badge,
  btnPrimary,
  btnSecondary,
  Empty,
  field,
  fieldFixed,
  iconBtnDanger,
  Tabs,
  useToast,
} from '../../components/ui'
import { pendingScriptsAtom } from '../../store/atoms'
import { cleanError } from './HistoryTab'
import { useHookOutput } from './HookOutput'
import { PackageScripts } from './PackageScripts'
import { PackageUpdates } from './PackageUpdates'

const problem = (check: () => unknown): string => {
  try {
    check()
    return ''
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

const unix = (text: string) => text.replace(/\r\n/g, '\n')

/** Scheda «Pacchetti»: gestore usato dalla repo, dipendenze, package.json e installazione o rimozione. */
export function PackagesTab({ repo, onChanged }: { repo: GitRepo; onChanged: () => void | Promise<void> }) {
  const toast = useToast()
  const { live, begin } = useHookOutput()
  const [info, setInfo] = useState<PackagesInfo | null>(null)
  const [error, setError] = useState('')
  const [view, setView] = useState<'list' | 'scripts' | 'json'>('list')
  const [draft, setDraft] = useState('')
  const [specs, setSpecs] = useState('')
  const [type, setType] = useState<DepType>('dependencies')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  // si arriva dall'elenco dei terminali aperti: va mostrata la vista degli script
  const [wanted, setWanted] = useAtom(pendingScriptsAtom)
  useEffect(() => {
    if (wanted !== repo.id) return
    setView('scripts')
    setWanted(null)
  }, [wanted, repo.id, setWanted])

  const load = useCallback(async () => {
    setError('')
    try {
      const next = await window.desktop.git.packages.info(repo.id)
      setInfo(next)
      setDraft(unix(next.content))
    } catch (e) {
      setInfo(null)
      setError(cleanError(e))
    }
  }, [repo.id])
  useEffect(() => {
    void load()
  }, [load])

  if (error)
    return (
      <div className="space-y-3">
        <p role="alert" className="text-amber-300 text-sm">
          {error}
        </p>
        <button type="button" className={btnSecondary} onClick={() => void load()}>
          <RefreshCw size={14} /> Riprova
        </button>
      </div>
    )
  if (!info) return <p className="text-slate-500 text-sm">Leggo il package.json…</p>

  const dirty = draft !== unix(info.content)
  const invalid = problem(() => parsePackageJson(draft))
  const specError = specs.trim() ? problem(() => parsePackageList(specs)) : ''
  // con modifiche non salvate i comandi riscriverebbero il file sotto l'editor
  const blocked = !!busy || dirty

  const run = async (action: PackageAction, label: string): Promise<boolean> => {
    setBusy(label)
    setNote('')
    let ok = false
    try {
      const r = await window.desktop.git.packages.run(repo.id, begin(), action)
      ok = r.ok
      setNote(r.note)
      if (r.ok) {
        toast('success', 'Operazione completata.')
        if (action.kind === 'add') setSpecs('')
      } else toast('error', r.note || 'Operazione non riuscita.')
      await load()
      await onChanged()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy('')
    }
    return ok
  }

  const install = async () => {
    const ok = await askConfirm({
      title: 'Installare i pacchetti?',
      text: `Eseguo «${info.pm} install»: scarica le dipendenze ed esegue gli script di installazione della repo.`,
      confirmLabel: 'Installa',
    })
    if (ok) await run({ kind: 'install' }, 'Installazione in corso…')
  }

  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (blocked || !specs.trim() || specError) return
    await run({ kind: 'add', specs: parsePackageList(specs), type }, 'Aggiunta in corso…')
  }

  const remove = async (name: string) => {
    const ok = await askConfirm({
      title: `Rimuovere ${name}?`,
      text: `Eseguo la rimozione con ${info.pm}: cambiano package.json, lockfile e node_modules.`,
      confirmLabel: 'Rimuovi',
      danger: true,
    })
    if (ok) await run({ kind: 'remove', name }, `Rimozione di ${name}…`)
  }

  const update = async (p: OutdatedPackage): Promise<boolean> => {
    if (!p.type) return false
    const ok = await askConfirm({
      title: `Aggiornare ${p.name}?`,
      text: `Porto ${p.name} alla versione ${p.latest} con ${info.pm}, mantenendo la sezione del package.json. Cambiano package.json, lockfile e node_modules: un salto di versione maggiore può richiedere modifiche al codice.`,
      confirmLabel: 'Aggiorna',
    })
    if (!ok) return false
    return run({ kind: 'add', specs: [`${p.name}@latest`], type: p.type }, `Aggiornamento di ${p.name}…`)
  }

  const save = async () => {
    try {
      await window.desktop.git.packages.save(repo.id, draft, info.content)
      toast('success', 'package.json salvato. Con «Installa tutto» applichi le modifiche alle dipendenze.')
      await load()
      await onChanged()
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const reload = async () => {
    const discard =
      !dirty ||
      (await askConfirm({
        title: 'Scartare le modifiche?',
        text: 'Il package.json viene riletto dal disco.',
        confirmLabel: 'Scarta',
        danger: true,
      }))
    if (discard) await load()
  }

  const filtered = info.packages.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-300">
          Gestore: <b>{info.pm}</b>
          {info.berry ? ' (Yarn 2+)' : ''}
        </span>
        <Badge>{info.lockfile || 'nessun lockfile: gestore presunto'}</Badge>
        {info.declared && <Badge>{info.declared.split('+')[0]}</Badge>}
        {!info.hasNodeModules && <span className="text-amber-300">node_modules assente</span>}
        <span className="ml-auto flex flex-wrap gap-2">
          <a className={btnSecondary} href="https://www.npmjs.com/" target="_blank" rel="noreferrer">
            <ExternalLink size={14} /> Apri npmjs.com
          </a>
          <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => void reload()}>
            <RefreshCw size={14} /> Ricarica
          </button>
          <button type="button" className={btnPrimary} disabled={blocked} onClick={() => void install()}>
            <Download size={14} /> Installa tutto
          </button>
        </span>
      </div>

      <Tabs
        inline
        label="Vista dei pacchetti"
        value={view}
        onChange={setView}
        tabs={[
          { id: 'list', icon: Package, label: `Dipendenze (${info.packages.length})` },
          { id: 'scripts', icon: Play, label: `Script (${info.scripts.length})` },
          { id: 'json', icon: FileJson, label: dirty ? 'package.json •' : 'package.json' },
        ]}
      />

      {view === 'list' && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => void add(e)}>
          <input
            aria-label="Pacchetti da aggiungere"
            className={`${field} min-w-56 flex-1 font-mono`}
            placeholder="es. zod  oppure  react@19 react-dom@19"
            spellCheck={false}
            value={specs}
            onChange={(e) => setSpecs(e.target.value)}
          />
          <select
            aria-label="Tipo di dipendenza"
            className={fieldFixed}
            value={type}
            onChange={(e) => setType(e.target.value as DepType)}
          >
            {DEP_TYPES.map((t) => (
              <option key={t} value={t}>
                {DEP_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
          <button type="submit" className={btnPrimary} disabled={blocked || !specs.trim() || !!specError}>
            <Plus size={14} /> Aggiungi
          </button>
        </form>
      )}
      {view === 'list' && specError && <p className="text-amber-300 text-sm">{specError}</p>}
      {view === 'list' && dirty && (
        <p className="text-amber-300 text-sm">
          Il package.json ha modifiche non salvate: salvale o annullale prima di usare i comandi.
        </p>
      )}
      {view === 'list' && <PackageUpdates repoId={repo.id} disabled={blocked} onUpdate={update} />}

      {(busy || live.packages) && (
        <div className="border border-slate-800 text-sm">
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <span role="status">{busy || note || 'Ultima operazione'}</span>
            {busy && (
              <button
                type="button"
                className={btnSecondary}
                onClick={() => void window.desktop.git.packages.stop(repo.id)}
              >
                <Square size={13} /> Interrompi
              </button>
            )}
          </div>
          <pre
            className="max-h-56 overflow-auto whitespace-pre-wrap border-slate-800 border-t bg-slate-950 px-3 py-2 font-mono text-slate-300 text-xs"
            ref={(el) => {
              if (el) el.scrollTop = el.scrollHeight
            }}
          >
            {live.packages ?? ''}
          </pre>
        </div>
      )}

      {view === 'json' ? (
        <>
          <div className="flex h-[28rem] flex-col border border-slate-800 bg-slate-950">
            <CodeEditor ariaLabel="package.json" value={draft} onChange={setDraft} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={btnPrimary}
              disabled={!dirty || !!invalid || !!busy}
              onClick={() => void save()}
            >
              Salva
            </button>
            <button type="button" className={btnSecondary} disabled={!dirty} onClick={() => void reload()}>
              Annulla modifiche
            </button>
            {invalid && (
              <span role="alert" className="text-amber-300 text-sm">
                {invalid}
              </span>
            )}
          </div>
        </>
      ) : view === 'scripts' ? (
        <PackageScripts repoName={repo.name} repoId={repo.id} pm={info.pm} scripts={info.scripts} />
      ) : info.packages.length === 0 ? (
        <Empty>Nessuna dipendenza nel package.json.</Empty>
      ) : (
        <>
          <input
            aria-label="Cerca tra le dipendenze"
            className={field}
            placeholder="Cerca tra le dipendenze…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {DEP_TYPES.map((t) => {
            const rows = filtered.filter((p) => p.type === t)
            if (rows.length === 0) return null
            return (
              <section key={t} aria-label={DEP_TYPE_LABEL[t]} className="border border-slate-800">
                <h3 className="border-slate-800 border-b bg-panel px-3 py-2 font-semibold text-slate-200 text-sm">
                  {DEP_TYPE_LABEL[t]} ({rows.length})
                </h3>
                <table className="w-full table-fixed text-sm">
                  <thead>
                    <tr className="text-left text-slate-500 text-xs">
                      <th className="px-3 py-1 font-normal">Pacchetto</th>
                      <th className="w-36 px-3 py-1 font-normal">Richiesta</th>
                      <th className="w-36 px-3 py-1 font-normal">Installata</th>
                      <th className="w-12" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((p) => (
                      <tr key={p.name} className="border-slate-800 border-t">
                        <td className="truncate px-3 py-1">
                          <a
                            className="font-mono text-slate-200 hover:text-emerald-300 hover:underline"
                            href={npmPageUrl(p.name)}
                            target="_blank"
                            rel="noreferrer"
                            title={`Apri ${p.name} su npmjs.com`}
                          >
                            {p.name}
                          </a>
                        </td>
                        <td className="truncate px-3 py-1 font-mono text-slate-400" title={p.range}>
                          {p.range}
                        </td>
                        <td className="truncate px-3 py-1 font-mono text-slate-400">{p.installed ?? '—'}</td>
                        <td className="py-1 pr-2 text-right">
                          <button
                            type="button"
                            className={iconBtnDanger}
                            aria-label={`Rimuovi ${p.name}`}
                            title="Rimuovi"
                            disabled={blocked}
                            onClick={() => void remove(p.name)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )
          })}
          {filtered.length === 0 && <Empty>Nessun pacchetto con questo nome.</Empty>}
        </>
      )}
    </div>
  )
}
