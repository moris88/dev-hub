import { type GitRepo, type InitRequest, validateFolderName, validateInitRequest } from '@shared/git'
import {
  DEFAULT_SCAFFOLD,
  PACKAGE_MANAGERS,
  type PackageManager,
  SCAFFOLD_LINTERS,
  SCAFFOLD_TEMPLATES,
  type ScaffoldOptions,
} from '@shared/git-scaffold'
import { validateGithubRepoName } from '@shared/github-create'
import { FolderOpen } from 'lucide-react'
import { useEffect, useState } from 'react'
import { btnPrimary, btnSecondary, field, Modal, useToast } from '../../components/ui'
import { GithubRepoFields, GithubTokenHint, useGithubLogin } from './GithubCreate'
import { cleanError } from './HistoryTab'
import { useHookOutput } from './HookOutput'

/** Ultima riga dell'output del gestore di pacchetti. */
const lastLine = (text = '') =>
  text
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .pop() ?? ''

const TOOLS: { key: 'tailwind' | 'vitest' | 'commitlint' | 'secretlint' | 'husky'; label: string }[] = [
  { key: 'tailwind', label: 'Tailwind CSS' },
  { key: 'vitest', label: 'Vitest' },
  { key: 'commitlint', label: 'commitlint (Conventional Commits)' },
  { key: 'secretlint', label: 'secretlint' },
  { key: 'husky', label: 'husky (hook commit-msg e pre-commit)' },
]

/** Crea una cartella nuova con `git init` e le impostazioni iniziali (autore e origin valgono solo per questa repo). */
export function InitModal({
  defaultDir,
  onClose,
  onCreated,
}: {
  defaultDir: string
  onClose: () => void
  onCreated: (repo: GitRepo) => void | Promise<void>
}) {
  const toast = useToast()
  const { live, begin } = useHookOutput()
  const [useScaffold, setUseScaffold] = useState(false)
  const [scaffold, setScaffold] = useState<ScaffoldOptions>(DEFAULT_SCAFFOLD)
  const [parentDir, setParentDir] = useState(defaultDir)
  const [name, setName] = useState('')
  const [branch, setBranch] = useState('main')
  const [userName, setUserName] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [remoteUrl, setRemoteUrl] = useState('')
  const login = useGithubLogin()
  const [publish, setPublish] = useState(false)
  const [ghExtra, setGhExtra] = useState({ description: '', private: true })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // propone nome ed email globali di git, se ci sono
  useEffect(() => {
    let live = true
    window.desktop.git.repos
      .globalIdentity()
      .then((g) => {
        if (!live) return
        setUserName((v) => v || g.name)
        setUserEmail((v) => v || g.email)
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [])

  const request: InitRequest = {
    parentDir,
    name,
    branch,
    userName,
    userEmail,
    remoteUrl: publish ? '' : remoteUrl,
    scaffold: useScaffold ? scaffold : null,
    runId: '',
  }
  const problem = name || userName || userEmail || remoteUrl ? validateInitRequest(request) : null
  const nameProblem = name ? validateFolderName(name) : null
  const ghProblem = publish && name ? validateGithubRepoName(name) : null
  const ready =
    !busy &&
    name !== '' &&
    parentDir !== '' &&
    !validateInitRequest(request) &&
    !ghProblem &&
    (!publish || !!login)

  const pick = async () => {
    const dir = await window.desktop.archive.pickFolder('Cartella in cui creare la repo')
    if (dir) setParentDir(dir)
  }

  const create = async () => {
    setBusy(true)
    setError('')
    try {
      // prima la repo su GitHub, così il suo indirizzo diventa «origin» della cartella nuova
      const remote = publish
        ? (await window.desktop.git.github.createRepo({ name: name.trim(), ...ghExtra })).cloneUrl
        : request.remoteUrl
      if (publish) toast('success', `Repo «${name.trim()}» creata su GitHub.`)
      const { repo, warnings } = await window.desktop.git.repos
        .init({ ...request, remoteUrl: remote, runId: begin() })
        .catch((e: unknown) => {
          if (!publish) throw e
          throw new Error(
            `${cleanError(e)} La repo su GitHub è stata creata comunque: collegala più tardi come «origin».`,
          )
        })
      toast('success', `Repo «${repo.name}» creata.`)
      for (const w of warnings) toast('error', w)
      await onCreated(repo)
      onClose()
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Nuova repo sul computer"
      wide
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} disabled={busy} onClick={onClose}>
            Annulla
          </button>
          <button type="button" className={btnPrimary} disabled={!ready} onClick={() => void create()}>
            {busy ? 'Creazione…' : 'Crea repo'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <span className="block font-medium text-slate-300 text-sm">Crea in</span>
          <div className="mt-1.5 flex gap-2">
            <input
              aria-label="Cartella madre"
              readOnly
              className={`${field} flex-1 font-mono`}
              placeholder="Scegli una cartella…"
              value={parentDir}
            />
            <button type="button" className={btnSecondary} disabled={busy} onClick={() => void pick()}>
              <FolderOpen size={14} /> Scegli…
            </button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <label className="block font-medium text-slate-300 text-sm">
            Nome della cartella
            <input
              className={`${field} mt-1.5 font-mono`}
              spellCheck={false}
              disabled={busy}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="block font-medium text-slate-300 text-sm">
            Ramo iniziale
            <input
              className={`${field} mt-1.5 font-mono`}
              spellCheck={false}
              disabled={busy}
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
            />
          </label>
        </div>
        {nameProblem && (
          <p role="alert" className="text-amber-200 text-xs">
            {nameProblem}
          </p>
        )}
        <fieldset className="space-y-3 border border-slate-800 p-3">
          <legend className="px-1 text-slate-400 text-xs">Impostazioni della repo (facoltative)</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block font-medium text-slate-300 text-sm">
              Nome autore
              <input
                className={`${field} mt-1.5`}
                disabled={busy}
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
              />
            </label>
            <label className="block font-medium text-slate-300 text-sm">
              Email autore
              <input
                className={`${field} mt-1.5`}
                type="email"
                disabled={busy}
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
              />
            </label>
          </div>
          {!publish && (
            <label className="block font-medium text-slate-300 text-sm">
              Remote «origin»
              <input
                className={`${field} mt-1.5 font-mono`}
                placeholder="https://github.com/utente/progetto.git"
                spellCheck={false}
                disabled={busy}
                value={remoteUrl}
                onChange={(e) => setRemoteUrl(e.target.value)}
              />
            </label>
          )}
          <p className="text-slate-500 text-xs">
            Nome ed email proposti sono quelli globali di git e si salvano solo in questa repo. L’indirizzo di
            origin viene solo registrato: non si collega né si invia niente finché non fai il push.
          </p>
        </fieldset>
        <fieldset className="space-y-3 border border-slate-800 p-3">
          <legend className="px-1 text-slate-400 text-xs">GitHub (facoltativo)</legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              disabled={busy || !login}
              checked={publish}
              onChange={(e) => setPublish(e.target.checked)}
            />
            Crea anche la repo su GitHub e collegala come «origin»
          </label>
          <GithubTokenHint login={login} />
          {publish && (
            <>
              <GithubRepoFields value={ghExtra} disabled={busy} onChange={setGhExtra} />
              {ghProblem && (
                <p role="alert" className="text-amber-200 text-xs">
                  {ghProblem}
                </p>
              )}
              <p className="text-slate-500 text-xs">
                Su GitHub la repo prende il nome della cartella ed è vuota: i file arrivano col primo push.
              </p>
            </>
          )}
        </fieldset>
        <fieldset className="space-y-3 border border-slate-800 p-3">
          <legend className="px-1 text-slate-400 text-xs">Progetto iniziale (facoltativo)</legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              disabled={busy}
              checked={useScaffold}
              onChange={(e) => setUseScaffold(e.target.checked)}
            />
            Crea un progetto TypeScript (Vite o Next.js) e installa le dipendenze
          </label>
          {useScaffold && (
            <>
              <label className="block font-medium text-slate-300 text-sm">
                Modello
                <select
                  className={`${field} mt-1.5`}
                  disabled={busy}
                  value={scaffold.template}
                  onChange={(e) =>
                    setScaffold({ ...scaffold, template: e.target.value as ScaffoldOptions['template'] })
                  }
                >
                  {SCAFFOLD_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block font-medium text-slate-300 text-sm">
                Gestore di pacchetti
                <select
                  className={`${field} mt-1.5`}
                  disabled={busy}
                  value={scaffold.pm}
                  onChange={(e) => setScaffold({ ...scaffold, pm: e.target.value as PackageManager })}
                >
                  {PACKAGE_MANAGERS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block font-medium text-slate-300 text-sm">
                Lint e formattazione
                <select
                  className={`${field} mt-1.5`}
                  disabled={busy}
                  value={scaffold.linter}
                  onChange={(e) =>
                    setScaffold({ ...scaffold, linter: e.target.value as ScaffoldOptions['linter'] })
                  }
                >
                  {SCAFFOLD_LINTERS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
              <div role="group" aria-label="Strumenti da includere" className="grid gap-2 sm:grid-cols-2">
                {TOOLS.map((t) => (
                  <label key={t.key} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={scaffold[t.key]}
                      onChange={(e) => setScaffold({ ...scaffold, [t.key]: e.target.checked })}
                    />
                    {t.label}
                  </label>
                ))}
              </div>
              <p className="text-slate-500 text-xs">
                Serve {scaffold.pm} e la connessione: i pacchetti sono sempre l’ultima versione. Se
                l’installazione non riesce la repo resta creata e ti dico i comandi da eseguire. Non viene
                fatto nessun commit.
              </p>
            </>
          )}
        </fieldset>
        {busy && useScaffold && (
          <p role="status" className="truncate font-mono text-sky-300 text-xs">
            {lastLine(live.init) || 'Preparo i file…'}
          </p>
        )}
        {problem && !nameProblem && (
          <p role="alert" className="text-amber-200 text-xs">
            {problem}
          </p>
        )}
        {error && (
          <p role="alert" className="text-red-300 text-sm">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
