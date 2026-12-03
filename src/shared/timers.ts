/** Countdown: parte subito, suona con una notifica di Windows quando il tempo finisce. */
export type TimerState = 'running' | 'paused' | 'finished'

export interface CountdownTimer {
  id: string
  label: string
  /** Durata iniziale in secondi (serve a «Riavvia» e alla barra di avanzamento). */
  durationSec: number
  state: TimerState
  /** Quando finisce (solo se in corso). */
  endsAt: string | null
  /** Secondi rimasti quando è in pausa. */
  remainingSec: number
  createdAt: string
  updatedAt: string
}

/** Tempi pronti: un clic e il countdown parte. */
export const TIMER_PRESETS: { sec: number; label: string }[] = [
  { sec: 60, label: '1 min' },
  { sec: 300, label: '5 min' },
  { sec: 600, label: '10 min' },
  { sec: 900, label: '15 min' },
  { sec: 1200, label: '20 min' },
  { sec: 1800, label: '30 min' },
  { sec: 2700, label: '45 min' },
  { sec: 3600, label: '60 min' },
  { sec: 5400, label: '90 min' },
  { sec: 7200, label: '2 ore' },
]

export const TIMER_MAX_SEC = 24 * 3600
export const MAX_TIMER_LABEL = 100

const text = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback)

/** File vecchi o modificati a mano: i campi mancanti o sbagliati tornano ai valori predefiniti. */
export function normalizeTimer(raw: Partial<CountdownTimer>): CountdownTimer {
  const created = text(raw.createdAt, new Date(0).toISOString())
  const clampSec = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.min(TIMER_MAX_SEC, Math.max(0, Math.round(v)))
      : fallback
  const state: TimerState =
    raw.state === 'running' || raw.state === 'paused' || raw.state === 'finished' ? raw.state : 'finished'
  const endsAt = typeof raw.endsAt === 'string' && !Number.isNaN(Date.parse(raw.endsAt)) ? raw.endsAt : null
  return {
    id: text(raw.id, ''),
    label: text(raw.label, '').slice(0, MAX_TIMER_LABEL),
    durationSec: Math.max(1, clampSec(raw.durationSec, 60)),
    // Un timer «in corso» senza fine non ha senso: è finito.
    state: state === 'running' && !endsAt ? 'finished' : state,
    endsAt,
    remainingSec: clampSec(raw.remainingSec, 0),
    createdAt: created,
    updatedAt: text(raw.updatedAt, created),
  }
}

/** Nuovo countdown già in corso. */
export function startTimer(durationSec: number, label: string, now: Date): CountdownTimer {
  const sec = Math.min(TIMER_MAX_SEC, Math.max(1, Math.round(durationSec)))
  const at = now.toISOString()
  return normalizeTimer({
    id: crypto.randomUUID(),
    label,
    durationSec: sec,
    state: 'running',
    endsAt: new Date(now.getTime() + sec * 1000).toISOString(),
    remainingSec: sec,
    createdAt: at,
    updatedAt: at,
  })
}

/** Secondi che mancano (arrotondati per eccesso: l'ultimo secondo mostra 1, non 0). */
export function remainingSec(t: CountdownTimer, now: Date): number {
  if (t.state === 'finished') return 0
  if (t.state === 'paused' || !t.endsAt) return t.remainingSec
  return Math.max(0, Math.ceil((Date.parse(t.endsAt) - now.getTime()) / 1000))
}

/** Un countdown in corso la cui fine è arrivata. */
export const isTimerDue = (t: CountdownTimer, now: Date): boolean =>
  t.state === 'running' && !!t.endsAt && Date.parse(t.endsAt) <= now.getTime()

export function pauseTimer(t: CountdownTimer, now: Date): CountdownTimer {
  return t.state === 'running'
    ? { ...t, state: 'paused', endsAt: null, remainingSec: remainingSec(t, now) }
    : t
}

export function resumeTimer(t: CountdownTimer, now: Date): CountdownTimer {
  return t.state === 'paused' && t.remainingSec > 0
    ? { ...t, state: 'running', endsAt: new Date(now.getTime() + t.remainingSec * 1000).toISOString() }
    : t
}

/** Aggiunge (o toglie, se negativo) tempo a un countdown in corso o in pausa. */
export function addTime(t: CountdownTimer, sec: number, now: Date): CountdownTimer {
  if (t.state === 'finished') return t
  const next = Math.min(TIMER_MAX_SEC, Math.max(1, remainingSec(t, now) + sec))
  // La durata cresce con il tempo aggiunto, così display e barra non restano fermi al massimo.
  const durationSec = Math.max(t.durationSec, next)
  return t.state === 'running'
    ? { ...t, durationSec, endsAt: new Date(now.getTime() + next * 1000).toISOString(), remainingSec: next }
    : { ...t, durationSec, remainingSec: next }
}

/** Fa ripartire da capo con la durata iniziale. */
export function restartTimer(t: CountdownTimer, now: Date): CountdownTimer {
  return {
    ...t,
    state: 'running',
    endsAt: new Date(now.getTime() + t.durationSec * 1000).toISOString(),
    remainingSec: t.durationSec,
  }
}

/** «5:00», «59:07», «1:05:00». */
export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}

/** «5 min», «1 h 30 min», «45 s». */
export function describeDuration(sec: number): string {
  if (sec < 60) return `${sec} s`
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h === 0) return s ? `${m} min ${s} s` : `${m} min`
  return m ? `${h} h ${m} min` : `${h} h`
}
