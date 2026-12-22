import { describe, expect, it } from 'vitest'
import { scheduleMeetingInWeeks } from '../src/shared/planner/meeting-schedule'
import {
  displaceTasks,
  findConflicts,
  frameEvents,
  meetingClash,
  regeneratePlan,
  validateManual,
} from '../src/shared/planner/scheduleEngine'
import {
  type CalendarEvent,
  DEFAULT_SETTINGS,
  getMonday,
  isTaskType,
  keepsKind,
  localDateTime,
  normalizeFixedEdits,
  overlaps,
  type PlannerProject,
  weekKey,
} from '../src/shared/planner/scheduler'

// Lunedì 7 dicembre 2026 (ora locale).
const monday = getMonday(new Date(2026, 11, 7, 12))
const frame = frameEvents(monday, DEFAULT_SETTINGS, [])
const at = (day: number, hour: number, minute = 0) => localDateTime(new Date(2026, 11, day, hour, minute))
const ev = (
  id: string,
  type: CalendarEvent['type'],
  start: string,
  end: string,
  title = id,
): CalendarEvent => ({ id, title, type, source: 'manual', start, end })

describe('riunioni e task', () => {
  it('riconosce i task e il filtro del calendario', () => {
    expect(isTaskType('CUSTOM')).toBe(true)
    expect(isTaskType('PROJECT_P2')).toBe(true)
    expect(isTaskType('EMERGENCY')).toBe(true)
    expect(isTaskType('MEETING')).toBe(false)
    expect(isTaskType('VACATION')).toBe(false)
    expect(keepsKind('all', 'MEETING')).toBe(true)
    expect(keepsKind('meetings', 'CUSTOM')).toBe(false)
    expect(keepsKind('meetings', 'FIXED')).toBe(true)
    expect(keepsKind('tasks', 'MEETING')).toBe(false)
    expect(keepsKind('tasks', 'PROJECT_P1')).toBe(true)
    // «Altro» non è un task: nel filtro Task è solo occupato, come le riunioni nel filtro Riunioni.
    expect(keepsKind('all', 'CUSTOM')).toBe(true)
    expect(keepsKind('tasks', 'CUSTOM')).toBe(false)
  })

  it('un task non può coincidere con una riunione', () => {
    const meeting = ev('m', 'MEETING', at(7, 10), at(7, 11), 'Call cliente')
    const task = ev('c', 'CUSTOM', at(7, 10, 30), at(7, 11, 30), 'Lavoro')
    expect(meetingClash(task, [meeting, task])).toContain('Call cliente')
    expect(meetingClash(meeting, [meeting])).toBeUndefined()
    expect(validateManual({ ...task, id: 'nuovo' }, [meeting], DEFAULT_SETTINGS)).toContain('Call cliente')
  })

  it('una riunione sposta i task sovrapposti nel primo spazio libero', () => {
    const custom = ev('c', 'CUSTOM', at(7, 11), at(7, 12), 'Altro')
    const p1 = ev('p', 'PROJECT_P1', at(7, 14), at(7, 15), 'Progetto')
    const meeting = ev('m', 'MEETING', at(7, 11, 30), at(7, 12, 30), 'Riunione')
    const events = [custom, p1, meeting]
    // Stand-up 10:00–10:30 fisso: il primo spazio libero del task è dopo di lui.
    const settings = {
      ...DEFAULT_SETTINGS,
      fixedBlocks: [{ id: 'fb-2', day: 0, start: '10:00', end: '10:30', title: 'Stand-up' }],
    }
    const fixed = frameEvents(monday, settings, [])
    const result = displaceTasks(meeting, events, fixed, settings, monday, new Date(2026, 11, 7, 8))
    expect(result.error).toBeUndefined()
    expect(result.messages).toHaveLength(1)
    const moved = result.events.find((item) => item.id === 'c')
    expect(moved?.start).toBe(at(7, 10, 30))
    expect(findConflicts([...fixed, ...result.events])).toEqual([])
    expect(
      result.events.filter((item) => isTaskType(item.type)).some((item) => overlaps(item, meeting)),
    ).toBe(false)
  })

  it('se un task non trova spazio la riunione non si salva e nulla viene spostato', () => {
    const custom = ev('c', 'CUSTOM', at(7, 11), at(7, 12), 'Altro')
    const meeting = ev('m', 'MEETING', at(7, 9), at(7, 18), 'Giornata')
    // Il resto della settimana è occupato da riunioni: il task non ha dove andare.
    const busy = [8, 9, 10, 11].map((day) => ev(`b${day}`, 'MEETING', at(day, 9), at(day, 18)))
    const events = [custom, meeting, ...busy]
    const result = displaceTasks(meeting, events, frame, DEFAULT_SETTINGS, monday, new Date(2026, 11, 7, 8))
    expect(result.error).toContain('Nessuno spazio libero')
    expect(result.events).toBe(events)
  })

  it('Genera piano non mette task sopra le riunioni', () => {
    // Fuori dallo «Stand-up» obbligatorio delle 10:00: lì la riunione è già in conflitto per scelta dell'utente.
    const meeting = ev('m', 'MEETING', at(7, 11), at(7, 12), 'Cliente')
    const projects: PlannerProject[] = [
      {
        id: 'alfa',
        name: 'Alfa',
        description: '',
        priority: 'P1',
        taskIds: ['t1'],
        budgetMinutes: 300,
      },
    ]
    const result = regeneratePlan(
      { events: [meeting], projects, declinedFixed: [] },
      frame,
      DEFAULT_SETTINGS,
      monday,
      new Date(2026, 11, 7, 8),
    )
    const tasks = result.events.filter((item) => isTaskType(item.type))
    expect(tasks.length).toBeGreaterThan(0)
    expect(tasks.some((item) => overlaps(item, meeting))).toBe(false)
    expect(findConflicts([...frame, ...result.events])).toEqual([])
  })

  it('la settimana corrente accetta riunioni anche sui giorni già passati', () => {
    const now = new Date(2026, 11, 11, 15)
    const result = scheduleMeetingInWeeks(
      { title: 'Call dimenticata', from: '2026-12-07', start: '10:00', end: '10:30' },
      { weeks: {}, settings: DEFAULT_SETTINGS, now, appProjectIds: [] },
    )
    expect(result.eventId).not.toBeNull()
    expect(result.weeks[weekKey(monday)]?.events).toHaveLength(1)
  })

  it('le settimane passate accettano le riunioni, senza sola lettura', () => {
    const now = new Date(2026, 11, 11, 15)
    const result = scheduleMeetingInWeeks(
      { title: 'Call vecchia', from: '2026-11-30', start: '10:00', end: '10:30' },
      { weeks: {}, settings: DEFAULT_SETTINGS, now, appProjectIds: [] },
    )
    expect(result.eventId).not.toBeNull()
    expect(result.messages.join(' ')).not.toContain('sola lettura')
  })
})

describe('eventi obbligatori modificabili per occorrenza', () => {
  // Blocchi di prova: lunedì «Planning settimanale» 09:15–10:00 (fb-1), martedì «Allineamento team» (fb-3).
  const withBlocks = {
    ...DEFAULT_SETTINGS,
    fixedBlocks: [
      { id: 'fb-1', day: 0, start: '09:15', end: '10:00', title: 'Planning settimanale' },
      { id: 'fb-3', day: 1, start: '09:15', end: '10:00', title: 'Allineamento team' },
    ],
  }
  const occurrence = 'fixed-fb-1-2026-12-07'

  it('una modifica cambia solo quell’occorrenza, il blocco ricorrente resta com’era', () => {
    const edited = frameEvents(monday, withBlocks, [], {
      [occurrence]: {
        title: 'Planning spostato',
        start: '2026-12-07T11:00:00',
        end: '2026-12-07T11:45:00',
        meetLink: 'https://meet.google.com/abc-defg-hij',
      },
    })
    const changed = edited.find((item) => item.id === occurrence)
    expect(changed?.title).toBe('Planning spostato')
    expect(changed?.start).toBe('2026-12-07T11:00:00')
    expect(changed?.end).toBe('2026-12-07T11:45:00')
    expect(changed?.meetLink).toBe('https://meet.google.com/abc-defg-hij')
    // Le altre settimane (qui il martedì dello stesso blocco) non cambiano.
    const other = edited.find((item) => item.id === 'fixed-fb-3-2026-12-08')
    expect(other?.start).toBe('2026-12-08T09:15:00')
  })

  it('senza modifiche il calendario obbligatori è quello di sempre', () => {
    expect(frameEvents(monday, withBlocks, [], {})).toEqual(frameEvents(monday, withBlocks, []))
  })

  it('normalizzazione: scarta le modifiche incomplete o con fine prima dell’inizio', () => {
    const clean = normalizeFixedEdits({
      ok: { title: ' Riunione ', start: '2026-12-07T10:00:00', end: '2026-12-07T11:00:00' },
      senzaTitolo: { title: '  ', start: '2026-12-07T10:00:00', end: '2026-12-07T11:00:00' },
      finePrima: { title: 'x', start: '2026-12-07T12:00:00', end: '2026-12-07T11:00:00' },
      rotto: 'nope',
    })
    expect(Object.keys(clean)).toEqual(['ok'])
    expect(clean.ok?.title).toBe('Riunione')
    expect(normalizeFixedEdits(null)).toEqual({})
  })
})
