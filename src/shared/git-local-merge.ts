/**
 * Merge locale guidato: unisce un ramo locale in un altro ramo (locale o remoto) e, a scelta,
 * pubblica solo il ramo di destinazione, senza pull request e senza mettere online il ramo di lavoro.
 * Puro e testato; i comandi li esegue `services/git-local-merge.ts`.
 */
import type { MergeMode } from './git-branch'

export interface LocalMergeInput {
  /** Ramo locale da integrare. */
  source: string
  /** Destinazione: ramo locale (`develop`) o remoto (`origin/develop`). */
  target: string
  mode: MergeMode
  /** Dopo il merge fa il push della destinazione. */
  push: boolean
  /** Dopo il merge elimina il ramo locale di partenza (`git branch -d`). */
  deleteSource: boolean
  /** Alla fine torna al ramo su cui si era. */
  returnBack: boolean
  /** Conferma esplicita per main, master o il ramo predefinito. */
  allowProtected: boolean
  runId: string
}

export interface LocalMergePreview {
  source: string
  /** Ramo locale che riceve il merge (creato se esiste solo sul remoto). */
  target: string
  /** Il ramo locale non c'è: si crea dal remoto con `--track`. */
  createTarget: boolean
  /** Upstream della destinazione (`origin/develop`), vuoto se non ne ha. */
  upstream: string
  /** Remoto su cui pubblicare, vuoto se la repo non ne ha. */
  pushRemote: string
  /** Commit del remoto che la destinazione locale non ha (si prendono prima, solo avanzando). */
  behindUpstream: number
  /** Commit locali della destinazione non ancora pubblicati. */
  aheadUpstream: number
  /** Commit di `source` da integrare. */
  count: number
  commits: { hash: string; subject: string }[]
  fastForward: boolean
  /** Destinazione = main, master o ramo predefinito. */
  protectedTarget: boolean
  /** Il ramo di partenza esiste anche su un remoto. */
  sourcePublished: boolean
  /** Ramo su cui si è adesso. */
  current: string
  /** Motivo per cui non si può partire (merge in corso, modifiche non committate…). */
  blocked: string | null
}

export type LocalMergeOutcome =
  | { ok: true; message: string; steps: string[] }
  | {
      ok: false
      reason: 'blocked' | 'conflicts' | 'push' | 'error'
      message: string
      /** Passi già fatti prima del problema. */
      steps: string[]
    }

const REF = /^(?!-)[\w][\w./@+-]*$/

export function isMergeRef(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 250 && REF.test(v) && !v.includes('..') && !v.endsWith('.lock')
}

/** Input dal renderer: rami validati, booleani rigorosi; lancia se non è utilizzabile. */
export function parseLocalMergeInput(raw: unknown): LocalMergeInput {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  if (!isMergeRef(o.source)) throw new Error('Scegli il ramo da unire.')
  if (!isMergeRef(o.target)) throw new Error('Scegli il ramo di destinazione.')
  return {
    source: o.source,
    target: o.target,
    mode: o.mode === 'ff-only' ? 'ff-only' : 'no-ff',
    push: o.push === true,
    deleteSource: o.deleteSource === true,
    returnBack: o.returnBack !== false,
    allowProtected: o.allowProtected === true,
    runId: typeof o.runId === 'string' ? o.runId.slice(0, 100) : '',
  }
}

/** Nome del ramo locale per una destinazione remota: `origin/feat/x` → `feat/x`. */
export function localNameOf(target: string, remotes: readonly string[]): string {
  for (const r of remotes) if (target.startsWith(`${r}/`)) return target.slice(r.length + 1)
  return target
}

/** Ramo su cui si finisce: quello di partenza, se si torna indietro e non è stato eliminato. */
export function finalBranch(
  p: LocalMergePreview,
  input: Pick<LocalMergeInput, 'returnBack' | 'deleteSource'>,
) {
  const back = input.returnBack && p.current && p.current !== p.target
  if (!back) return p.target
  if (input.deleteSource && p.current === p.source) return p.target
  return p.current
}

/** Cosa impedisce di partire, oppure null. */
export function localMergeProblem(p: LocalMergePreview, input: LocalMergeInput): string | null {
  if (p.blocked) return p.blocked
  if (p.source === p.target) return 'Il ramo da unire e la destinazione sono lo stesso ramo.'
  if (p.count === 0) return `«${p.target}» contiene già tutto ciò che c’è in «${p.source}».`
  if (p.behindUpstream > 0 && p.aheadUpstream > 0)
    return `«${p.target}» e «${p.upstream}» sono divergenti: aggiorna prima la destinazione (Sincronizza → Pull).`
  if (input.mode === 'ff-only' && !p.fastForward)
    return `«${p.target}» è andato avanti rispetto a «${p.source}»: non si può solo avanzare, scegli «con commit di merge».`
  if (p.protectedTarget && !input.allowProtected)
    return `«${p.target}» è un ramo protetto: conferma che vuoi unire senza pull request.`
  if (input.push && !p.pushRemote) return 'La repo non ha un remoto su cui pubblicare.'
  return null
}

/** Passi, in ordine, mostrati prima di partire. */
export function localMergeSteps(p: LocalMergePreview, input: LocalMergeInput): string[] {
  const steps: string[] = []
  if (p.createTarget) steps.push(`Crea «${p.target}» in locale da «${p.upstream}»`)
  else if (p.current !== p.target) steps.push(`Passa a «${p.target}»`)
  if (p.behindUpstream > 0)
    steps.push(`Aggiorna «${p.target}» con ${p.behindUpstream} commit di «${p.upstream}» (solo avanzamento)`)
  steps.push(
    `Unisci «${p.source}» (${p.count} commit) ${input.mode === 'ff-only' ? 'solo avanzando' : 'con un commit di merge'}`,
  )
  if (input.push) steps.push(`Pubblica «${p.target}» su «${p.pushRemote}»`)
  if (input.deleteSource) steps.push(`Elimina il ramo locale «${p.source}»`)
  const end = finalBranch(p, input)
  if (end !== p.target) steps.push(`Torna a «${end}»`)
  return steps
}
