import {
  GITHUB_DESCRIPTION_MAX,
  type GithubCreatedRepo,
  type GithubRepoCreateInput,
  validateGithubCreate,
} from '@shared/github-create'
import { Download, ExternalLink } from 'lucide-react'
import { useEffect, useState } from 'react'
import { btnPrimary, btnSecondary, chip, field, Modal, useToast } from '../../components/ui'
import { cleanError } from './HistoryTab'

/** Login GitHub del token salvato: `undefined` mentre lo legge, `null` se non c'è. */
export function useGithubLogin(): string | null | undefined {
  const [login, setLogin] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    window.desktop.git.github.token
      .status()
      .then((s) => live && setLogin(s.configured ? (s.login ?? '') : null))
      .catch(() => live && setLogin(null))
    return () => {
      live = false
    }
  }, [])
  return login
}

/** Descrizione e visibilità della repo su GitHub (il nome lo decide chi usa il componente). */
export function GithubRepoFields({
  value,
  disabled,
  onChange,
}: {
  value: Omit<GithubRepoCreateInput, 'name'>
  disabled?: boolean
  onChange: (v: Omit<GithubRepoCreateInput, 'name'>) => void
}) {
  return (
    <div className="space-y-3">
      <label className="block font-medium text-slate-300 text-sm">
        Descrizione su GitHub (facoltativa)
        <input
          className={`${field} mt-1.5`}
          maxLength={GITHUB_DESCRIPTION_MAX}
          disabled={disabled}
          value={value.description}
          onChange={(e) => onChange({ ...value, description: e.target.value })}
        />
      </label>
      <div role="radiogroup" aria-label="Visibilità su GitHub" className="flex gap-2">
        {[
          { id: true, label: 'Privata' },
          { id: false, label: 'Pubblica' },
        ].map((o) => (
          <button
            key={o.label}
            type="button"
            role="radio"
            aria-checked={value.private === o.id}
            disabled={disabled}
            className={chip(value.private === o.id)}
            onClick={() => onChange({ ...value, private: o.id })}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Avviso quando manca il token: la creazione su GitHub resta disattivata. */
export function GithubTokenHint({ login }: { login: string | null | undefined }) {
  if (login === undefined) return null
  if (login === null)
    return (
      <p className="text-amber-200 text-xs">
        Per creare repo su GitHub collega prima il tuo account: incolla un token in Impostazioni → Git
        (classico con «repo», oppure fine-grained con «Administration» in scrittura).
      </p>
    )
  return (
    <p className="text-slate-500 text-xs">
      La repo viene creata nell’account <span className="font-mono">{login || 'del token'}</span>.
    </p>
  )
}

/** Crea una repo vuota solo su GitHub; poi propone di clonarla sul computer. */
export function GithubCreateModal({
  onClose,
  onClone,
}: {
  onClose: () => void
  onClone: (cloneUrl: string) => void
}) {
  const toast = useToast()
  const login = useGithubLogin()
  const [name, setName] = useState('')
  const [extra, setExtra] = useState({ description: '', private: true })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<GithubCreatedRepo | null>(null)

  const input = { name, ...extra }
  const problem = name ? validateGithubCreate(input) : null
  const ready = !busy && !!login && name !== '' && !problem

  const create = async () => {
    setBusy(true)
    setError('')
    try {
      const repo = await window.desktop.git.github.createRepo(input)
      toast('success', `Repo «${repo.fullName}» creata su GitHub.`)
      setCreated(repo)
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  if (created)
    return (
      <Modal
        title="Repo creata su GitHub"
        onClose={onClose}
        footer={
          <>
            <button type="button" className={btnSecondary} onClick={onClose}>
              Chiudi
            </button>
            <button type="button" className={btnPrimary} onClick={() => onClone(created.cloneUrl)}>
              <Download size={14} /> Clona sul computer
            </button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <p>
            <span className="font-mono">{created.fullName}</span> è pronta ed è vuota. Clonala per lavorarci
            da Dev Hub.
          </p>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => void window.desktop.git.github.open(created.htmlUrl)}
          >
            <ExternalLink size={14} /> Apri su GitHub
          </button>
        </div>
      </Modal>
    )

  return (
    <Modal
      title="Crea su GitHub"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} disabled={busy} onClick={onClose}>
            Annulla
          </button>
          <button type="button" className={btnPrimary} disabled={!ready} onClick={() => void create()}>
            {busy ? 'Creazione…' : 'Crea su GitHub'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <GithubTokenHint login={login} />
        <label className="block font-medium text-slate-300 text-sm">
          Nome della repo
          <input
            className={`${field} mt-1.5 font-mono`}
            spellCheck={false}
            disabled={busy}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {problem && (
          <p role="alert" className="text-amber-200 text-xs">
            {problem}
          </p>
        )}
        <GithubRepoFields value={extra} disabled={busy} onChange={setExtra} />
        <p className="text-slate-500 text-xs">
          Si crea una repo vuota, senza README né licenza; nessuna cartella del computer viene toccata.
        </p>
        {error && (
          <p role="alert" className="text-red-300 text-sm">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
