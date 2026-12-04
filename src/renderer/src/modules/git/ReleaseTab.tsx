import type { GitRepo } from '@shared/git'
import {
  type ChangelogPreview,
  changelogEntry,
  type ReleaseAiPreview,
  type ReleaseContext,
  type ReleaseNotes,
  type ReleaseStep,
  type TagInfo,
  tagMessage,
  validateTagName,
} from '@shared/git-release'
import { Sparkles, Tag as TagIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  askConfirm,
  Badge,
  btnDanger,
  btnPrimary,
  btnSecondary,
  Empty,
  field,
  Modal,
  useToast,
} from '../../components/ui'
import { GithubGate } from './GithubGate'
import { GithubReleases } from './GithubReleases'
import { cleanError } from './HistoryTab'

type View = 'tags' | 'release' | 'github'

const formatDate = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('it-IT')
}

/** Tag (elenco, creazione, pubblicazione, eliminazione) e flusso guidato «Nuova release» con le note scritte dall'AI. */
export function ReleaseTab({ repo, onChanged }: { repo: GitRepo; onChanged: () => void | Promise<void> }) {
  const [view, setView] = useState<View>('release')
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-1" role="group" aria-label="Sezione release">
        {(['release', 'tags', 'github'] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            className={view === v ? btnPrimary : btnSecondary}
            onClick={() => setView(v)}
          >
            {v === 'release' ? 'Nuova release' : v === 'tags' ? 'Tag' : 'Release GitHub'}
          </button>
        ))}
      </div>
      {view === 'tags' ? (
        <TagsView repo={repo} onChanged={onChanged} />
      ) : view === 'github' ? (
        <GithubGate repoId={repo.id}>{() => <GithubReleases repoId={repo.id} />}</GithubGate>
      ) : (
        <ReleaseFlow repo={repo} onChanged={onChanged} />
      )}
    </div>
  )
}

function TagsView({ repo, onChanged }: { repo: GitRepo; onChanged: () => void | Promise<void> }) {
  const toast = useToast()
  const [tags, setTags] = useState<TagInfo[] | null>(null)
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(
    async (remote: boolean) => {
      setBusy(true)
      try {
        setTags(await window.desktop.git.release.tags(repo.id, remote))
        setChecked(remote)
      } catch (e) {
        toast('error', cleanError(e))
      } finally {
        setBusy(false)
      }
    },
    [repo.id, toast],
  )
  useEffect(() => {
    void load(false)
  }, [load])

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true)
    try {
      await fn()
      toast('success', ok)
      await load(checked)
      await onChanged()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const create = async () => {
    setBusy(true)
    try {
      const r = await window.desktop.git.release.createTag(repo.id, {
        name: name.trim(),
        commit: 'HEAD',
        message,
      })
      toast('success', `Tag «${r.tag.name}» creato.`)
      for (const w of r.warnings) toast('info', w)
      setName('')
      setMessage('')
      await load(checked)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (t: TagInfo, remote: boolean) => {
    const ok = await askConfirm({
      title: remote ? 'Eliminare il tag dal remoto?' : 'Eliminare il tag?',
      text: remote
        ? `«${t.name}» sparisce da origin: chi l'ha già scaricato lo vedrà sparire. Il tag locale resta.`
        : `Elimino «${t.name}» da questa copia della repo.${t.pushed ? ' Su origin resta.' : ''}`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (ok) await act(() => window.desktop.git.release.deleteTag(repo.id, t.name, remote), 'Tag eliminato.')
  }

  const nameProblem = name ? validateTagName(name) : null
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 border border-slate-800 p-3">
        <div className="font-medium text-sm">Nuovo tag annotato su HEAD</div>
        <input
          className={field}
          aria-label="Nome del tag"
          placeholder="v1.2.0"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {nameProblem && <p className="text-red-300 text-xs">{nameProblem}</p>}
        <textarea
          className={`${field} min-h-16`}
          aria-label="Messaggio del tag"
          placeholder="Messaggio del tag"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <div>
          <button
            type="button"
            className={btnPrimary}
            disabled={busy || !name.trim() || !!nameProblem || !message.trim()}
            onClick={() => void create()}
          >
            <TagIcon size={14} className="mr-1 inline" />
            Crea tag
          </button>
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" className={btnSecondary} disabled={busy} onClick={() => void load(true)}>
          Controlla cosa è pubblicato
        </button>
        <button
          type="button"
          className={btnSecondary}
          disabled={busy || !tags?.length}
          onClick={() => void act(() => window.desktop.git.release.pushTag(repo.id, null), 'Tag pubblicati.')}
        >
          Pubblica tutti
        </button>
      </div>
      {tags && tags.length === 0 && <Empty>Questa repo non ha ancora tag.</Empty>}
      <ul aria-label="Tag" className="flex flex-col gap-1">
        {tags?.map((t) => (
          <li key={t.name} className="flex items-center gap-2 border border-slate-800 p-2 text-sm">
            <span className="font-mono font-medium">{t.name}</span>
            <Badge>{t.kind === 'annotated' ? 'annotato' : 'leggero'}</Badge>
            {t.pushed === true && <Badge>pubblicato</Badge>}
            {t.pushed === false && <Badge>solo locale</Badge>}
            <code className="font-mono text-slate-500 text-xs">{t.shortCommit}</code>
            <span className="text-slate-500 text-xs">{formatDate(t.date)}</span>
            <span className="min-w-0 flex-1 truncate text-slate-400">{t.subject}</span>
            {t.pushed !== true && (
              <button
                type="button"
                className={btnSecondary}
                disabled={busy}
                aria-label={`Pubblica ${t.name}`}
                onClick={() =>
                  void act(
                    () => window.desktop.git.release.pushTag(repo.id, t.name),
                    `Tag «${t.name}» pubblicato.`,
                  )
                }
              >
                Pubblica
              </button>
            )}
            <button
              type="button"
              className={btnDanger}
              disabled={busy}
              aria-label={`Elimina ${t.name}`}
              onClick={() => void remove(t, false)}
            >
              Elimina
            </button>
            {t.pushed === true && (
              <button
                type="button"
                className={btnDanger}
                disabled={busy}
                aria-label={`Elimina ${t.name} dal remoto`}
                onClick={() => void remove(t, true)}
              >
                Dal remoto
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

const STEPS: { id: ReleaseStep; label: string }[] = [
  { id: 'changelog', label: '1. Commit di CHANGELOG.md' },
  { id: 'tag', label: '2. Tag annotato' },
  { id: 'push', label: '3. Pubblica ramo e tag' },
]

function ReleaseFlow({ repo, onChanged }: { repo: GitRepo; onChanged: () => void | Promise<void> }) {
  const toast = useToast()
  const [ctx, setCtx] = useState<ReleaseContext | null>(null)
  const [version, setVersion] = useState('')
  const [notes, setNotes] = useState<ReleaseNotes | null>(null)
  const [entryOverride, setEntryOverride] = useState<string | null>(null)
  const [messageOverride, setMessageOverride] = useState<string | null>(null)
  const [aiPreview, setAiPreview] = useState<ReleaseAiPreview | null>(null)
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [changelog, setChangelog] = useState<ChangelogPreview | null>(null)
  const [writeChangelog, setWriteChangelog] = useState(true)
  const [updatePkg, setUpdatePkg] = useState(false)
  const [done, setDone] = useState<Set<ReleaseStep>>(new Set())
  const [busy, setBusy] = useState(false)

  const date = new Date().toISOString().slice(0, 10)
  const entry = entryOverride ?? (notes ? changelogEntry(version, date, notes) : '')
  const message = messageOverride ?? (notes ? tagMessage(version, notes) : version ? version : '')
  const versionProblem = version ? validateTagName(version) : 'Scrivi la versione.'

  const prepare = async () => {
    setBusy(true)
    try {
      const c = await window.desktop.git.release.context(repo.id)
      setCtx(c)
      setVersion(c.suggestion.version)
      setNotes(null)
      setEntryOverride(null)
      setMessageOverride(null)
      setDone(new Set())
      setChangelog(await window.desktop.git.release.changelogInfo(repo.id, c.suggestion.version))
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!ctx || versionProblem) return
    let live = true
    window.desktop.git.release
      .changelogInfo(repo.id, version)
      .then((c) => live && setChangelog(c))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [ctx, version, versionProblem, repo.id])

  const openAiPreview = async () => {
    setBusy(true)
    try {
      setAiPreview(await window.desktop.git.release.aiPreview(repo.id, [...excluded]))
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }
  const writeNotes = async () => {
    setBusy(true)
    try {
      const n = await window.desktop.git.release.notes(repo.id, { version, excludePaths: [...excluded] })
      setNotes(n)
      setEntryOverride(null)
      setMessageOverride(null)
      setAiPreview(null)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const duplicate = changelog?.duplicate === true
  const useChangelog = writeChangelog && entry.trim() !== '' && !duplicate
  const runStep = async (step: ReleaseStep) => {
    const what = {
      changelog: `Scrivo ${[useChangelog && 'CHANGELOG.md', updatePkg && 'la versione in package.json'].filter(Boolean).join(' e ')} e creo un commit «chore(release): ${version}».`,
      tag: `Creo il tag annotato «${version}» sull'ultimo commit.`,
      push: `Pubblico il ramo «${ctx?.branch}» e il tag «${version}» su origin. Dopo, il tag non si sposta più.`,
    }[step]
    const ok = await askConfirm({
      title: STEPS.find((s) => s.id === step)?.label ?? '',
      text: what,
      confirmLabel: 'Esegui',
      danger: step === 'push',
    })
    if (!ok) return
    setBusy(true)
    try {
      const r = await window.desktop.git.release.step(repo.id, {
        step,
        version,
        message,
        changelogEntry: useChangelog ? entry : '',
        updatePackageJson: updatePkg,
      })
      toast('success', r.message)
      setDone((d) => new Set(d).add(step))
      await onChanged()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const canChangelog = (useChangelog || updatePkg) && !versionProblem
  const stepEnabled = (s: ReleaseStep) =>
    !busy &&
    !versionProblem &&
    !done.has(s) &&
    (s === 'changelog'
      ? canChangelog
      : s === 'tag'
        ? !!message.trim() && (done.has('changelog') || !canChangelog)
        : done.has('tag') || !!ctx)

  return (
    <div className="flex flex-col gap-3">
      <div>
        <button type="button" className={btnSecondary} disabled={busy} onClick={() => void prepare()}>
          {ctx ? 'Ricontrolla' : 'Prepara la release'}
        </button>
      </div>
      {!ctx ? (
        <Empty>
          Controllo la repo, trovo l’ultimo tag e suggerisco la versione. Nulla viene creato finché non lo
          confermi.
        </Empty>
      ) : (
        <>
          <ul aria-label="Controlli" className="flex flex-col gap-1 text-sm">
            {ctx.checks.map((c) => (
              <li key={c.id} className={c.ok ? 'text-slate-300' : 'text-amber-300'}>
                {c.ok ? '✓' : '!'} {c.text}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-slate-400 text-xs">
              Versione
              <input
                className={field}
                aria-label="Versione"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
              />
            </label>
            <p className="max-w-md text-slate-400 text-xs">
              {ctx.lastTag ? `Ultimo tag: ${ctx.lastTag}. ` : ''}
              {ctx.suggestion.reason}
            </p>
          </div>
          {versionProblem && version && <p className="text-red-300 text-xs">{versionProblem}</p>}
          {ctx.truncated && (
            <p className="text-amber-300 text-xs">Troppi commit: considero solo i più recenti.</p>
          )}
          <div>
            <button
              type="button"
              className={btnSecondary}
              disabled={busy || repo.aiBlocked || !ctx.commits.length || !!versionProblem}
              onClick={() => void openAiPreview()}
            >
              <Sparkles size={14} className="mr-1 inline" />
              Scrivi le note con l’AI
            </button>
          </div>
          {notes && notes.warnings.length > 0 && (
            <ul className="list-disc pl-5 text-amber-300 text-xs">
              {notes.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          <label className="flex flex-col gap-1 text-slate-400 text-xs">
            Messaggio del tag
            <textarea
              className={`${field} min-h-16 font-mono text-xs`}
              value={message}
              onChange={(e) => setMessageOverride(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-slate-400 text-xs">
            Voce di CHANGELOG
            <textarea
              className={`${field} min-h-32 font-mono text-xs`}
              value={entry}
              onChange={(e) => setEntryOverride(e.target.value)}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={writeChangelog}
              onChange={(e) => setWriteChangelog(e.target.checked)}
            />
            Aggiungi la voce a CHANGELOG.md{changelog && !changelog.exists ? ' (il file verrà creato)' : ''}
          </label>
          {duplicate && (
            <p className="text-amber-300 text-xs">
              CHANGELOG.md ha già una voce per questa versione: non verrà scritta.
            </p>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={updatePkg} onChange={(e) => setUpdatePkg(e.target.checked)} />
            Aggiorna anche la versione in package.json
          </label>
          {useChangelog && (
            <pre
              role="region"
              aria-label="Anteprima di CHANGELOG.md"
              className="max-h-48 overflow-auto border border-slate-800 p-2 font-mono text-emerald-300 text-xs"
            >
              {entry
                .split('\n')
                .map((l) => `+ ${l}`)
                .join('\n')}
            </pre>
          )}
          <ol className="flex flex-col gap-2">
            {STEPS.map((s) => (
              <li key={s.id} className="flex items-center gap-2">
                <button
                  type="button"
                  className={btnPrimary}
                  disabled={!stepEnabled(s.id)}
                  onClick={() => void runStep(s.id)}
                >
                  {s.label}
                </button>
                {done.has(s.id) && <Badge>fatto</Badge>}
              </li>
            ))}
          </ol>
          <p className="text-slate-500 text-xs">
            Ogni passo chiede conferma e puoi fermarti dopo ciascuno: nulla parte da solo.
          </p>
        </>
      )}

      {aiPreview && (
        <Modal title="Cosa viene inviato all’AI" onClose={() => setAiPreview(null)}>
          <div className="flex flex-col gap-2 text-sm">
            <p>
              {aiPreview.commits} messaggi di commit; il diff solo per {aiPreview.withDiff} dove il messaggio
              non basta (circa {aiPreview.tokens} token).
            </p>
            <ul className="max-h-48 overflow-y-auto font-mono text-xs">
              {aiPreview.included.map((f) => (
                <li key={f.path} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label={`Includi ${f.path}`}
                    checked={!excluded.has(f.path)}
                    onChange={(e) =>
                      setExcluded((s) => {
                        const n = new Set(s)
                        if (e.target.checked) n.delete(f.path)
                        else n.add(f.path)
                        return n
                      })
                    }
                  />
                  {f.path}
                </li>
              ))}
            </ul>
            {aiPreview.excluded.length > 0 && (
              <p className="text-slate-500 text-xs">
                Esclusi automaticamente: {aiPreview.excluded.map((e) => e.path).join(', ')}
              </p>
            )}
            {aiPreview.secrets.length > 0 && (
              <p className="text-red-300 text-xs">
                Possibili segreti in {[...new Set(aiPreview.secrets.map((s) => s.path))].join(', ')}:
                escludili per continuare.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className={btnSecondary} onClick={() => setAiPreview(null)}>
                Annulla
              </button>
              <button
                type="button"
                className={btnPrimary}
                disabled={busy || aiPreview.secrets.some((s) => !excluded.has(s.path))}
                onClick={() => void writeNotes()}
              >
                Invia e scrivi le note
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
