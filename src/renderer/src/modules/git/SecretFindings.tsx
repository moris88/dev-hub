import type { SecretFinding } from '@shared/git-diff'
import { askConfirm, btnSecondary, useToast } from '../../components/ui'
import { cleanError } from './HistoryTab'

/** Le righe sospette trovate prima di un invio all'AI, ognuna con la possibilità di dire che è un falso positivo. */
export function SecretFindings({
  repoId,
  secrets,
  onAllowed,
}: {
  repoId: string
  secrets: SecretFinding[]
  onAllowed: () => void | Promise<void>
}) {
  const toast = useToast()
  // la stessa riga può comparire in più commit
  const unique = [...new Map(secrets.map((s) => [s.mark, s])).values()]

  const allow = async (s: SecretFinding) => {
    const ok = await askConfirm({
      title: 'È un falso positivo?',
      text: `La riga ${s.line} di ${s.path} potrà essere inviata all’AI così com’è: controllala e conferma solo se non contiene un segreto vero. La scelta vale per questa repo finché la riga non cambia.`,
      confirmLabel: 'È un falso positivo',
      danger: true,
    })
    if (!ok) return
    try {
      await window.desktop.git.repos.allowSecrets(repoId, [s.mark])
      await onAllowed()
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  return (
    <ul className="max-h-40 space-y-1 overflow-auto text-xs">
      {unique.map((s) => (
        <li key={s.mark} className="space-y-1">
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="font-mono">
                {s.path}:{s.line}
              </span>{' '}
              — {s.kind}
            </span>
            <button
              type="button"
              className={`${btnSecondary} shrink-0`}
              aria-label={`Falso positivo: ${s.path} riga ${s.line}, ${s.kind}`}
              onClick={() => void allow(s)}
            >
              Falso positivo
            </button>
          </div>
          {s.excerpt && (
            <code className="block truncate bg-canvas px-2 py-1 font-mono text-slate-400" title={s.excerpt}>
              {s.excerpt}
            </code>
          )}
        </li>
      ))}
    </ul>
  )
}
