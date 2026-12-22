import {
  type Alarm,
  defaultDate,
  describeRepeat,
  EVERY_DAY,
  MAX_ALARM_LABEL,
  newAlarm,
  nextOccurrence,
  timeUntil,
  WEEK_DAYS,
  WEEKDAYS_ONLY,
  WEEKEND_ONLY,
} from '@shared/alarms'
import { useAtom } from 'jotai'
import { AlarmClock, Bell, BellOff, Pencil, Plus, Trash2, Volume2, VolumeX } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { Switch } from '../../components/Switch'
import {
  btnPrimary,
  btnSecondary,
  Confirm,
  chip,
  Empty,
  field,
  iconBtn,
  iconBtnDanger,
  Label,
  Modal,
  PageHeader,
  useToast,
} from '../../components/ui'
import { pendingCreateAtom } from '../../store/atoms'
import { CountdownSection } from './CountdownSection'
import { PomodoroSection } from './PomodoroSection'
import { RunningCountdowns } from './RunningCountdowns'

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

const dayLabel = (iso: string, now: Date): string => {
  const d = new Date(`${iso}T12:00:00`)
  const diff = Math.round(
    (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
      new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      86_400_000,
  )
  if (diff === 0) return 'Oggi'
  if (diff === 1) return 'Domani'
  return d.toLocaleDateString('it-IT', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

/** Sigle dei sette giorni: in sola lettura sulla scheda, cliccabili nell'editor. */
function DayPills({
  days,
  onToggle,
  size = 'sm',
}: {
  days: number[]
  onToggle?: (day: number) => void
  size?: 'sm' | 'md'
}) {
  const dim = size === 'md' ? 'h-9 w-9 text-sm' : 'h-6 w-6 text-[11px]'
  return (
    <div className="flex gap-1">
      {WEEK_DAYS.map((w) => {
        const active = days.includes(w.day)
        const cls = `grid ${dim} place-items-center border font-medium ${
          active
            ? 'border-emerald-400 bg-emerald-500 text-on-accent'
            : 'border-slate-700 text-slate-500 hover:border-slate-500'
        }`
        return onToggle ? (
          <button
            key={w.day}
            type="button"
            aria-pressed={active}
            aria-label={w.name}
            title={w.name}
            onClick={() => onToggle(w.day)}
            className={cls}
          >
            {w.short}
          </button>
        ) : (
          <span key={w.day} title={w.name} className={cls}>
            {w.short}
          </span>
        )
      })}
    </div>
  )
}

function Hero({ now, next }: { now: Date; next: { alarm: Alarm; at: Date } | null }) {
  const time = now.toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  })
  const seconds = String(now.getSeconds()).padStart(2, '0')
  const date = cap(
    now.toLocaleDateString('it-IT', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }),
  )
  return (
    <section
      aria-label="Ora attuale"
      className="relative flex flex-wrap items-center justify-between gap-6 overflow-hidden border border-emerald-500/30 bg-gradient-to-br from-emerald-500/15 via-slate-900 to-slate-950 p-6"
    >
      <div>
        <p className="font-light text-6xl tabular-nums tracking-tight">
          {time}
          <span className="ml-2 text-2xl text-slate-500">{seconds}</span>
        </p>
        <p className="mt-1 text-slate-400">{date}</p>
      </div>
      <RunningCountdowns />
      <div className="flex items-center gap-4">
        <span className="grid h-14 w-14 place-items-center border border-emerald-400/40 bg-emerald-500/10 text-emerald-400">
          <AlarmClock size={28} />
        </span>
        {next ? (
          <div>
            <p className="text-slate-400 text-xs uppercase tracking-wide">Prossima sveglia</p>
            <p className="font-medium text-2xl tabular-nums">
              {next.alarm.time}
              <span className="ml-2 font-normal text-base text-emerald-400">{timeUntil(next.at, now)}</span>
            </p>
            <p className="max-w-64 truncate text-slate-400 text-sm">
              {next.alarm.label.trim() || 'Sveglia'} ·{' '}
              {next.alarm.days.length ? describeRepeat(next.alarm) : dayLabel(next.alarm.date ?? '', now)}
            </p>
          </div>
        ) : (
          <div>
            <p className="font-medium">Nessuna sveglia attiva</p>
            <p className="text-slate-400 text-sm">Creane una per ricevere la notifica di sistema.</p>
          </div>
        )}
      </div>
    </section>
  )
}

function AlarmCard({
  alarm,
  now,
  onToggle,
  onEdit,
  onDelete,
  onTest,
}: {
  alarm: Alarm
  now: Date
  onToggle: (on: boolean) => void
  onEdit: () => void
  onDelete: () => void
  onTest: () => void
}) {
  const next = alarm.enabled ? nextOccurrence(alarm, now) : null
  const once = alarm.days.length === 0
  const status = !alarm.enabled
    ? 'Disattivata'
    : next
      ? `Suona ${timeUntil(next, now)}`
      : 'Scaduta: riattivala per fissare una nuova data'
  return (
    <article
      aria-label={`Sveglia ${alarm.time} ${alarm.label}`.trim()}
      className={`flex flex-col gap-3 border p-4 transition ${
        alarm.enabled
          ? 'border-emerald-500/40 bg-gradient-to-br from-emerald-500/10 to-slate-900'
          : 'border-slate-800 bg-slate-900/60 opacity-70'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <p
          className={`font-light text-5xl tabular-nums tracking-tight ${alarm.enabled ? '' : 'text-slate-400'}`}
        >
          {alarm.time}
        </p>
        <Switch
          on={alarm.enabled}
          label={`${alarm.enabled ? 'Disattiva' : 'Attiva'} la sveglia ${alarm.time}`}
          onChange={onToggle}
        />
      </div>
      <p className="truncate font-medium">{alarm.label.trim() || 'Sveglia'}</p>
      {once ? (
        <p className="text-slate-300 text-sm">
          <span className="border border-slate-700 px-2 py-0.5 text-xs">Una volta</span>{' '}
          {alarm.date ? dayLabel(alarm.date, now) : ''}
        </p>
      ) : (
        <div className="space-y-1.5">
          <DayPills days={alarm.days} />
          <p className="text-slate-400 text-xs">{describeRepeat(alarm)}</p>
        </div>
      )}
      <p className={`text-sm ${alarm.enabled && next ? 'text-emerald-400' : 'text-slate-500'}`}>{status}</p>
      <div className="mt-auto flex items-center justify-between border-slate-800 border-t pt-2">
        <span className="flex items-center gap-1 text-slate-500 text-xs">
          {alarm.sound ? <Volume2 size={13} /> : <VolumeX size={13} />}
          {alarm.sound ? 'Con suono' : 'Silenziosa'}
        </span>
        <div className="flex">
          <button
            type="button"
            className={iconBtn}
            title="Prova la notifica"
            aria-label="Prova la notifica"
            onClick={onTest}
          >
            <Bell size={15} />
          </button>
          <button
            type="button"
            className={iconBtn}
            title="Modifica"
            aria-label="Modifica la sveglia"
            onClick={onEdit}
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className={iconBtnDanger}
            title="Elimina"
            aria-label="Elimina la sveglia"
            onClick={onDelete}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    </article>
  )
}

function AlarmEditor({
  initial,
  isNew,
  onSave,
  onClose,
  onTest,
}: {
  initial: Alarm
  isNew: boolean
  onSave: (a: Alarm) => Promise<void>
  onClose: () => void
  onTest: (a: Alarm) => void
}) {
  const [draft, setDraft] = useState(initial)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<Alarm>) => setDraft((d) => ({ ...d, ...patch }))
  const once = draft.days.length === 0
  const toggleDay = (day: number) =>
    set({
      days: draft.days.includes(day) ? draft.days.filter((d) => d !== day) : [...draft.days, day],
    })
  const same = (a: number[], b: number[]) => a.length === b.length && a.every((d) => b.includes(d))
  const presets: { label: string; days: number[] }[] = [
    { label: 'Una volta', days: [] },
    { label: 'Ogni giorno', days: EVERY_DAY },
    { label: 'Lun–Ven', days: WEEKDAYS_ONLY },
    { label: 'Weekend', days: WEEKEND_ONLY },
  ]
  const save = async () => {
    setBusy(true)
    try {
      await onSave(draft)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={isNew ? 'Nuova sveglia' : 'Modifica sveglia'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={() => onTest(draft)}>
            <Bell size={14} /> Prova
          </button>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button type="button" className={btnPrimary} disabled={busy} onClick={() => void save()}>
            Salva
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <input
          type="time"
          aria-label="Orario"
          value={draft.time}
          onChange={(e) => e.target.value && set({ time: e.target.value })}
          className={`${field} text-center font-light text-5xl tabular-nums`}
        />
        <Label text="Nome">
          <input
            className={field}
            maxLength={MAX_ALARM_LABEL}
            placeholder="Es. Sveglia, Pausa, Call con il cliente"
            value={draft.label}
            onChange={(e) => set({ label: e.target.value })}
          />
        </Label>
        <div className="space-y-2">
          <p className="font-medium text-slate-400 text-xs">Ripetizione</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Ripetizione">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                aria-pressed={same(draft.days, p.days)}
                className={chip(same(draft.days, p.days))}
                onClick={() => set({ days: p.days })}
              >
                {p.label}
              </button>
            ))}
          </div>
          <DayPills days={draft.days} onToggle={toggleDay} size="md" />
        </div>
        {once && (
          <Label text="Data">
            <input
              type="date"
              className={field}
              value={draft.date ?? defaultDate(draft.time, new Date())}
              onChange={(e) => set({ date: e.target.value || null })}
            />
          </Label>
        )}
        <label className="flex items-center gap-2 text-slate-300 text-sm">
          <Checkbox checked={draft.sound} onChange={(v) => set({ sound: v })} />
          Suono della notifica
        </label>
      </div>
    </Modal>
  )
}

/** Sveglie con notifica di sistema: singole o ricorrenti. */
export function AlarmsView() {
  const toast = useToast()
  const [alarms, setAlarms] = useState<Alarm[] | null>(null)
  const [now, setNow] = useState(() => new Date())
  const [editing, setEditing] = useState<{
    alarm: Alarm
    isNew: boolean
  } | null>(null)
  const [removing, setRemoving] = useState<Alarm | null>(null)

  const load = useCallback(async () => {
    try {
      setAlarms(await window.desktop.alarms.list())
    } catch {
      toast('error', 'Impossibile leggere le sveglie.')
    }
  }, [toast])

  useEffect(() => {
    void load()
    const off = window.desktop.onAlarmsChanged(() => void load())
    const tick = setInterval(() => setNow(new Date()), 1000)
    return () => {
      off()
      clearInterval(tick)
    }
  }, [load])

  const sorted = useMemo(() => {
    const list = alarms ?? []
    const key = (a: Alarm) =>
      a.enabled ? (nextOccurrence(a, now)?.getTime() ?? Number.MAX_SAFE_INTEGER - 1) : Number.MAX_SAFE_INTEGER
    return [...list].sort((a, b) => key(a) - key(b) || a.time.localeCompare(b.time))
  }, [alarms, now])

  const next = useMemo(() => {
    let best: { alarm: Alarm; at: Date } | null = null
    for (const a of alarms ?? []) {
      if (!a.enabled) continue
      const at = nextOccurrence(a, now)
      if (at && (!best || at < best.at)) best = { alarm: a, at }
    }
    return best
  }, [alarms, now])

  const persist = async (alarm: Alarm): Promise<boolean> => {
    try {
      // Una sveglia singola senza data suona alla prossima occorrenza dell'orario.
      const ready =
        alarm.days.length === 0 && !alarm.date
          ? { ...alarm, date: defaultDate(alarm.time, new Date()) }
          : alarm
      await window.desktop.alarms.save(ready)
      await load()
      return true
    } catch {
      toast('error', 'Salvataggio non riuscito.')
      return false
    }
  }

  const save = async (alarm: Alarm) => {
    if (alarm.days.length === 0) {
      const date = alarm.date ?? defaultDate(alarm.time, new Date())
      if (nextOccurrence({ ...alarm, date }, new Date()) === null && alarm.enabled) {
        toast('error', 'Quell’orario è già passato: scegli una data futura.')
        return
      }
    }
    if (await persist({ ...alarm, enabled: true })) {
      setEditing(null)
      toast('success', 'Sveglia salvata.')
    }
  }

  const toggle = (alarm: Alarm, on: boolean) => {
    // Riattivando una sveglia singola ormai passata si fissa la prossima occorrenza.
    const refreshed =
      on && alarm.days.length === 0 && nextOccurrence({ ...alarm, enabled: true }, new Date()) === null
        ? { ...alarm, date: defaultDate(alarm.time, new Date()) }
        : alarm
    void persist({ ...refreshed, enabled: on })
  }

  const test = (alarm: Alarm) =>
    void window.desktop.alarms
      .test(alarm)
      .then(() => toast('success', 'Notifica inviata: controlla il centro notifiche del sistema.'))
      .catch(() => toast('error', 'Impossibile mostrare la notifica.'))

  // «Nuovo allarme» dal «+» della sidebar: apre subito la sveglia nuova.
  const [pendingCreate, setPendingCreate] = useAtom(pendingCreateAtom)
  useEffect(() => {
    if (pendingCreate !== 'alarm') return
    setPendingCreate(null)
    setEditing({
      alarm: newAlarm({
        time: new Date(Date.now() + 3_600_000).toTimeString().slice(0, 5),
      }),
      isNew: true,
    })
  }, [pendingCreate, setPendingCreate])

  const startNew = () =>
    setEditing({
      alarm: newAlarm({
        time: new Date(Date.now() + 3_600_000).toTimeString().slice(0, 5),
      }),
      isNew: true,
    })

  return (
    <div className="h-full space-y-5 overflow-y-auto px-6 py-5">
      <PageHeader
        title="Allarmi"
        text="Sveglie e countdown con notifica di sistema, singole o ricorrenti. Suonano anche con la finestra chiusa, finché Dev Hub resta in esecuzione nell'area di notifica."
      >
        <button type="button" className={btnPrimary} onClick={startNew}>
          <Plus size={15} /> Nuova sveglia
        </button>
      </PageHeader>

      <Hero now={now} next={next} />

      <h2 className="font-semibold text-slate-200">Sveglie</h2>

      {alarms && alarms.length === 0 ? (
        <Empty>
          <BellOff className="mx-auto mb-2" size={24} />
          Nessuna sveglia. Premi «Nuova sveglia» per crearne una.
        </Empty>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
          {sorted.map((a) => (
            <AlarmCard
              key={a.id}
              alarm={a}
              now={now}
              onToggle={(on) => toggle(a, on)}
              onEdit={() => setEditing({ alarm: a, isNew: false })}
              onDelete={() => setRemoving(a)}
              onTest={() => test(a)}
            />
          ))}
          <button
            type="button"
            onClick={startNew}
            className="flex min-h-40 flex-col items-center justify-center gap-2 border border-slate-700 border-dashed text-slate-500 hover:border-emerald-400 hover:text-emerald-400"
          >
            <Plus size={24} /> Nuova sveglia
          </button>
        </div>
      )}

      <CountdownSection now={now} />

      <PomodoroSection />

      {editing && (
        <AlarmEditor
          initial={editing.alarm}
          isNew={editing.isNew}
          onSave={save}
          onClose={() => setEditing(null)}
          onTest={test}
        />
      )}
      {removing && (
        <Confirm
          title="Eliminare la sveglia?"
          text={`La sveglia delle ${removing.time}${removing.label.trim() ? ` «${removing.label.trim()}»` : ''} verrà eliminata.`}
          confirmLabel="Elimina"
          danger
          onClose={() => setRemoving(null)}
          onConfirm={() => {
            const id = removing.id
            setRemoving(null)
            void window.desktop.alarms
              .remove(id)
              .then(load)
              .catch(() => toast('error', 'Eliminazione non riuscita.'))
          }}
        />
      )}
    </div>
  )
}
