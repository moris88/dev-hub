import type { GitRepo } from '@shared/git'
import type { TagInfo } from '@shared/git-release'
import type { GithubRelease } from '@shared/github'
import { ExternalLink, Pencil, Plus, Tag as TagIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { askConfirm, Badge, btnDanger, btnPrimary, btnSecondary, Empty, useToast } from '../../components/ui'
import { cleanError } from './HistoryTab'
import { NewTagModal } from './NewTagModal'
import { ReleaseForm } from './ReleaseForm'

const MAX_RELEASE_PAGES = 3

const formatDate = (iso: string | null | undefined) => {
  const d = new Date(iso ?? '')
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('it-IT')
}

interface Row {
  name: string
  tag: TagInfo | null
  release: GithubRelease | null
}

/** Unisce tag locali e release GitHub per nome del tag: una riga per versione. */
export function mergeRows(tags: TagInfo[], releases: GithubRelease[]): Row[] {
  const rows = new Map<string, Row>()
  for (const t of tags) rows.set(t.name, { name: t.name, tag: t, release: null })
  for (const r of releases) {
    const row = rows.get(r.tag)
    if (row) row.release = r
    else rows.set(r.tag, { name: r.tag, tag: null, release: r })
  }
  return [...rows.values()]
}

/**
 * Un'unica lista «Tag e release»: per ogni versione si vede se il tag è solo locale o pubblicato (verificato
 * all'apertura) e se esiste la release su GitHub, con le azioni giuste accanto. La parte GitHub è opzionale:
 * senza remote GitHub o senza token resta solo la gestione dei tag.
 */
export function TagsAndReleases({
  repo,
  onChanged,
}: {
  repo: GitRepo
  onChanged: () => void | Promise<void>
}) {
  const toast = useToast()
  const [tags, setTags] = useState<TagInfo[] | null>(null)
  const [verified, setVerified] = useState(true)
  const [releases, setReleases] = useState<GithubRelease[]>([])
  const [gh, setGh] = useState<'loading' | 'ok' | string>('loading')
  const [busy, setBusy] = useState(false)
  const [newTag, setNewTag] = useState(false)
  const [form, setForm] = useState<{ release: GithubRelease | null; tag?: string } | null>(null)

  const loadReleases = useCallback(async () => {
    try {
      const s = await window.desktop.git.github.state(repo.id)
      if (!s.remote) return setGh('Il remote «origin» non è su GitHub.com: qui gestisci solo i tag.')
      if (!s.token.configured)
        return setGh('Per vedere e creare le release collega GitHub in Impostazioni → Git (token personale).')
      const all: GithubRelease[] = []
      for (let p = 1; p <= MAX_RELEASE_PAGES; p++) {
        const r = await window.desktop.git.github.releases.list(repo.id, p)
        all.push(...r.items)
        if (!r.hasMore) break
      }
      setReleases(all)
      setGh('ok')
    } catch (e) {
      setGh(`Release GitHub non disponibili: ${cleanError(e)}`)
    }
  }, [repo.id])

  const load = useCallback(async () => {
    setBusy(true)
    try {
      let list: TagInfo[]
      try {
        list = await window.desktop.git.release.tags(repo.id, true)
        setVerified(list.every((t) => t.pushed !== null))
      } catch {
        list = await window.desktop.git.release.tags(repo.id, false)
        setVerified(false)
      }
      setTags(list)
      await loadReleases()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }, [repo.id, loadReleases, toast])

  useEffect(() => {
    void load()
  }, [load])

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true)
    try {
      await fn()
      toast('success', ok)
      await load()
      await onChanged()
    } catch (e) {
      toast('error', cleanError(e))
      setBusy(false)
    }
  }

  const removeTag = async (t: TagInfo, remote: boolean) => {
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

  const removeRelease = async (r: GithubRelease) => {
    const ok = await askConfirm({
      title: 'Elimina la release',
      text: `Eliminare la release «${r.name || r.tag}» da GitHub? Il tag ${r.tag} resta nella repo.`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (ok) await act(() => window.desktop.git.github.releases.remove(repo.id, r.id), 'Release eliminata.')
  }

  const publishDraft = (r: GithubRelease) =>
    act(
      () =>
        window.desktop.git.github.releases.update(repo.id, {
          id: r.id,
          name: r.name || r.tag,
          body: r.body,
          draft: false,
          prerelease: r.prerelease,
        }),
      `Release ${r.tag} pubblicata.`,
    )

  const rows = tags ? mergeRows(tags, gh === 'ok' ? releases : []) : null
  const ghOk = gh === 'ok'
  const localOnly = tags?.filter((t) => t.pushed === false) ?? []

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btnPrimary} disabled={busy} onClick={() => setNewTag(true)}>
          <TagIcon size={14} /> Nuovo tag
        </button>
        {ghOk && (
          <button
            type="button"
            className={btnPrimary}
            disabled={busy}
            onClick={() => setForm({ release: null })}
          >
            <Plus size={14} /> Nuova release GitHub
          </button>
        )}
        {localOnly.length > 1 && (
          <button
            type="button"
            className={btnSecondary}
            disabled={busy}
            onClick={() =>
              void act(() => window.desktop.git.release.pushTag(repo.id, null), 'Tag pubblicati.')
            }
          >
            Pubblica tutti i tag locali ({localOnly.length})
          </button>
        )}
        <button type="button" className={btnSecondary} disabled={busy} onClick={() => void load()}>
          Aggiorna
        </button>
      </div>
      {!verified && tags && (
        <p className="text-amber-300 text-xs">
          Non riesco a leggere origin: lo stato «pubblicato» dei tag non è verificato.
        </p>
      )}
      {gh !== 'ok' && gh !== 'loading' && <p className="text-slate-500 text-xs">{gh}</p>}
      {rows && rows.length === 0 && <Empty>Questa repo non ha ancora tag né release.</Empty>}
      {!rows && <p className="text-slate-500 text-sm">Carico i tag…</p>}
      <ul aria-label="Tag e release" className="flex flex-col gap-2">
        {rows?.map(({ name, tag: t, release: r }) => (
          <li key={name} className="flex flex-col gap-2 rounded-lg border border-slate-800 p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium font-mono">{name}</span>
              {t && <Badge>{t.kind === 'annotated' ? 'annotato' : 'leggero'}</Badge>}
              {t?.pushed === true && <Badge>tag su origin</Badge>}
              {t?.pushed === false && <Badge>solo locale</Badge>}
              {t && t.pushed === null && <Badge>non verificato</Badge>}
              {!t && <Badge>solo su origin</Badge>}
              {r && !r.draft && <Badge>release GitHub</Badge>}
              {r?.draft && <Badge>bozza release</Badge>}
              {r?.prerelease && <Badge>pre-release</Badge>}
              {t && (
                <>
                  <code className="font-mono text-slate-500 text-xs">{t.shortCommit}</code>
                  <span className="text-slate-500 text-xs">{formatDate(t.date)}</span>
                </>
              )}
            </div>
            {(t?.subject || r?.name) && <p className="truncate text-slate-400">{r?.name || t?.subject}</p>}
            {r?.body && <p className="line-clamp-2 whitespace-pre-wrap text-slate-500 text-xs">{r.body}</p>}
            <div className="flex flex-wrap gap-2">
              {t?.pushed === false && (
                <button
                  type="button"
                  className={btnSecondary}
                  disabled={busy}
                  aria-label={`Pubblica ${name}`}
                  onClick={() =>
                    void act(
                      () => window.desktop.git.release.pushTag(repo.id, name),
                      `Tag «${name}» pubblicato.`,
                    )
                  }
                >
                  Pubblica tag
                </button>
              )}
              {ghOk && !r && t && (
                <button
                  type="button"
                  className={btnSecondary}
                  disabled={busy}
                  aria-label={`Crea release per ${name}`}
                  onClick={() => setForm({ release: null, tag: name })}
                >
                  Crea release
                </button>
              )}
              {r && (
                <>
                  <button
                    type="button"
                    className={btnSecondary}
                    onClick={() =>
                      void window.desktop.git.github.open(r.url).catch((e) => toast('error', cleanError(e)))
                    }
                  >
                    <ExternalLink size={14} /> Apri su GitHub
                  </button>
                  <button
                    type="button"
                    className={btnSecondary}
                    disabled={busy}
                    aria-label={`Modifica release ${name}`}
                    onClick={() => setForm({ release: r })}
                  >
                    <Pencil size={14} /> Modifica release
                  </button>
                  {r.draft && (
                    <button
                      type="button"
                      className={btnSecondary}
                      disabled={busy}
                      onClick={() => void publishDraft(r)}
                    >
                      Pubblica release
                    </button>
                  )}
                  <button
                    type="button"
                    className={btnDanger}
                    disabled={busy}
                    aria-label={`Elimina release ${name}`}
                    onClick={() => void removeRelease(r)}
                  >
                    Elimina release
                  </button>
                </>
              )}
              {t && (
                <button
                  type="button"
                  className={btnDanger}
                  disabled={busy}
                  aria-label={`Elimina ${name}`}
                  onClick={() => void removeTag(t, false)}
                >
                  Elimina tag
                </button>
              )}
              {t?.pushed === true && (
                <button
                  type="button"
                  className={btnDanger}
                  disabled={busy}
                  aria-label={`Elimina ${name} dal remoto`}
                  onClick={() => void removeTag(t, true)}
                >
                  Tag dal remoto
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {newTag && (
        <NewTagModal
          repoId={repo.id}
          aiBlocked={repo.aiBlocked}
          onClose={() => setNewTag(false)}
          onCreated={async () => {
            await load()
            await onChanged()
          }}
        />
      )}
      {form && (
        <ReleaseForm
          repoId={repo.id}
          aiBlocked={repo.aiBlocked}
          release={form.release}
          tags={tags ?? []}
          initialTag={form.tag}
          onClose={() => setForm(null)}
          onSaved={async () => {
            setForm(null)
            await load()
            await onChanged()
          }}
        />
      )}
    </div>
  )
}
