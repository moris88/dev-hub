import {
  addEnvVar,
  type EnvFileInfo,
  type EnvVar,
  emptyEnvCopy,
  isEnvFileName,
  isEnvKey,
  isEnvTemplate,
  parseEnv,
  removeEnvVar,
  setEnvVar,
} from '@shared/git-env'
import { Copy, Eye, EyeOff, FilePlus, FileText, Plus, RefreshCw, Save, Trash2, Variable } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  chip,
  Empty,
  field,
  fieldFixed,
  iconBtn,
  iconBtnDanger,
  Tabs,
  useToast,
} from '../../components/ui'
import { cleanError } from './HistoryTab'

/** Scheda «Environment»: i file `.env` della radice, con i valori nascosti finché non li si mostra. */
export function EnvTab({ repoId, onChanged }: { repoId: string; onChanged: () => void | Promise<void> }) {
  const toast = useToast()
  const [files, setFiles] = useState<EnvFileInfo[] | null>(null)
  const [selected, setSelected] = useState('.env')
  /** Testo su disco del file scelto; null = non esiste; undefined = in lettura. */
  const [saved, setSaved] = useState<string | null | undefined>(undefined)
  const [draft, setDraft] = useState('')
  const [view, setView] = useState<'vars' | 'text'>('vars')
  const [shown, setShown] = useState<Set<number>>(new Set())
  const [showAll, setShowAll] = useState(false)
  const [custom, setCustom] = useState('')
  const [copyFrom, setCopyFrom] = useState('')
  const [newKey, setNewKey] = useState('')
  const [newValue, setNewValue] = useState('')
  const [error, setError] = useState('')
  const latest = useRef('')

  const loadList = useCallback(async () => {
    try {
      setFiles(await window.desktop.git.env.list(repoId))
    } catch (e) {
      setError(cleanError(e))
    }
  }, [repoId])
  const loadFile = useCallback(
    async (name: string) => {
      latest.current = name
      setSaved(undefined)
      setShown(new Set())
      setError('')
      try {
        const content = await window.desktop.git.env.read(repoId, name)
        // nel frattempo si è scelto un altro file
        if (latest.current !== name) return
        setSaved(content)
        setDraft(content ?? '')
      } catch (e) {
        if (latest.current === name) setError(cleanError(e))
      }
    },
    [repoId],
  )
  useEffect(() => {
    void loadList()
  }, [loadList])
  useEffect(() => {
    void loadFile(selected)
  }, [loadFile, selected])

  const dirty = typeof saved === 'string' && draft !== saved
  const canLeave = async () =>
    !dirty ||
    (await askConfirm({
      title: 'Scartare le modifiche?',
      text: `Le modifiche a ${selected} non sono salvate.`,
      confirmLabel: 'Scarta',
      danger: true,
    }))

  const select = async (name: string) => {
    if (name !== selected && (await canLeave())) {
      // il testo di prima non deve comparire sotto il nome nuovo
      setSaved(undefined)
      setDraft('')
      setSelected(name)
    }
  }

  const openCustom = async (e: FormEvent) => {
    e.preventDefault()
    const name = custom.trim()
    if (!isEnvFileName(name)) {
      toast('error', 'Il nome deve essere «.env» o «.env.qualcosa».')
      return
    }
    setCustom('')
    await select(name)
  }

  const refresh = async () => {
    await loadList()
    await onChanged()
  }

  const write = async (content: string, expected: string | null, done: string) => {
    try {
      await window.desktop.git.env.save(repoId, selected, content, expected)
      toast('success', done)
      await loadFile(selected)
      await refresh()
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const create = async () => {
    try {
      const source = copyFrom ? await window.desktop.git.env.read(repoId, copyFrom) : null
      await write(source ? emptyEnvCopy(source) : '', null, `${selected} creato.`)
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  /** Applica una modifica al testo; se non è scrivibile lo dice e lascia tutto com'era. */
  const edit = (change: (text: string) => string): boolean => {
    try {
      setDraft(change(draft))
      return true
    } catch (e) {
      toast('error', cleanError(e))
      return false
    }
  }

  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!edit((t) => addEnvVar(t, newKey.trim(), newValue))) return
    setNewKey('')
    setNewValue('')
  }

  const remove = async (v: EnvVar) => {
    const ok = await askConfirm({
      title: `Eliminare ${v.key}?`,
      text: 'La variabile sparisce dal file quando salvi.',
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    edit((t) => removeEnvVar(t, v.line))
    setShown(new Set())
  }

  const copy = async (v: EnvVar) => {
    await navigator.clipboard.writeText(v.value)
    toast('success', `Valore di ${v.key} copiato.`)
  }

  const ignore = async () => {
    try {
      await window.desktop.git.env.ignore(repoId, selected)
      toast('success', `${selected} aggiunto a .gitignore.`)
      await refresh()
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const untrack = async () => {
    const ok = await askConfirm({
      title: `Smettere di tracciare ${selected}?`,
      text: 'Il file resta sul disco; al prossimo commit risulta rimosso dalla repo. I valori già committati restano nella cronologia: se erano segreti, cambiali.',
      confirmLabel: 'Smetti di tracciare',
      danger: true,
    })
    if (!ok) return
    try {
      await window.desktop.git.ignore.untrack(repoId, [selected])
      toast('success', `${selected} non è più tracciato: fai il commit per confermare.`)
      await refresh()
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  if (!files)
    return (
      <p className={error ? 'text-amber-300 text-sm' : 'text-slate-500 text-sm'}>
        {error || 'Cerco i file .env…'}
      </p>
    )

  const listed = files.some((f) => f.name === selected)
    ? files
    : [...files, { name: selected, exists: false, ignored: false, tracked: false }]
  const info = listed.find((f) => f.name === selected) as EnvFileInfo
  const vars = parseEnv(draft)
  const sources = files.filter((f) => f.exists && f.name !== selected)
  const secret = !isEnvTemplate(selected)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {listed.map((f) => (
          <button
            key={f.name}
            type="button"
            aria-pressed={f.name === selected}
            className={`${chip(f.name === selected)} font-mono ${f.exists ? '' : 'opacity-60'}`}
            onClick={() => void select(f.name)}
          >
            {f.name}
            {!f.exists && <span className="ml-1 font-sans text-xs">(da creare)</span>}
          </button>
        ))}
        <form className="ml-auto flex gap-2" onSubmit={(e) => void openCustom(e)}>
          <input
            aria-label="Nome di un altro file .env"
            className={`${fieldFixed} w-44 font-mono`}
            placeholder=".env.staging"
            spellCheck={false}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
          />
          <button type="submit" className={btnSecondary} disabled={!custom.trim()}>
            <FilePlus size={14} /> Apri
          </button>
        </form>
      </div>

      {error && (
        <p role="alert" className="text-amber-300 text-sm">
          {error}
        </p>
      )}

      {info.exists && secret && (info.tracked || !info.ignored) && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 border border-amber-500/40 p-3 text-sm"
        >
          <span className="text-amber-300">
            {info.tracked
              ? `${selected} è tracciato da Git: i segreti finiscono nei commit.`
              : `${selected} non è ignorato: rischi di committare i segreti.`}
          </span>
          {!info.ignored && (
            <button type="button" className={btnSecondary} onClick={() => void ignore()}>
              Aggiungi a .gitignore
            </button>
          )}
          {info.ignored && info.tracked && (
            <button type="button" className={btnSecondary} onClick={() => void untrack()}>
              Smetti di tracciare
            </button>
          )}
        </div>
      )}

      {saved === undefined ? (
        !error && <p className="text-slate-500 text-sm">Leggo {selected}…</p>
      ) : saved === null ? (
        <div className="space-y-3">
          <Empty>{selected} non esiste ancora.</Empty>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {sources.length > 0 && (
              <select
                aria-label="Chiavi di partenza"
                className={fieldFixed}
                value={copyFrom}
                onChange={(e) => setCopyFrom(e.target.value)}
              >
                <option value="">File vuoto</option>
                {sources.map((f) => (
                  <option key={f.name} value={f.name}>
                    Chiavi di {f.name} (senza valori)
                  </option>
                ))}
              </select>
            )}
            <button type="button" className={btnPrimary} onClick={() => void create()}>
              <FilePlus size={14} /> Crea {selected}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Tabs
              inline
              label="Vista del file"
              value={view}
              onChange={setView}
              tabs={[
                { id: 'vars', icon: Variable, label: `Variabili (${vars.length})` },
                { id: 'text', icon: FileText, label: 'Testo' },
              ]}
            />
            <span className="ml-auto flex flex-wrap gap-2">
              {view === 'vars' && (
                <button type="button" className={btnSecondary} onClick={() => setShowAll((s) => !s)}>
                  {showAll ? <EyeOff size={14} /> : <Eye size={14} />}
                  {showAll ? 'Nascondi i valori' : 'Mostra i valori'}
                </button>
              )}
              <button
                type="button"
                className={btnSecondary}
                onClick={() => void canLeave().then((ok) => (ok ? loadFile(selected) : undefined))}
              >
                <RefreshCw size={14} /> Ricarica
              </button>
              <button
                type="button"
                className={btnPrimary}
                disabled={!dirty}
                onClick={() => void write(draft, saved, `${selected} salvato.`)}
              >
                <Save size={14} /> Salva
              </button>
            </span>
          </div>

          {view === 'text' ? (
            <textarea
              aria-label={`Contenuto di ${selected}`}
              className={`${field} min-h-80 resize-y whitespace-pre font-mono`}
              spellCheck={false}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
          ) : (
            <>
              {vars.length === 0 && <Empty>Nessuna variabile in {selected}.</Empty>}
              <ul className="space-y-2">
                {vars.map((v, i) => (
                  <EnvRow
                    // la chiave non entra nell'identità: mentre la si scrive il campo non deve rinascere
                    key={i}
                    v={v}
                    visible={showAll || shown.has(v.line)}
                    onToggle={() =>
                      setShown((s) => {
                        const next = new Set(s)
                        if (!next.delete(v.line)) next.add(v.line)
                        return next
                      })
                    }
                    onChange={(key, value) => edit((t) => setEnvVar(t, v.line, key, value))}
                    onCopy={() => void copy(v)}
                    onRemove={() => void remove(v)}
                  />
                ))}
              </ul>
              <form className="flex flex-wrap items-center gap-2" onSubmit={add}>
                <input
                  aria-label="Nome della nuova variabile"
                  className={`${fieldFixed} w-64 font-mono`}
                  placeholder="API_KEY"
                  spellCheck={false}
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value)}
                />
                <input
                  aria-label="Valore della nuova variabile"
                  type={showAll ? 'text' : 'password'}
                  autoComplete="off"
                  className={`${field} min-w-48 flex-1 font-mono`}
                  placeholder="valore"
                  spellCheck={false}
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                />
                <button type="submit" className={btnSecondary} disabled={!newKey.trim()}>
                  <Plus size={14} /> Aggiungi
                </button>
              </form>
            </>
          )}
          {dirty && <p className="text-amber-300 text-xs">Modifiche non salvate.</p>}
        </>
      )}
    </div>
  )
}

function EnvRow({
  v,
  visible,
  onToggle,
  onChange,
  onCopy,
  onRemove,
}: {
  v: EnvVar
  visible: boolean
  onToggle: () => void
  onChange: (key: string, value: string) => void
  onCopy: () => void
  onRemove: () => void
}) {
  const [key, setKey] = useState(v.key)
  useEffect(() => setKey(v.key), [v.key])
  const valueClass = `${field} min-w-48 flex-1 font-mono`
  return (
    <li className="flex flex-wrap items-start gap-2">
      <input
        aria-label={`Nome di ${v.key}`}
        className={`${fieldFixed} w-64 font-mono`}
        spellCheck={false}
        value={key}
        onChange={(e) => setKey(e.target.value)}
        onBlur={() => {
          const next = key.trim()
          if (next !== v.key && isEnvKey(next)) onChange(next, v.value)
          else setKey(v.key)
        }}
      />
      {visible && v.value.includes('\n') ? (
        <textarea
          aria-label={`Valore di ${v.key}`}
          className={`${valueClass} resize-y whitespace-pre`}
          rows={4}
          spellCheck={false}
          value={v.value}
          onChange={(e) => onChange(v.key, e.target.value)}
        />
      ) : (
        <input
          aria-label={`Valore di ${v.key}`}
          type={visible ? 'text' : 'password'}
          autoComplete="off"
          className={valueClass}
          spellCheck={false}
          // un campo su una riga toglierebbe gli a capo: prima si mostra
          readOnly={v.value.includes('\n')}
          value={v.value}
          onChange={(e) => onChange(v.key, e.target.value)}
        />
      )}
      <span className="flex items-center self-center">
        <button
          type="button"
          className={iconBtn}
          aria-label={`Mostra o nascondi ${v.key}`}
          onClick={onToggle}
        >
          {visible ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
        <button type="button" className={iconBtn} aria-label={`Copia ${v.key}`} onClick={onCopy}>
          <Copy size={15} />
        </button>
        <button type="button" className={iconBtnDanger} aria-label={`Elimina ${v.key}`} onClick={onRemove}>
          <Trash2 size={15} />
        </button>
      </span>
    </li>
  )
}
