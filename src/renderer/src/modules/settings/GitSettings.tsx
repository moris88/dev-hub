import type { GitRepo, GitSettings } from '@shared/git'
import { useAtom } from 'jotai'
import { FolderOpen, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { btnSecondary, iconBtn, SectionTitle, useToast } from '../../components/ui'
import { settingsAtom } from '../../store/atoms'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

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
            className="w-full max-w-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100 text-sm"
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
              <li key={repo.id} className="px-3 py-2">
                <label className="flex items-center gap-3 text-sm">
                  <input type="checkbox" checked={repo.aiBlocked} onChange={() => void toggleBlock(repo)} />
                  <span className="font-medium">{repo.name}</span>
                  <span className="truncate text-slate-500 text-xs">{repo.path}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
