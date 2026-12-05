import type { CheckResult, PlanningSession, ScriptsInfo } from '@shared/planning/types'
import { Download, Play, X } from 'lucide-react'
import { askConfirm, btnSecondary } from '../../components/ui'

export function CheckList({ checks }: { checks: CheckResult[] }) {
  return (
    <ul aria-label="Esito dei controlli" className="space-y-1 text-xs">
      {checks.map((c) => (
        <li key={c.name}>
          <details open={!c.ok}>
            <summary className={`cursor-pointer ${c.ok ? 'text-green-300' : 'text-red-300'}`}>
              {c.name}: {c.ok ? 'superato' : 'fallito'}
            </summary>
            <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap border border-slate-800 bg-slate-950 p-2 font-mono text-slate-300">
              {c.output || '(nessuna uscita)'}
            </pre>
          </details>
        </li>
      ))}
    </ul>
  )
}

/** Gli script di package.json che l'utente autorizza come controlli dopo ogni task. */
export function ChecksPanel({
  info,
  session,
  locked,
  tried,
  onChange,
  onTry,
}: {
  info: ScriptsInfo
  session: PlanningSession
  locked: boolean
  tried: CheckResult[] | null
  onChange: (checks: { name: string; signature: string }[]) => void
  onTry: () => void
}) {
  const toggle = (name: string, on: boolean) =>
    onChange(
      info.scripts
        .filter((s) => (s.name === name ? on : s.approved))
        .map(({ name, signature }) => ({ name, signature })),
    )
  const changed = info.scripts.some((s) => s.changed)
  return (
    <details className="border border-slate-800 p-3 text-sm" open={!session.execution.startedAt || changed}>
      <summary className="cursor-pointer text-slate-200">
        Controlli automatici ({info.scripts.filter((s) => s.approved).length} approvati)
      </summary>
      <div className="mt-3 space-y-3">
        {!info.pm ? (
          <p className="text-slate-500 text-xs">Nella cartella non c’è un package.json: nessun controllo.</p>
        ) : (
          <>
            <p className="text-slate-500 text-xs">
              Gli script spuntati partono dopo ogni task con {info.pm}. Eseguono il codice della cartella,
              compreso quello appena scritto dall’AI: scegli quelli di verifica, che terminano da soli.
            </p>
            {changed && (
              <p role="alert" className="text-amber-300 text-xs">
                Uno script approvato è cambiato: spuntalo di nuovo dopo averlo riletto.
              </p>
            )}
            <ul className="space-y-1">
              {info.scripts.map((s) => (
                <li key={s.name}>
                  <label className="flex gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      aria-label={`Approva ${s.name}`}
                      checked={s.approved}
                      disabled={locked}
                      onChange={(e) => toggle(s.name, e.target.checked)}
                    />
                    <span className="min-w-0">
                      <span className={s.changed ? 'text-amber-300' : ''}>{s.name}</span>
                      <span className="block whitespace-pre-wrap break-all font-mono text-slate-500 text-xs">
                        {s.signature}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className={btnSecondary}
              disabled={locked || !info.scripts.some((s) => s.approved)}
              onClick={onTry}
            >
              <Play size={13} /> Prova ora
            </button>
            {tried && <CheckList checks={tried} />}
          </>
        )}
      </div>
    </details>
  )
}

/** I pacchetti chiesti dall'AI: ognuno si installa solo dopo conferma. */
export function InstallsPanel({
  info,
  session,
  locked,
  onInstall,
  onReject,
}: {
  info: ScriptsInfo
  session: PlanningSession
  locked: boolean
  onInstall: (id: string) => void
  onReject: (id: string) => void
}) {
  const pending = session.installs.filter((i) => i.status === 'pending')
  if (!pending.length) return null
  const confirm = async (id: string, name: string, command: string) => {
    const ok = await askConfirm({
      title: `Installare ${name}?`,
      text: `Verrà eseguito «${command}». Controlla che il nome sia quello giusto: il pacchetto si scarica da npm.`,
      confirmLabel: 'Installa',
    })
    if (ok) onInstall(id)
  }
  return (
    <section
      aria-label="Pacchetti da confermare"
      className="space-y-2 border border-amber-400/40 p-3 text-sm"
    >
      <h3 className="font-medium text-slate-100">Pacchetti da confermare ({pending.length})</h3>
      <p className="text-slate-500 text-xs">
        Gli script di installazione restano disattivati: se un pacchetto ne ha bisogno, lancia la
        ricompilazione a mano.
      </p>
      {pending.map((i) => {
        const command = info.installCommands[i.id] ?? ''
        return (
          <div key={i.id} className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 break-all text-slate-200">
              {i.name}
              {i.version && `@${i.version}`}
              {i.dev && <span className="text-slate-500"> (sviluppo)</span>}
              <span className="block font-mono text-slate-500 text-xs">
                {command || 'serve prima un package.json'}
              </span>
            </span>
            <button
              type="button"
              className={`${btnSecondary} ml-auto`}
              disabled={locked || !command}
              onClick={() => void confirm(i.id, i.name, command)}
            >
              <Download size={13} /> Installa
            </button>
            <button type="button" className={btnSecondary} disabled={locked} onClick={() => onReject(i.id)}>
              <X size={13} /> Non installare
            </button>
          </div>
        )
      })}
    </section>
  )
}
