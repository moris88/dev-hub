import { type TagInfo, validateTagName } from '@shared/git-release'
import type { GithubRelease } from '@shared/github'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, btnSecondary, field, Modal, useToast } from '../../components/ui'
import { cleanError } from './HistoryTab'
import { SuggestButtons, useTagSuggest } from './NewTagModal'

/**
 * Crea o modifica una release GitHub. Il tag può essere uno esistente oppure nuovo: in quel caso lo crea
 * l'app (annotato, su HEAD) con nome scritto a mano o suggerito dai commit / dall'AI, lo pubblica e poi crea
 * la release. Un tag solo locale viene pubblicato prima, così la release punta al commit giusto.
 */
export function ReleaseForm({
  repoId,
  aiBlocked,
  release,
  tags,
  initialTag,
  onClose,
  onSaved,
}: {
  repoId: string
  aiBlocked: boolean
  release: GithubRelease | null
  tags: TagInfo[]
  initialTag?: string
  onClose: () => void
  onSaved: () => void | Promise<void>
}) {
  const toast = useToast()
  const suggest = useTagSuggest(repoId, aiBlocked)
  const editing = release !== null
  const [mode, setMode] = useState<'existing' | 'new'>(
    editing || initialTag || tags.length ? 'existing' : 'new',
  )
  const [tag, setTag] = useState(release?.tag ?? initialTag ?? tags[0]?.name ?? '')
  const [newName, setNewName] = useState('')
  const [newMessage, setNewMessage] = useState('')
  const [previous, setPrevious] = useState('')
  const [name, setName] = useState(release?.name ?? '')
  const [body, setBody] = useState(release?.body ?? '')
  const [draft, setDraft] = useState(release?.draft ?? false)
  const [pre, setPre] = useState(release?.prerelease ?? false)
  const [busy, setBusy] = useState('')

  const creating = mode === 'new' && !editing
  const effectiveTag = creating ? newName.trim() : tag.trim()
  const knownTag = tags.find((t) => t.name === effectiveTag)
  const newProblem =
    creating && newName
      ? (validateTagName(newName) ??
        (knownTag ? 'Questo tag esiste già: sceglilo tra quelli esistenti.' : null))
      : null
  const localOnly = !editing && !creating && knownTag?.pushed === false

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(what)
    try {
      await fn()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy('')
    }
  }

  const applySuggestion = (v: { version: string; message: string } | null) => {
    if (!v) return
    setNewName(v.version)
    setNewMessage(v.message)
    if (!name.trim()) setName(v.version)
  }

  const generate = () =>
    run('gen', async () => {
      // Per un tag non ancora creato GitHub ha bisogno del commit di partenza: uso il ramo corrente,
      // che deve essere pubblicato e allineato perché il tag nascerà su HEAD.
      let target = ''
      if (creating) {
        const s = await window.desktop.git.status(repoId)
        if (!s.branch || !s.upstream) throw new Error('Pubblica prima il ramo corrente per generare le note.')
        if (s.ahead > 0)
          throw new Error('Il ramo ha commit non pubblicati: fai push prima di generare le note.')
        target = s.branch
      }
      const r = await window.desktop.git.github.releases.generateNotes(repoId, {
        tag: effectiveTag,
        previousTag: previous,
        target,
      })
      setBody(r.body)
      if (!name.trim()) setName(r.name)
    })

  const rewrite = () =>
    run('ai', async () => {
      setBody(await window.desktop.git.github.releases.rewrite(repoId, name || effectiveTag, body))
    })

  const save = () =>
    run('save', async () => {
      if (release) {
        await window.desktop.git.github.releases.update(repoId, {
          id: release.id,
          name,
          body,
          draft,
          prerelease: pre,
        })
        toast('success', 'Release aggiornata.')
        return void (await onSaved())
      }
      if (creating) {
        const r = await window.desktop.git.release.createTag(repoId, {
          name: effectiveTag,
          commit: 'HEAD',
          message: newMessage.trim() || name.trim() || effectiveTag,
        })
        for (const w of r.warnings) toast('info', w)
        await window.desktop.git.release.pushTag(repoId, effectiveTag)
      } else if (knownTag && knownTag.pushed !== true) {
        await window.desktop.git.release.pushTag(repoId, effectiveTag)
      }
      try {
        await window.desktop.git.github.releases.create(repoId, {
          tag: effectiveTag,
          name,
          body,
          target: '',
          draft,
          prerelease: pre,
        })
      } catch (e) {
        throw new Error(
          `${creating || localOnly ? `Il tag «${effectiveTag}» è stato pubblicato, ma la release no: ` : ''}${cleanError(e)}`,
        )
      }
      toast('success', creating ? `Tag «${effectiveTag}» e release creati.` : 'Release creata.')
      await onSaved()
    })

  return (
    <Modal title={release ? `Modifica ${release.tag}` : 'Nuova release GitHub'} onClose={onClose}>
      <div className="flex flex-col gap-3 text-sm">
        {!editing && (
          <div role="group" aria-label="Tag della release" className="flex gap-1">
            <button
              type="button"
              aria-pressed={mode === 'existing'}
              className={mode === 'existing' ? btnPrimary : btnSecondary}
              disabled={tags.length === 0}
              onClick={() => setMode('existing')}
            >
              Tag esistente
            </button>
            <button
              type="button"
              aria-pressed={mode === 'new'}
              className={mode === 'new' ? btnPrimary : btnSecondary}
              onClick={() => setMode('new')}
            >
              Crea un nuovo tag
            </button>
          </div>
        )}
        {creating ? (
          <div className="flex flex-col gap-2 border border-slate-800 p-3">
            <p className="text-slate-400 text-xs">
              Creo un tag annotato sull'ultimo commit, lo pubblico su origin e poi creo la release. Il nome lo
              scrivi tu o lo suggerisco io.
            </p>
            <SuggestButtons
              busy={suggest.busy}
              aiBlocked={aiBlocked}
              onCommits={() => void suggest.fromCommits().then(applySuggestion)}
              onAi={() => void suggest.fromAi().then(applySuggestion)}
            />
            {suggest.reason && <p className="text-slate-400 text-xs">{suggest.reason}</p>}
            <label className="flex flex-col gap-1">
              Nome del nuovo tag
              <input
                className={field}
                aria-label="Nome del nuovo tag"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="v1.2.0"
              />
            </label>
            {newProblem && <p className="text-red-300 text-xs">{newProblem}</p>}
            <label className="flex flex-col gap-1">
              Messaggio del tag
              <input
                className={field}
                aria-label="Messaggio del nuovo tag"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Se vuoto uso il titolo della release"
              />
            </label>
          </div>
        ) : (
          <label className="flex flex-col gap-1">
            Tag
            <select
              className={field}
              aria-label="Tag"
              value={tag}
              disabled={editing}
              onChange={(e) => setTag(e.target.value)}
            >
              {editing && !tags.some((t) => t.name === tag) && <option value={tag}>{tag}</option>}
              {tags.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name}
                  {t.pushed === false ? ' (solo locale)' : ''}
                </option>
              ))}
            </select>
            {localOnly && (
              <span className="text-amber-300 text-xs">
                Questo tag è solo locale: lo pubblico su origin prima di creare la release.
              </span>
            )}
          </label>
        )}
        <label className="flex flex-col gap-1">
          Titolo
          <input
            className={field}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={effectiveTag}
          />
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">
            Note dal tag precedente
            <select className={field} value={previous} onChange={(e) => setPrevious(e.target.value)}>
              <option value="">Ultima release</option>
              {tags
                .filter((t) => t.name !== effectiveTag)
                .map((t) => (
                  <option key={t.name} value={t.name}>
                    {t.name}
                  </option>
                ))}
            </select>
          </label>
          <button
            type="button"
            className={btnSecondary}
            disabled={!!busy || !effectiveTag || !!newProblem}
            onClick={() => void generate()}
          >
            {busy === 'gen' ? 'Genero…' : 'Genera con GitHub'}
          </button>
          <button
            type="button"
            className={btnSecondary}
            disabled={!!busy || !body.trim() || aiBlocked}
            onClick={() => void rewrite()}
          >
            <Sparkles size={14} /> {busy === 'ai' ? 'Riscrivo…' : 'Riscrivi con AI'}
          </button>
        </div>
        <label className="flex flex-col gap-1">
          Note
          <textarea
            className={`${field} min-h-48 font-mono`}
            aria-label="Note della release"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <div className="flex gap-4">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} /> Bozza
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={pre} onChange={(e) => setPre(e.target.checked)} /> Pre-release
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={!!busy || !effectiveTag || !!newProblem || (editing && !name.trim())}
            onClick={() => void save()}
          >
            {busy === 'save'
              ? 'Salvo…'
              : release
                ? 'Salva'
                : creating
                  ? 'Crea tag e release'
                  : 'Crea release'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
