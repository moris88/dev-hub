import {
  addIgnorePatterns,
  IGNORE_PRESETS,
  type IgnoreCheck,
  type IgnoreInfo,
  ignorePatternProblem,
  MAX_IGNORE_LIST,
  parseIgnore,
  pathPattern,
  removeIgnoreLine,
} from '@shared/git-ignore'
import { Plus, RefreshCw, Save, Search, Trash2 } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  chip,
  Empty,
  field,
  iconBtnDanger,
  SectionTitle,
  Tabs,
  useToast,
} from '../../components/ui'
import { cleanError } from './HistoryTab'

/** Scheda «Gitignore»: le regole della radice, i file da ignorare e quelli ancora tracciati. */
export function IgnoreTab({ repoId, onChanged }: { repoId: string; onChanged: () => void | Promise<void> }) {
  const toast = useToast()
  const [info, setInfo] = useState<IgnoreInfo | null>(null)
  const [draft, setDraft] = useState('')
  const [view, setView] = useState<'rules' | 'text'>('rules')
  const [pattern, setPattern] = useState('')
  const [probe, setProbe] = useState('')
  const [checked, setChecked] = useState<{ path: string; result: IgnoreCheck } | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const next = await window.desktop.git.ignore.info(repoId)
      setInfo(next)
      setDraft(next.content)
    } catch (e) {
      setError(cleanError(e))
    }
  }, [repoId])
  useEffect(() => {
    void load()
  }, [load])

  if (!info)
    return (
      <p className={error ? 'text-amber-300 text-sm' : 'text-slate-500 text-sm'}>
        {error || 'Leggo .gitignore…'}
      </p>
    )

  const dirty = draft !== info.content
  const rules = parseIgnore(info.content)

  const save = async (content: string, done: string): Promise<boolean> => {
    try {
      await window.desktop.git.ignore.save(repoId, content, info.exists ? info.content : null)
      toast('success', done)
      setChecked(null)
      await load()
      await onChanged()
      return true
    } catch (e) {
      toast('error', cleanError(e))
      return false
    }
  }

  const add = async (patterns: string[]): Promise<boolean> => {
    try {
      const next = addIgnorePatterns(info.content, patterns)
      if (next === info.content) {
        toast('info', 'Queste regole ci sono già.')
        return false
      }
      return await save(next, 'Regola aggiunta a .gitignore.')
    } catch (e) {
      toast('error', cleanError(e))
      return false
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const problem = ignorePatternProblem(pattern)
    if (problem) toast('error', problem)
    else if (await add([pattern])) setPattern('')
  }

  const remove = async (line: number, rule: string) => {
    const ok = await askConfirm({
      title: 'Togliere la regola?',
      text: `«${rule}» viene tolta da .gitignore.`,
      confirmLabel: 'Togli',
      danger: true,
    })
    if (ok) await save(removeIgnoreLine(info.content, line), 'Regola tolta.')
  }

  const untrack = async (paths: string[]) => {
    const ok = await askConfirm({
      title:
        paths.length === 1 ? 'Smettere di tracciare il file?' : `Smettere di tracciare ${paths.length} file?`,
      text: 'I file restano sul disco; al prossimo commit risultano rimossi dalla repo. Ciò che è già stato committato resta nella cronologia.',
      confirmLabel: 'Smetti di tracciare',
      danger: true,
    })
    if (!ok) return
    try {
      await window.desktop.git.ignore.untrack(repoId, paths)
      toast('success', 'Fatto: fai il commit per confermare.')
      await load()
      await onChanged()
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const check = async (e: FormEvent) => {
    e.preventDefault()
    const path = probe.trim()
    if (!path) return
    try {
      setChecked({ path, result: await window.desktop.git.ignore.check(repoId, path) })
    } catch (err) {
      setChecked(null)
      toast('error', cleanError(err))
    }
  }

  const reload = async () => {
    const ok =
      !dirty ||
      (await askConfirm({
        title: 'Scartare le modifiche?',
        text: '.gitignore viene riletto dal disco.',
        confirmLabel: 'Scarta',
        danger: true,
      }))
    if (ok) await load()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Tabs
          inline
          label="Vista di .gitignore"
          value={view}
          onChange={setView}
          tabs={[
            { id: 'rules', label: `Regole (${rules.length})` },
            { id: 'text', label: dirty ? 'Testo •' : 'Testo' },
          ]}
        />
        <button type="button" className={`${btnSecondary} ml-auto`} onClick={() => void reload()}>
          <RefreshCw size={14} /> Ricarica
        </button>
      </div>
      {error && (
        <p role="alert" className="text-amber-300 text-sm">
          {error}
        </p>
      )}
      {!info.exists && (
        <p className="text-slate-500 text-sm">.gitignore non esiste: viene creato alla prima regola.</p>
      )}

      {view === 'text' ? (
        <>
          <textarea
            aria-label="Contenuto di .gitignore"
            className={`${field} min-h-80 resize-y whitespace-pre font-mono`}
            spellCheck={false}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button
            type="button"
            className={`${btnPrimary} self-start`}
            disabled={!dirty}
            onClick={() => void save(draft, '.gitignore salvato.')}
          >
            <Save size={14} /> Salva
          </button>
        </>
      ) : dirty ? (
        <p className="text-amber-300 text-sm">
          Nella vista «Testo» ci sono modifiche non salvate: salvale o ricarica.
        </p>
      ) : (
        <>
          <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => void submit(e)}>
            <input
              aria-label="Nuova regola"
              className={`${field} min-w-56 flex-1 font-mono`}
              placeholder="es. dist/   *.log   /config/segreti.json"
              spellCheck={false}
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
            />
            <button type="submit" className={btnPrimary} disabled={!pattern.trim()}>
              <Plus size={14} /> Ignora
            </button>
          </form>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-500">Gruppi pronti:</span>
            {IGNORE_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className={chip(false, true)}
                title={p.patterns.join('  ')}
                onClick={() => void add(p.patterns)}
              >
                {p.label}
              </button>
            ))}
          </div>

          {rules.length === 0 ? (
            <Empty>Nessuna regola.</Empty>
          ) : (
            <ul
              aria-label="Regole di .gitignore"
              className="max-h-72 overflow-y-auto border border-slate-800"
            >
              {rules.map((r) => (
                <li
                  key={r.line}
                  className="flex items-center gap-2 border-slate-800 border-b px-3 py-1 last:border-b-0"
                >
                  <code className="min-w-0 flex-1 break-all text-slate-200 text-sm">{r.pattern}</code>
                  {r.negated && <span className="text-slate-500 text-xs">eccezione</span>}
                  <button
                    type="button"
                    className={iconBtnDanger}
                    aria-label={`Togli la regola ${r.pattern}`}
                    onClick={() => void remove(r.line, r.pattern)}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {info.trackedIgnored.length > 0 && (
            <section className="space-y-2">
              <SectionTitle>Tracciati nonostante una regola ({info.trackedIgnored.length})</SectionTitle>
              <p className="text-slate-500 text-sm">
                .gitignore non agisce sui file già nella repo: vanno tolti dall’indice.
              </p>
              <ul className="max-h-48 overflow-y-auto font-mono text-slate-300 text-sm">
                {info.trackedIgnored.map((p) => (
                  <li key={p} className="break-all">
                    {p}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className={btnSecondary}
                onClick={() => void untrack(info.trackedIgnored)}
              >
                Smetti di tracciarli
              </button>
            </section>
          )}

          <section className="space-y-2">
            <SectionTitle>File non tracciati ({info.untracked.length})</SectionTitle>
            {info.untracked.length === 0 ? (
              <p className="text-slate-500 text-sm">Nessun file nuovo da ignorare.</p>
            ) : (
              <ul
                aria-label="File non tracciati"
                className="max-h-60 overflow-y-auto border border-slate-800"
              >
                {info.untracked.map((p) => (
                  <li
                    key={p}
                    className="flex items-center gap-2 border-slate-800 border-b px-3 py-1 last:border-b-0"
                  >
                    <code className="min-w-0 flex-1 break-all text-slate-300 text-sm">{p}</code>
                    <button
                      type="button"
                      className={chip(false, true)}
                      aria-label={`Ignora ${p}`}
                      onClick={() => void add([pathPattern(p)])}
                    >
                      Ignora
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {info.untracked.length >= MAX_IGNORE_LIST && (
              <p className="text-slate-500 text-xs">Mostro i primi {MAX_IGNORE_LIST}.</p>
            )}
          </section>

          <section className="space-y-2">
            <SectionTitle>Controlla un percorso</SectionTitle>
            <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => void check(e)}>
              <input
                aria-label="Percorso da controllare"
                className={`${field} min-w-56 flex-1 font-mono`}
                placeholder="es. src/config.local.ts"
                spellCheck={false}
                value={probe}
                onChange={(e) => setProbe(e.target.value)}
              />
              <button type="submit" className={btnSecondary} disabled={!probe.trim()}>
                <Search size={14} /> Controlla
              </button>
            </form>
            {checked && (
              <p role="status" className="text-slate-300 text-sm">
                <code>{checked.path}</code>
                {checked.result.ignored ? ' è ignorato' : ' non è ignorato'}
                {checked.result.pattern
                  ? ` per la regola «${checked.result.pattern}» (${checked.result.source}, riga ${checked.result.line}).`
                  : '.'}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  )
}
