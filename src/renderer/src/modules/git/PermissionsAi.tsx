import type { PermissionsAiResult } from '@shared/claude-permissions-ai'
import { USER_SCOPE } from '@shared/git-claude'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import { btnPrimary, btnSecondary, field, useToast } from '../../components/ui'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'
import { cleanError } from './HistoryTab'

export type PermissionProposal = Pick<PermissionsAiResult, 'allow' | 'ask' | 'deny'>

export const CLAUDE_ENGINE_KEY = 'devhub.claude.aiEngine'

const TITLES = {
  allow: 'Consentiti',
  ask: 'Da confermare',
  deny: 'Vietati',
} as const

/** L'AI propone le regole di permesso; si applicano al modulo solo con «Applica». */
export function PermissionsAi({
  scopeId,
  current,
  onApply,
}: {
  scopeId: string
  current: string
  onApply: (p: PermissionProposal) => void
}) {
  const toast = useToast()
  const [engine, setEngine] = useAiEngineChoice(CLAUDE_ENGINE_KEY)
  const [request, setRequest] = useState('')
  const [busy, setBusy] = useState(false)
  const [out, setOut] = useState<PermissionsAiResult | null>(null)
  const isUser = scopeId === USER_SCOPE

  const run = async () => {
    setBusy(true)
    try {
      setOut(
        await window.desktop.git.claude.permissionsAi(scopeId, {
          request,
          current,
          engine,
        }),
      )
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="border border-emerald-500/40 bg-emerald-500/5 p-3">
      <summary className="flex cursor-pointer items-center gap-1.5 font-semibold text-sm">
        <Sparkles size={14} /> Fatti proporre i permessi dall’AI
      </summary>
      <div className="mt-3 flex flex-col gap-2">
        <p className="text-slate-400 text-xs">
          {isUser
            ? 'Descrivi cosa Claude può fare in tutte le repo. Parte solo il tuo testo e le regole attuali.'
            : 'Descrivi cosa vuoi, oppure lascia vuoto per una proposta adatta alla repo. Partono il testo, le regole attuali, nomi di script e dipendenze di package.json e il gestore di pacchetti: nessun altro file.'}
        </p>
        <textarea
          aria-label="Cosa vuoi consentire, chiedere o vietare"
          className={`${field} min-h-16`}
          placeholder="Es. può lanciare test e lint da solo, chiede prima di committare, non deve mai leggere .env né fare deploy."
          value={request}
          onChange={(e) => setRequest(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={btnSecondary}
            disabled={busy || (isUser && !request.trim())}
            onClick={() => void run()}
          >
            {busy ? 'Propongo…' : out ? 'Proponi di nuovo' : 'Proponi'}
          </button>
          <AiEngineSwitch engine={engine} onChange={setEngine} />
        </div>
        {out && (
          <div className="flex flex-col gap-2">
            {out.notes && <p className="text-slate-300 text-xs">{out.notes}</p>}
            <div className="grid gap-2 md:grid-cols-3">
              {(['allow', 'ask', 'deny'] as const).map((l) => (
                <div key={l} className="border border-slate-800 p-2">
                  <p className="mb-1 font-medium text-xs">
                    {TITLES[l]} ({out[l].length})
                  </p>
                  <ul className="space-y-0.5 font-mono text-[11px] text-slate-300">
                    {out[l].map((r) => (
                      <li key={r} className="break-all">
                        {r}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {out.rejected.length > 0 && (
              <p className="text-amber-200 text-xs">Scartate perché non valide: {out.rejected.join(', ')}</p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                className={btnPrimary}
                onClick={() => {
                  onApply(out)
                  setOut(null)
                }}
              >
                Applica al modulo
              </button>
              <button type="button" className={btnSecondary} onClick={() => setOut(null)}>
                Scarta
              </button>
            </div>
            <p className="text-slate-500 text-xs">
              «Applica» aggiunge o sposta le regole proposte; le altre restano. Nulla si salva finché non
              premi «Salva».
            </p>
          </div>
        )}
      </div>
    </details>
  )
}
