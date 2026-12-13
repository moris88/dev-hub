import {
  type GitHooks,
  type GitRepo,
  HOOK_DEFAULT_TIMEOUT,
  HOOK_STAGES,
  HOOK_TIMEOUTS,
  type HookCommand,
  type HookRun,
  type HookStage,
  hookTimeoutLabel,
  hookTimeoutSec,
  MAX_HOOK_COMMANDS,
} from '@shared/git'
import { Play, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import {
  askConfirm,
  btnDanger,
  btnPrimary,
  btnSecondary,
  field,
  fieldFixed,
  iconBtnDanger,
  Modal,
  useToast,
} from '../../components/ui'
import { cancelRunWithOutput, runWithOutput, useHookRun } from '../../lib/hook-runs'
import { HookLive, HookResults } from './HookOutput'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const blank = (): HookCommand => ({
  id: crypto.randomUUID(),
  label: '',
  command: '',
  enabled: true,
  blocking: true,
  timeoutSec: HOOK_DEFAULT_TIMEOUT,
})

const clone = (hooks: GitHooks): GitHooks => structuredClone(hooks)

/** Comandi che Dev Hub esegue prima di committare o pushare, per questa repo. */
export function HooksModal({
  repo,
  onClose,
  onSaved,
}: {
  repo: GitRepo
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [draft, setDraft] = useState<GitHooks>(() => clone(repo.hooks))
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState<HookStage | null>(null)
  const [runs, setRuns] = useState<Partial<Record<HookStage, HookRun>>>({})
  const testScope = `${repo.id}:hooks`
  const live = useHookRun(testScope)?.live ?? {}
  // `saved` è ciò che l'utente vedeva all'ultimo salvataggio; `stored` i comandi come li ha registrati il main.
  const [saved, setSaved] = useState<GitHooks>(() => clone(repo.hooks))
  const [stored, setStored] = useState<GitHooks>(repo.hooks)
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)

  /** Chiude la finestra; con modifiche non salvate chiede conferma, perché i comandi nuovi non partono. */
  const close = async () => {
    if (dirty) {
      const leave = await askConfirm({
        title: 'Uscire senza salvare?',
        text: 'I comandi nuovi o modificati non verranno eseguiti: commit e push usano solo quelli salvati.',
        confirmLabel: 'Esci senza salvare',
      })
      if (!leave) return
    }
    onClose()
  }

  const update = (stage: HookStage, id: string, patch: Partial<HookCommand>) =>
    setDraft((d) => ({
      ...d,
      [stage]: d[stage].map((h) => (h.id === id ? { ...h, ...patch } : h)),
    }))

  /** Salva senza chiudere la finestra; null se non è riuscito. */
  const persist = async (): Promise<GitHooks | null> => {
    const sent = clone(draft)
    setSaving(true)
    try {
      const next = await window.desktop.git.hooks.save(repo.id, sent)
      setSaved(sent)
      setStored(next.hooks)
      onSaved()
      return next.hooks
    } catch (e) {
      toast('error', cleanError(e))
      return null
    } finally {
      setSaving(false)
    }
  }

  const save = async () => {
    if (await persist()) toast('success', 'Hook salvati.')
  }

  /** Prova i comandi di una fase; se ci sono modifiche le salva prima (è anche la loro approvazione). */
  const test = async (stage: HookStage) => {
    setTesting(stage)
    setRuns((r) => ({ ...r, [stage]: undefined }))
    try {
      if (dirty && !(await persist())) return
      const run = await runWithOutput(testScope, (runId) =>
        window.desktop.git.hooks.test(repo.id, stage, runId),
      )
      setRuns((r) => ({ ...r, [stage]: run }))
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setTesting(null)
    }
  }

  return (
    <Modal
      title={`Hook di ${repo.name}`}
      wide
      onClose={() => void close()}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={() => void close()}>
            {dirty ? 'Annulla' : 'Chiudi'}
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={saving || testing !== null || !dirty}
            onClick={() => void save()}
          >
            Salva
          </button>
        </>
      }
    >
      <div className="space-y-6">
        {dirty && (
          <p
            role="status"
            className="border-amber-400 border-l-2 bg-amber-950/30 px-4 py-3 text-amber-100 text-sm"
          >
            Modifiche non salvate: i comandi nuovi o cambiati non vengono eseguiti finché non premi «Salva».
          </p>
        )}
        <p className="border-amber-400 border-l-2 bg-amber-950/30 px-4 py-3 text-amber-100 text-sm">
          I comandi girano in una shell nella cartella della repo, con i tuoi stessi permessi, solo quando
          committi o pushi da Dev Hub (non dal terminale). Inserisci soltanto comandi di cui ti fidi: l’AI non
          li scrive né li modifica mai.
        </p>
        {HOOK_STAGES.map((stage) => (
          <section key={stage.id} aria-label={stage.label} className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="font-semibold font-mono">{stage.label}</h3>
                <p className="text-slate-400 text-xs">{stage.text}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={btnSecondary}
                  disabled={draft[stage.id].length >= MAX_HOOK_COMMANDS}
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      [stage.id]: [...d[stage.id], blank()],
                    }))
                  }
                >
                  <Plus size={14} /> Aggiungi comando
                </button>
                <button
                  type="button"
                  className={btnSecondary}
                  disabled={
                    saving || testing !== null || !draft[stage.id].some((h) => h.enabled && h.command.trim())
                  }
                  title={
                    dirty
                      ? 'Salva le modifiche ed esegue i comandi senza creare commit'
                      : 'Esegue i comandi senza creare commit'
                  }
                  onClick={() => void test(stage.id)}
                >
                  <Play size={14} /> {dirty ? 'Salva e prova' : 'Prova'}
                </button>
              </div>
            </div>
            {draft[stage.id].length === 0 && <p className="text-slate-500 text-sm">Nessun comando.</p>}
            <ul className="space-y-2">
              {draft[stage.id].map((h, i) => (
                <li key={h.id} className="space-y-2 border border-slate-800 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      aria-label={`Nome del comando ${i + 1} di ${stage.label}`}
                      placeholder="Nome (es. Lint)"
                      className={`${field} min-w-32 flex-1`}
                      maxLength={60}
                      value={h.label}
                      onChange={(e) => update(stage.id, h.id, { label: e.target.value })}
                    />
                    <button
                      type="button"
                      className={iconBtnDanger}
                      title="Elimina il comando"
                      aria-label={`Elimina il comando ${i + 1} di ${stage.label}`}
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          [stage.id]: d[stage.id].filter((x) => x.id !== h.id),
                        }))
                      }
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <input
                    aria-label={`Comando ${i + 1} di ${stage.label}`}
                    placeholder={
                      stage.id === 'commitMsg'
                        ? 'es. node scripts/check-msg.js {msgFile}'
                        : 'es. pnpm biome check'
                    }
                    className={`${field} font-mono`}
                    spellCheck={false}
                    value={h.command}
                    onChange={(e) => update(stage.id, h.id, { command: e.target.value })}
                  />
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-slate-300 text-sm">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={h.enabled}
                        onChange={(e) => update(stage.id, h.id, { enabled: e.target.checked })}
                      />
                      Attivo
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={h.blocking}
                        onChange={(e) => update(stage.id, h.id, { blocking: e.target.checked })}
                      />
                      Se fallisce, ferma l’operazione
                    </label>
                    <label className="flex items-center gap-2">
                      Tempo massimo (s)
                      <select
                        aria-label="Tempo massimo"
                        title="Dopo questo tempo il comando viene interrotto"
                        className={`${fieldFixed} w-36`}
                        value={hookTimeoutSec(h.timeoutSec)}
                        onChange={(e) =>
                          update(stage.id, h.id, {
                            timeoutSec: Number(e.target.value),
                          })
                        }
                      >
                        {HOOK_TIMEOUTS.map((s) => (
                          <option key={s} value={s}>
                            {hookTimeoutLabel(s)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </li>
              ))}
            </ul>
            {testing === stage.id && (
              <>
                <HookLive items={stored[stage.id].filter((h) => h.enabled)} live={live} />
                <button type="button" className={btnDanger} onClick={() => cancelRunWithOutput(testScope)}>
                  Interrompi
                </button>
              </>
            )}
            {runs[stage.id] && <HookResults results={runs[stage.id]?.results ?? []} />}
          </section>
        ))}
      </div>
    </Modal>
  )
}
