import { type IdentityScope, validateIdentity } from '@shared/git-identity'
import { UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { btnPrimary, chip, field, useToast } from '../../components/ui'
import { cleanError } from './HistoryTab'

const SCOPES: { id: IdentityScope; label: string; hint: string }[] = [
  {
    id: 'global',
    label: 'Per tutte le repo',
    hint: 'Vale per ogni repo di questo computer (git config --global).',
  },
  {
    id: 'local',
    label: 'Solo per questa repo',
    hint: 'Vale solo qui, ad esempio per un account di lavoro diverso.',
  },
]

/**
 * Nome ed email di git da usare nei commit, senza aprire il terminale. Compare sotto l'errore
 * «identità sconosciuta»; dopo il salvataggio `onSaved` riprova il commit.
 */
export function IdentityForm({ repoId, onSaved }: { repoId: string; onSaved: () => void }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [scope, setScope] = useState<IdentityScope>('global')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    window.desktop.git.repos
      .identity(repoId)
      .then((id) => {
        if (!alive) return
        // proposta iniziale: quello che git conosce già, anche solo in parte
        setName(id.local.name || id.global.name)
        setEmail(id.local.email || id.global.email)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [repoId])

  const problem = validateIdentity({ name: name.trim(), email: email.trim() })

  const save = async () => {
    setBusy(true)
    try {
      await window.desktop.git.repos.setIdentity(repoId, { name: name.trim(), email: email.trim(), scope })
      toast('success', 'Nome ed email salvati: riprovo il commit.')
      onSaved()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      aria-label="Identità di Git"
      className="space-y-3 border border-slate-800 p-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault()
        if (!problem && !busy) void save()
      }}
    >
      <p className="flex items-center gap-2 font-medium text-slate-300">
        <UserRound size={15} aria-hidden="true" />
        Chi firma i commit
      </p>
      <p className="text-slate-400 text-xs">
        Git scrive nome ed email in ogni commit. Se pubblichi su GitHub, usa l’email del tuo account perché i
        commit risultino tuoi.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="text-slate-400 text-xs">Nome</span>
          <input
            className={field}
            value={name}
            maxLength={200}
            autoComplete="name"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-400 text-xs">Email</span>
          <input
            className={field}
            type="email"
            value={email}
            maxLength={200}
            autoComplete="email"
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      </div>
      <div role="radiogroup" aria-label="Dove salvarli" className="flex flex-wrap gap-2">
        {SCOPES.map((s) => (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={scope === s.id}
            title={s.hint}
            className={chip(scope === s.id, true)}
            onClick={() => setScope(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      <p className="text-slate-500 text-xs">{SCOPES.find((s) => s.id === scope)?.hint}</p>
      <div className="flex items-center justify-between gap-3">
        <span className="text-slate-500 text-xs">{(name || email) && problem}</span>
        <button type="submit" className={btnPrimary} disabled={!!problem || busy}>
          {busy ? 'Salvo…' : 'Salva e riprova il commit'}
        </button>
      </div>
    </form>
  )
}
