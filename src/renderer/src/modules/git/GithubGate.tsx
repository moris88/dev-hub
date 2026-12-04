import type { GithubRemote, GithubTokenStatus } from '@shared/github'
import { type ReactNode, useEffect, useState } from 'react'
import { Empty } from '../../components/ui'
import { cleanError } from './HistoryTab'

/** Mostra le schede GitHub solo se la repo ha un remote GitHub.com e c'è un token; altrimenti spiega cosa manca. */
export function GithubGate({
  repoId,
  children,
}: {
  repoId: string
  children: (remote: GithubRemote) => ReactNode
}) {
  const [state, setState] = useState<{ remote: GithubRemote | null; token: GithubTokenStatus } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    window.desktop.git.github
      .state(repoId)
      .then((s) => live && setState(s))
      .catch((e) => live && setError(cleanError(e)))
    return () => {
      live = false
    }
  }, [repoId])

  if (error)
    return (
      <p role="alert" className="text-red-300 text-sm">
        {error}
      </p>
    )
  if (!state) return <p className="text-slate-500 text-sm">Controllo il remote…</p>
  if (!state.remote)
    return (
      <Empty>
        Il remote «origin» di questa repo non è un indirizzo di GitHub.com: pull request, issue ed esecuzioni
        delle Actions funzionano solo con GitHub.
      </Empty>
    )
  if (!state.token.configured)
    return (
      <Empty>
        Collega GitHub per usare questa scheda: in Impostazioni → Git incolla un token personale (fine-grained
        con Pull requests, Issues e Actions in lettura e scrittura, Contents e Metadata in lettura).
        {!state.token.available &&
          ' La cifratura di sistema non è disponibile su questo computer, quindi il token non può essere salvato.'}
      </Empty>
    )
  return <>{children(state.remote)}</>
}
