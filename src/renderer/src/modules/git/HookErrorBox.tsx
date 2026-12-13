import type { HookResult } from '@shared/git'
import { hookErrorReport } from '@shared/git-hook-report'
import { Copy, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { iconBtn, useToast } from '../../components/ui'
import { HookResults } from './HookOutput'

/** Errore di un'operazione con hook: si chiude con la X e si copia, con i log, negli appunti. */
export function HookErrorBox({
  message,
  problems = [],
  hooks,
  onClose,
  children,
}: {
  message: string
  problems?: string[]
  hooks: HookResult[]
  onClose: () => void
  children?: ReactNode
}) {
  const toast = useToast()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(hookErrorReport({ message, problems, hooks }))
      toast('success', 'Errore e log copiati negli appunti.')
    } catch {
      toast('error', 'Impossibile copiare negli appunti.')
    }
  }
  return (
    <div role="alert" className="space-y-2 border border-red-500/40 bg-red-950/20 p-3 text-sm">
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 text-red-200">{message}</p>
        <button
          type="button"
          className={iconBtn}
          aria-label="Copia errore e log"
          title="Copia errore e log"
          onClick={() => void copy()}
        >
          <Copy size={14} />
        </button>
        <button
          type="button"
          className={iconBtn}
          aria-label="Chiudi l'errore"
          title="Chiudi"
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>
      {problems.length > 0 && (
        <ul className="list-disc pl-5 text-red-100/80 text-xs">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <HookResults results={hooks} />
      {children}
    </div>
  )
}
