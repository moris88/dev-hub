import { type GitRepo, type GitSettings, MAX_COMMIT_INSTRUCTIONS, normalizeGlobs } from '@shared/git'
import type { GithubTokenStatus } from '@shared/github'
import { useAtom } from 'jotai'
import { FolderOpen, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { btnPrimary, btnSecondary, field, iconBtn, SectionTitle, useToast } from '../../components/ui'
import { settingsAtom } from '../../store/atoms'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/** Token personale di GitHub: verificato con GitHub e salvato cifrato fuori dalla cartella dati. */
function GithubTokenSection() {
  const toast = useToast()
  const [status, setStatus] = useState<GithubTokenStatus | null>(null)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    window.desktop.git.github.token
      .status()
      .then(setStatus)
      .catch(() => undefined)
  }, [])

  const save = async () => {
    setBusy(true)
    try {
      const next = await window.desktop.git.github.token.save(token)
      setStatus(next)
      setToken('')
      toast('success', `GitHub collegato come ${next.login ?? 'utente'}.`)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const clear = async () => {
    try {
      setStatus(await window.desktop.git.github.token.clear())
      toast('info', 'Token rimosso.')
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  return (
    <section className="space-y-3" aria-label="GitHub">
      <SectionTitle>GitHub</SectionTitle>
      <p className="text-slate-400 text-sm">
        Per pull request e issue serve un token personale (fine-grained): Pull requests e Issues in lettura e
        scrittura, Contents e Metadata in lettura. Lo stesso token serve a fetch, pull e push verso github.com
        quando la repo usa un indirizzo https: per il push dai a Contents anche la scrittura. Viene verificato
        con GitHub e salvato cifrato dal sistema (DPAPI su Windows, portachiavi di sistema su Linux), fuori
        dalla cartella dati e dai backup; non arriva mai alle pagine dell’app. Si crea su{' '}
        <a
          href="https://github.com/settings/personal-access-tokens/new"
          target="_blank"
          rel="noreferrer"
          className="text-emerald-400 underline"
        >
          github.com
        </a>
        .
      </p>
      {status && !status.available && (
        <p role="alert" className="text-amber-300 text-sm">
          La cifratura di sistema non è disponibile su questo computer: per sicurezza il token non può essere
          salvato.
        </p>
      )}
      {status?.configured ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-emerald-300">Collegato{status.login ? ` come ${status.login}` : ''}</span>
          <button type="button" className={btnSecondary} onClick={() => void clear()}>
            Rimuovi il token
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 text-slate-300 text-xs">
            Token di GitHub
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              className={`${field} mt-1`}
              placeholder="github_pat_…"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </label>
          <button
            type="button"
            className={btnPrimary}
            disabled={busy || !token.trim() || status?.available === false}
            onClick={() => void save()}
          >
            {busy ? 'Verifico…' : 'Verifica e salva'}
          </button>
        </div>
      )}
    </section>
  )
}

/** Note per l'AI e file da non inviarle, per una repo (salvati quando si esce dal campo). */
function RepoAiDetails({
  repo,
  onSave,
  onClearSecrets,
}: {
  repo: GitRepo
  onSave: (repo: GitRepo) => Promise<void>
  onClearSecrets: (id: string) => Promise<void>
}) {
  const [instructions, setInstructions] = useState(repo.commitInstructions)
  const [excludes, setExcludes] = useState(repo.aiExclude.join('\n'))
  const commit = () => {
    const list = excludes.split('\n')
    const next = normalizeGlobs(list)
    if (instructions.trim() === repo.commitInstructions && next.join('\n') === repo.aiExclude.join('\n'))
      return
    void onSave({ ...repo, commitInstructions: instructions, aiExclude: next })
  }
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-slate-400 text-xs">Istruzioni e file esclusi per l’AI</summary>
      <div className="mt-2 grid gap-3 md:grid-cols-2">
        <label className="block text-slate-300 text-xs">
          Note per i messaggi di commit
          <textarea
            rows={3}
            maxLength={MAX_COMMIT_INSTRUCTIONS}
            className="mt-1 w-full border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 text-sm"
            placeholder="es. ambiti ammessi: ui, api, db; il ticket (ABC-123) nel corpo"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            onBlur={commit}
          />
        </label>
        <label className="block text-slate-300 text-xs">
          Non inviare mai all’AI (un glob per riga)
          <textarea
            rows={3}
            className="mt-1 w-full border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100 text-sm"
            placeholder={'src/generated/**\n*.sql'}
            spellCheck={false}
            value={excludes}
            onChange={(e) => setExcludes(e.target.value)}
            onBlur={commit}
          />
        </label>
      </div>
      <p className="mt-1 text-slate-500 text-xs">
        Sempre esclusi: .env, chiavi, lockfile, file generati e binari.
      </p>
      {repo.secretAllow.length > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-slate-400 text-xs">
          Righe segnate come falsi positivi dei segreti: {repo.secretAllow.length}
          <button type="button" className={btnSecondary} onClick={() => void onClearSecrets(repo.id)}>
            Torna a segnalarle
          </button>
        </p>
      )}
    </details>
  )
}

/** Impostazioni → Git: lingua e verifica dei messaggi di commit, repo da non mostrare mai all'AI. */
export function GitSettingsPanel() {
  const toast = useToast()
  const [settings, setSettings] = useAtom(settingsAtom)
  const [repos, setRepos] = useState<GitRepo[]>([])

  const loadRepos = useCallback(async () => {
    try {
      setRepos(await window.desktop.git.repos.list())
    } catch {
      setRepos([])
    }
  }, [])
  useEffect(() => {
    void loadRepos()
  }, [loadRepos])

  const save = async (git: GitSettings) => {
    try {
      setSettings(await window.desktop.data.saveSettings({ git }))
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const clearSecrets = async (id: string) => {
    try {
      await window.desktop.git.repos.clearAllowedSecrets(id)
      await loadRepos()
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const saveRepo = async (repo: GitRepo) => {
    try {
      await window.desktop.git.repos.update(repo)
      await loadRepos()
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const toggleBlock = async (repo: GitRepo) => {
    try {
      await window.desktop.git.repos.update({ ...repo, aiBlocked: !repo.aiBlocked })
      await loadRepos()
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  return (
    <>
      <section className="space-y-3" aria-label="Clonazione">
        <SectionTitle>Clonazione</SectionTitle>
        <p className="text-slate-400 text-sm">
          Cartella in cui «Clona» crea le nuove repo: se la imposti, non ti viene chiesta ogni volta (la puoi
          sempre cambiare nella finestra di clonazione).
        </p>
        <div className="flex items-center gap-2">
          <input
            aria-label="Cartella predefinita per i cloni"
            readOnly
            className="w-full border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100 text-sm"
            placeholder="Nessuna: la scelgo ogni volta"
            value={settings.git.cloneDir}
          />
          <button
            type="button"
            className={btnSecondary}
            onClick={() =>
              void window.desktop.archive.pickFolder('Cartella predefinita per i cloni').then((dir) => {
                if (dir) void save({ ...settings.git, cloneDir: dir })
              })
            }
          >
            <FolderOpen size={14} /> Scegli…
          </button>
          {settings.git.cloneDir && (
            <button
              type="button"
              className={iconBtn}
              title="Togli la cartella predefinita"
              aria-label="Togli la cartella predefinita"
              onClick={() => void save({ ...settings.git, cloneDir: '' })}
            >
              <X size={15} />
            </button>
          )}
        </div>
      </section>
      <section className="space-y-3" aria-label="Messaggi di commit">
        <SectionTitle>Messaggi di commit</SectionTitle>
        <label className="flex items-center gap-3 text-slate-300 text-sm">
          Lingua predefinita dei messaggi proposti
          <select
            aria-label="Lingua dei messaggi di commit"
            className="border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
            value={settings.git.commitLanguage}
            onChange={(e) => void save({ ...settings.git, commitLanguage: e.target.value as 'it' | 'en' })}
          >
            <option value="it">Italiano</option>
            <option value="en">Inglese</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-slate-300 text-sm">
          <input
            type="checkbox"
            checked={settings.git.verifyConventional}
            onChange={(e) => void save({ ...settings.git, verifyConventional: e.target.checked })}
          />
          Verifica che i messaggi seguano le Conventional Commits
        </label>
        <p className="text-slate-500 text-xs">
          Con la verifica attiva il commit viene rifiutato se la prima riga non è «tipo(ambito): descrizione».
        </p>
      </section>
      <GithubTokenSection />
      <section className="space-y-3" aria-label="Privacy delle repo">
        <SectionTitle>Repo non inviate all'AI</SectionTitle>
        <p className="text-slate-400 text-sm">
          Per i progetti dei clienti: se spunti una repo, nessun suo dato (diff, messaggi, codice) verrà mai
          inviato all'AI dalle funzioni della sezione Git.
        </p>
        {repos.length === 0 ? (
          <p className="text-slate-500 text-sm">Nessuna repo salvata: aggiungile dalla sezione Git.</p>
        ) : (
          <ul className="divide-y divide-slate-800 border border-slate-800">
            {repos.map((repo) => (
              <li key={repo.id} className="space-y-2 px-3 py-2">
                <label className="flex items-center gap-3 text-sm">
                  <input type="checkbox" checked={repo.aiBlocked} onChange={() => void toggleBlock(repo)} />
                  <span className="font-medium">{repo.name}</span>
                  <span className="truncate text-slate-500 text-xs">{repo.path}</span>
                </label>
                {!repo.aiBlocked && (
                  <RepoAiDetails repo={repo} onSave={saveRepo} onClearSecrets={clearSecrets} />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
