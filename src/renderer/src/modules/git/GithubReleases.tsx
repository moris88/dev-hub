import type { TagInfo } from '@shared/git-release'
import type { GithubRelease } from '@shared/github'
import { ExternalLink, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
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
import { cleanError } from './HistoryTab'

const formatDate = (iso: string | null) => {
  const d = new Date(iso ?? '')
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('it-IT')
}

/** Release pubblicate su GitHub: elenco, creazione, modifica, pubblicazione delle bozze, eliminazione. */
export function GithubReleases({ repoId }: { repoId: string }) {
  const toast = useToast()
  const [items, setItems] = useState<GithubRelease[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [tags, setTags] = useState<TagInfo[]>([])
  const [editing, setEditing] = useState<GithubRelease | 'new' | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(
    async (p: number) => {
      try {
        const r = await window.desktop.git.github.releases.list(repoId, p)
        setItems((old) => (p === 1 ? r.items : [...(old ?? []), ...r.items]))
        setHasMore(r.hasMore)
        setPage(p)
        setError('')
      } catch (e) {
        setError(cleanError(e))
      }
    },
    [repoId],
  )

  useEffect(() => {
    setItems(null)
    void load(1)
    window.desktop.git.release
      .tags(repoId, false)
      .then(setTags)
      .catch(() => setTags([]))
  }, [repoId, load])

  const publish = async (r: GithubRelease) => {
    setBusy(true)
    try {
      await window.desktop.git.github.releases.update(repoId, {
        id: r.id,
        name: r.name || r.tag,
        body: r.body,
        draft: false,
        prerelease: r.prerelease,
      })
      toast('success', `Release ${r.tag} pubblicata.`)
      await load(1)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (r: GithubRelease) => {
    const ok = await askConfirm({
      title: 'Elimina la release',
      text: `Eliminare la release «${r.name || r.tag}» da GitHub? Il tag ${r.tag} resta nella repo.`,
      confirmLabel: 'Elimina',
    })
    if (!ok) return
    setBusy(true)
    try {
      await window.desktop.git.github.releases.remove(repoId, r.id)
      toast('success', 'Release eliminata.')
      await load(1)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-sm">Release su GitHub</h3>
        <button type="button" className={btnPrimary} onClick={() => setEditing('new')}>
          <Plus size={14} /> Nuova release GitHub
        </button>
      </div>
      {error && (
        <p role="alert" className="text-red-300 text-sm">
          {error}
        </p>
      )}
      {items && items.length === 0 && !error && <Empty>Nessuna release su GitHub.</Empty>}
      {!items && !error && <p className="text-slate-500 text-sm">Carico le release…</p>}
      <ul className="flex flex-col gap-2">
        {items?.map((r) => (
          <li key={r.id} className="rounded-lg border border-slate-800 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{r.name || r.tag}</span>
              <Badge>{r.tag}</Badge>
              {r.draft && <Badge>Bozza</Badge>}
              {r.prerelease && <Badge>Pre-release</Badge>}
              <span className="text-slate-500 text-xs">
                {r.author} · {formatDate(r.publishedAt ?? r.createdAt)}
              </span>
            </div>
            {r.body && (
              <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-slate-400 text-xs">{r.body}</p>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                className={btnSecondary}
                onClick={() =>
                  void window.desktop.git.github.open(r.url).catch((e) => toast('error', cleanError(e)))
                }
              >
                <ExternalLink size={14} /> Apri su GitHub
              </button>
              <button type="button" className={btnSecondary} disabled={busy} onClick={() => setEditing(r)}>
                <Pencil size={14} /> Modifica
              </button>
              {r.draft && (
                <button
                  type="button"
                  className={btnSecondary}
                  disabled={busy}
                  onClick={() => void publish(r)}
                >
                  Pubblica
                </button>
              )}
              <button type="button" className={btnDanger} disabled={busy} onClick={() => void remove(r)}>
                <Trash2 size={14} /> Elimina
              </button>
            </div>
          </li>
        ))}
      </ul>
      {hasMore && (
        <button type="button" className={btnSecondary} onClick={() => void load(page + 1)}>
          Carica altre
        </button>
      )}
      {editing && (
        <ReleaseForm
          repoId={repoId}
          release={editing === 'new' ? null : editing}
          tags={tags}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            await load(1)
          }}
        />
      )}
    </div>
  )
}

function ReleaseForm({
  repoId,
  release,
  tags,
  onClose,
  onSaved,
}: {
  repoId: string
  release: GithubRelease | null
  tags: TagInfo[]
  onClose: () => void
  onSaved: () => void | Promise<void>
}) {
  const toast = useToast()
  const [tag, setTag] = useState(release?.tag ?? tags[0]?.name ?? '')
  const [previous, setPrevious] = useState('')
  const [name, setName] = useState(release?.name ?? '')
  const [body, setBody] = useState(release?.body ?? '')
  const [draft, setDraft] = useState(release?.draft ?? false)
  const [pre, setPre] = useState(release?.prerelease ?? false)
  const [busy, setBusy] = useState('')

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

  const generate = () =>
    run('gen', async () => {
      const r = await window.desktop.git.github.releases.generateNotes(repoId, {
        tag,
        previousTag: previous,
        target: '',
      })
      setBody(r.body)
      if (!name.trim()) setName(r.name)
    })

  const rewrite = () =>
    run('ai', async () => {
      setBody(await window.desktop.git.github.releases.rewrite(repoId, name || tag, body))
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
      } else {
        await window.desktop.git.github.releases.create(repoId, {
          tag,
          name,
          body,
          target: '',
          draft,
          prerelease: pre,
        })
      }
      toast('success', release ? 'Release aggiornata.' : 'Release creata.')
      await onSaved()
    })

  return (
    <Modal title={release ? `Modifica ${release.tag}` : 'Nuova release GitHub'} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Tag
          <input
            className={field}
            list="gh-release-tags"
            value={tag}
            disabled={!!release}
            onChange={(e) => setTag(e.target.value)}
            placeholder="v1.2.0"
          />
          <datalist id="gh-release-tags">
            {tags.map((t) => (
              <option key={t.name} value={t.name} />
            ))}
          </datalist>
          {!release && (
            <span className="text-slate-500 text-xs">
              Se il tag non esiste su GitHub viene creato dal ramo predefinito.
            </span>
          )}
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Titolo
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder={tag} />
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm">
            Note dal tag precedente
            <select className={field} value={previous} onChange={(e) => setPrevious(e.target.value)}>
              <option value="">Ultima release</option>
              {tags
                .filter((t) => t.name !== tag)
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
            disabled={!!busy || !tag.trim()}
            onClick={() => void generate()}
          >
            {busy === 'gen' ? 'Genero…' : 'Genera con GitHub'}
          </button>
          <button
            type="button"
            className={btnSecondary}
            disabled={!!busy || !body.trim()}
            onClick={() => void rewrite()}
          >
            <Sparkles size={14} /> {busy === 'ai' ? 'Riscrivo…' : 'Riscrivi con AI'}
          </button>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          Note
          <textarea
            className={`${field} min-h-48 font-mono`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <div className="flex gap-4 text-sm">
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
            disabled={!!busy || !tag.trim() || (!!release && !name.trim())}
            onClick={() => void save()}
          >
            {busy === 'save' ? 'Salvo…' : release ? 'Salva' : 'Crea release'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
