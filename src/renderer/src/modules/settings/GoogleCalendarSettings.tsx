import { GCAL_INTERVALS, type GcalCalendar, icalUrlError } from '@shared/google-calendar'
import { Pencil } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  field,
  iconBtn,
  Label,
  ListRow,
  listBox,
  SectionTitle,
  useToast,
} from '../../components/ui'
import { useGcal } from '../planner/useGcal'

const INTERVAL_LABEL: Record<number, string> = {
  0: 'Solo col tasto',
  15: 'Ogni 15 minuti',
  30: 'Ogni 30 minuti',
  60: 'Ogni ora',
}

type Form = { id?: string; name: string; url: string; enabled: boolean }

/** Impostazioni → Calendario: importazione facoltativa dei calendari Google tramite indirizzo iCal segreto. */
export function GoogleCalendarSettings() {
  const { state } = useGcal()
  const toast = useToast()
  const [form, setForm] = useState<Form | null>(null)
  const [busy, setBusy] = useState(false)

  if (!state) return null

  const run = async (action: () => Promise<unknown>, success?: string) => {
    setBusy(true)
    try {
      await action()
      if (success) toast('success', success)
      return true
    } catch (error) {
      toast('error', error instanceof Error ? error.message : String(error))
      return false
    } finally {
      setBusy(false)
    }
  }

  const setOptions = (enabled: boolean, interval: number) =>
    void run(() => window.desktop.gcal.setOptions(enabled, interval))

  // Per un calendario esistente l'URL vuoto significa «tieni quello salvato».
  const urlError = form && (form.url.trim() || !form.id) ? icalUrlError(form.url) : null

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!form || urlError) return
    const ok = await run(
      () =>
        window.desktop.gcal.saveCalendar({
          id: form.id,
          name: form.name,
          enabled: form.enabled,
          url: form.url.trim() || null,
        }),
      'Calendario salvato.',
    )
    if (ok) setForm(null)
  }

  const remove = async (calendar: GcalCalendar) => {
    const confirmed = await askConfirm({
      title: 'Rimuovere il calendario?',
      text: `«${calendar.name}» e i suoi eventi importati spariranno da Dev Hub. Su Google non cambia nulla.`,
      confirmLabel: 'Rimuovi',
      danger: true,
    })
    if (confirmed) void run(() => window.desktop.gcal.removeCalendar(calendar.id), 'Calendario rimosso.')
  }

  return (
    <section aria-label="Google Calendar" className="mt-8 space-y-4">
      <SectionTitle>Google Calendar</SectionTitle>
      <p className="text-slate-400 text-xs">
        Importa in sola lettura gli eventi dei tuoi calendari Google come meeting nel Planner. Serve
        l'«Indirizzo segreto in formato iCal» (Google Calendar → Impostazioni del calendario → Integra
        calendario): resta cifrato su questo computer e non entra nel backup. Gli eventi ricorrenti e di
        giornata intera non vengono importati.
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={state.enabled}
          disabled={busy}
          onChange={(e) => setOptions(e.target.checked, state.intervalMinutes)}
        />
        Sincronizza Google Calendar
      </label>
      {state.enabled && (
        <>
          <Label text="Sincronizzazione automatica" className="max-w-xs">
            <select
              className={field}
              value={state.intervalMinutes}
              disabled={busy}
              onChange={(e) => setOptions(true, Number(e.target.value))}
            >
              {GCAL_INTERVALS.map((value) => (
                <option key={value} value={value}>
                  {INTERVAL_LABEL[value]}
                </option>
              ))}
            </select>
          </Label>
          <p className="text-slate-400 text-xs">
            Ultima sincronizzazione:{' '}
            {state.lastSyncAt
              ? `${new Date(state.lastSyncAt).toLocaleString('it-IT')} — ${state.lastCount} eventi`
              : 'mai'}
          </p>
          {state.lastErrors.map((error) => (
            <p key={error} className="text-red-300 text-xs">
              {error}
            </p>
          ))}
          {state.calendars.length > 0 && (
            <ul className={listBox}>
              {state.calendars.map((calendar) => (
                <ListRow
                  key={calendar.id}
                  title={calendar.name}
                  subtitle={calendar.enabled ? 'Attivo' : 'Disattivato'}
                  deleteLabel="Rimuovi il calendario"
                  onDelete={() => void remove(calendar)}
                  actions={
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Modifica ${calendar.name}`}
                      onClick={() => setForm({ ...calendar, url: '' })}
                    >
                      <Pencil size={14} />
                    </button>
                  }
                />
              ))}
            </ul>
          )}
          {form ? (
            <form onSubmit={(e) => void save(e)} className="max-w-xl space-y-3">
              <Label text="Nome">
                <input
                  className={field}
                  value={form.name}
                  maxLength={80}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Label>
              <Label
                text={
                  form.id
                    ? 'Indirizzo iCal segreto (vuoto = mantieni quello salvato)'
                    : 'Indirizzo iCal segreto'
                }
              >
                <input
                  className={field}
                  type="password"
                  autoComplete="off"
                  placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
                  value={form.url}
                  onChange={(e) => setForm({ ...form, url: e.target.value })}
                />
              </Label>
              {urlError && form.url.trim() && <p className="text-red-300 text-xs">{urlError}</p>}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                />
                Includi nella sincronizzazione
              </label>
              <div className="flex gap-2">
                <button type="submit" className={btnPrimary} disabled={busy || Boolean(urlError)}>
                  Salva
                </button>
                <button type="button" className={btnSecondary} onClick={() => setForm(null)}>
                  Annulla
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              className={btnSecondary}
              onClick={() => setForm({ name: '', url: '', enabled: true })}
            >
              Aggiungi calendario
            </button>
          )}
        </>
      )}
    </section>
  )
}
