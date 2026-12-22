import {
  addDays,
  atTime,
  type CalendarEvent,
  DAILY_CAPS,
  dateKey,
  dayEnd,
  dayIndex,
  dayStart,
  durationOf,
  type EventType,
  type FixedEdit,
  hasWeekTasks,
  isEmergencyCard,
  isTaskType,
  isWorkingDay,
  localDateTime,
  maxProjectsOf,
  overlaps,
  type PlannerProject,
  PRIORITY,
  projectType,
  type Settings,
  TYPE_LABELS,
  toMinutes,
  WEEKLY_MAX,
  weekDays,
} from './scheduler'

interface Interval {
  start: Date
  end: Date
}

export interface WeekInput {
  events: CalendarEvent[]
  projects: PlannerProject[]
  declinedFixed: string[]
}

export interface Conflict {
  id: string
  higher: CalendarEvent
  lower: CalendarEvent
}

const QUARTER = 15
const minutesOf = (interval: Interval) => (interval.end.getTime() - interval.start.getTime()) / 60_000

function subtract(intervals: Interval[], blocked: Interval): Interval[] {
  return intervals.flatMap((interval) => {
    if (blocked.end <= interval.start || blocked.start >= interval.end) return [interval]
    const result: Interval[] = []
    if (blocked.start > interval.start) result.push({ start: interval.start, end: blocked.start })
    if (blocked.end < interval.end) result.push({ start: blocked.end, end: interval.end })
    return result
  })
}

function roundUpToQuarter(date: Date): Date {
  const result = new Date(date)
  result.setSeconds(0, 0)
  const minute = result.getMinutes()
  const rounded = Math.ceil(minute / QUARTER) * QUARTER
  result.setMinutes(rounded)
  return result
}

function makeEvent(
  id: string,
  title: string,
  interval: Interval,
  type: EventType,
  extra: Partial<CalendarEvent> = {},
): CalendarEvent {
  return {
    id,
    title,
    start: localDateTime(interval.start),
    end: localDateTime(interval.end),
    type,
    source: 'auto',
    ...extra,
  }
}

export const isBackground = (event: CalendarEvent) => event.display === 'background'

/** Eventi generati dalle impostazioni: pause, preparazione, festivi e blocchi obbligatori. */
export function frameEvents(
  weekStart: Date,
  settings: Settings,
  declinedFixed: string[],
  fixedEdits: Record<string, FixedEdit> = {},
): CalendarEvent[] {
  const events: CalendarEvent[] = []
  for (const day of weekDays(settings, weekStart)) {
    const end = dayEnd(settings, day.index)
    if (day.holiday) {
      events.push(
        makeEvent(
          `holiday-${day.key}`,
          'Festivo',
          {
            start: atTime(day.date, dayStart(settings, day.index)),
            end: atTime(day.date, end),
          },
          'HOLIDAY',
          { display: 'background' },
        ),
      )
      continue
    }
    if (toMinutes(settings.lunchEnd) > toMinutes(settings.lunchStart))
      events.push(
        makeEvent(
          `lunch-${day.key}`,
          'Pausa pranzo',
          {
            start: atTime(day.date, settings.lunchStart),
            end: atTime(day.date, settings.lunchEnd),
          },
          'BREAK',
          { display: 'background' },
        ),
      )
    if (settings.setupMinutes > 0) {
      const start = atTime(day.date, dayStart(settings, day.index))
      events.push(
        makeEvent(
          `setup-${day.key}`,
          'Preparazione postazione',
          {
            start,
            end: new Date(start.getTime() + settings.setupMinutes * 60_000),
          },
          'SETUP',
          { display: 'background' },
        ),
      )
    }
    for (const block of settings.fixedBlocks.filter((item) => item.day === day.index)) {
      const id = `fixed-${block.id}-${day.key}`
      // Una modifica salvata vale solo per questa occorrenza: il blocco ricorrente resta com'è.
      const edit: FixedEdit | undefined = fixedEdits[id]
      events.push(
        makeEvent(
          id,
          edit?.title ?? block.title,
          edit
            ? { start: new Date(edit.start), end: new Date(edit.end) }
            : { start: atTime(day.date, block.start), end: atTime(day.date, block.end) },
          'FIXED',
          { declined: declinedFixed.includes(id), meetLink: edit ? edit.meetLink : block.meetLink },
        ),
      )
    }
  }
  return events
}

/** Un evento occupa il calendario se non è di sfondo e non è stato rifiutato. */
export const occupies = (event: CalendarEvent) => !isBackground(event) && !event.declined

export function workWindow(settings: Settings, date: Date): Interval[] {
  if (!isWorkingDay(settings, date)) return []
  const index = dayIndex(date)
  let free: Interval[] = [
    {
      start: atTime(date, dayStart(settings, index)),
      end: atTime(date, dayEnd(settings, index)),
    },
  ]
  free = subtract(free, {
    start: atTime(date, settings.lunchStart),
    end: atTime(date, settings.lunchEnd),
  })
  if (settings.setupMinutes > 0) {
    const start = atTime(date, dayStart(settings, index))
    free = subtract(free, {
      start,
      end: new Date(start.getTime() + settings.setupMinutes * 60_000),
    })
  }
  return free
}

/** Intervalli liberi di un giorno, escludendo gli eventi indicati e il passato. */
export function freeIntervals(
  settings: Settings,
  date: Date,
  blockers: CalendarEvent[],
  from?: Date,
): Interval[] {
  let free = workWindow(settings, date)
  for (const event of blockers.filter(occupies))
    free = subtract(free, {
      start: new Date(event.start),
      end: new Date(event.end),
    })
  if (from) {
    const earliest = roundUpToQuarter(from)
    free = subtract(free, { start: atTime(date, 0), end: earliest })
  }
  // Unità minima di uno slot: 15 minuti; gli avanzi più corti non si usano.
  return free.filter((interval) => minutesOf(interval) >= QUARTER)
}

/** Controlla che lo slot rispetti orari lavorativi, pausa e preparazione. */
export function withinWorkingHours(settings: Settings, event: CalendarEvent): boolean {
  const start = new Date(event.start)
  const end = new Date(event.end)
  if (!(start < end) || dateKey(start) !== dateKey(end)) return false
  return workWindow(settings, start).some((interval) => interval.start <= start && interval.end >= end)
}

/** Coppie di slot sovrapposti che l'utente deve risolvere. */
export function findConflicts(events: CalendarEvent[]): Conflict[] {
  const active = events.filter(occupies).sort((a, b) => a.start.localeCompare(b.start))
  const conflicts: Conflict[] = []
  for (let left = 0; left < active.length; left += 1)
    for (let right = left + 1; right < active.length; right += 1) {
      const a = active[left]
      const b = active[right]
      if (b.start >= a.end) break
      if (!overlaps(a, b)) continue
      const [higher, lower] = PRIORITY[a.type] <= PRIORITY[b.type] ? [a, b] : [b, a]
      conflicts.push({ id: `${higher.id}|${lower.id}`, higher, lower })
    }
  return conflicts
}

function dailyMinutes(events: CalendarEvent[], type: EventType, date: Date, exceptId?: string) {
  return events
    .filter(
      (event) =>
        event.type === type &&
        event.id !== exceptId &&
        !event.declined &&
        dateKey(new Date(event.start)) === dateKey(date),
    )
    .reduce((total, event) => total + durationOf(event), 0)
}

/** Un task non può coincidere con una riunione: restituisce il motivo se il task la sovrappone. */
export function meetingClash(candidate: CalendarEvent, events: CalendarEvent[]): string | undefined {
  if (!isTaskType(candidate.type)) return undefined
  const meeting = events.find(
    (event) =>
      event.id !== candidate.id && occupies(event) && event.type === 'MEETING' && overlaps(event, candidate),
  )
  return meeting
    ? `Il task si sovrappone al meeting "${meeting.title}": riunioni e task non possono coincidere.`
    : undefined
}

/**
 * Valida uno slot inserito/spostato manualmente. L'orario non viene mai modificato:
 * se esiste già uno slot di priorità superiore l'inserimento è rifiutato.
 */
export function validateManual(
  candidate: CalendarEvent,
  events: CalendarEvent[],
  settings: Settings,
): string | undefined {
  if (candidate.type === 'VACATION') {
    if (!isWorkingDay(settings, new Date(candidate.start)))
      return 'Il giorno selezionato non è lavorativo o è festivo.'
    return undefined
  }
  // Un permesso può cadere anche fuori dall'orario di lavoro (es. entrata posticipata): deve solo essere un intervallo valido nello stesso giorno.
  if (candidate.type === 'LEAVE') {
    if (
      !(new Date(candidate.start) < new Date(candidate.end)) ||
      dateKey(new Date(candidate.start)) !== dateKey(new Date(candidate.end))
    )
      return 'Il permesso deve iniziare prima di finire, nello stesso giorno.'
  } else if (!withinWorkingHours(settings, candidate))
    return 'Lo slot deve rientrare negli orari lavorativi, fuori da pausa pranzo, preparazione postazione e festivi.'
  const others = events.filter((event) => event.id !== candidate.id && occupies(event))
  const clash = meetingClash(candidate, events)
  if (clash) return clash
  const higher = others.find(
    (event) => overlaps(event, candidate) && PRIORITY[event.type] < PRIORITY[candidate.type],
  )
  if (higher)
    return `Lo slot si sovrappone a "${higher.title}" (${TYPE_LABELS[higher.type]}), che ha priorità superiore.`
  const cap = DAILY_CAPS[candidate.type]
  if (cap !== undefined) {
    const used = dailyMinutes(events, candidate.type, new Date(candidate.start), candidate.id)
    if (used + durationOf(candidate) > cap)
      return `Limite giornaliero di ${cap / 60} h per ${TYPE_LABELS[candidate.type]} superato.`
  }
  if (candidate.type === 'EMERGENCY') {
    const sameDay = events.some(
      (event) =>
        event.type === 'EMERGENCY' &&
        event.id !== candidate.id &&
        dateKey(new Date(event.start)) === dateKey(new Date(candidate.start)),
    )
    if (sameDay) return 'È consentito un solo slot di emergenza al giorno.'
  }
  return undefined
}

/** Dove inserire per primo nel giorno lo slot, rispetto agli eventi che lo bloccano. */
function firstFit(intervals: Interval[], duration: number): Interval | undefined {
  const slot = intervals.find((interval) => minutesOf(interval) >= duration)
  if (!slot) return undefined
  return {
    start: slot.start,
    end: new Date(slot.start.getTime() + duration * 60_000),
  }
}

function remainingDays(settings: Settings, weekStart: Date, now: Date, fromDate?: Date) {
  return weekDays(settings, weekStart).filter(
    (day) =>
      !day.holiday &&
      atTime(day.date, dayEnd(settings, day.index)) > now &&
      (!fromDate || day.key >= dateKey(fromDate)),
  )
}

/** Sposta uno slot di bassa priorità nel primo spazio completamente libero. */
function relocate(
  event: CalendarEvent,
  events: CalendarEvent[],
  settings: Settings,
  weekStart: Date,
  now: Date,
): CalendarEvent | undefined {
  const duration = durationOf(event)
  const blockers = events.filter((item) => item.id !== event.id)
  const original = new Date(event.start)
  const days = remainingDays(settings, weekStart, now)
  const ordered = [
    ...days.filter((day) => day.key >= dateKey(original)),
    ...days.filter((day) => day.key < dateKey(original)),
  ]
  for (const day of ordered) {
    const free = freeIntervals(settings, day.date, blockers, now)
    const cap = DAILY_CAPS[event.type]
    if (cap !== undefined && dailyMinutes(blockers, event.type, day.date) + duration > cap) continue
    const fit = firstFit(free, duration)
    if (fit)
      return {
        ...event,
        start: localDateTime(fit.start),
        end: localDateTime(fit.end),
      }
  }
  return undefined
}

/** Inserisce automaticamente uno slot P3 nel primo spazio libero (max 2 h al giorno). */
export function placeP3(
  project: PlannerProject,
  events: CalendarEvent[],
  settings: Settings,
  weekStart: Date,
  now: Date,
): CalendarEvent[] {
  const duration = project.durationMinutes ?? 60
  const days = remainingDays(settings, weekStart, now)
  const used = (date: Date) => dailyMinutes(events, 'PROJECT_P3', date)
  const sorted = [...days].sort((a, b) => used(a.date) - used(b.date) || a.index - b.index)
  const make = (interval: Interval) =>
    makeEvent(`p3-${crypto.randomUUID()}`, project.name, interval, 'PROJECT_P3', { projectId: project.id })
  // Prima un blocco unico; se non c'è, lo slot si spezza in pezzi da almeno 15 minuti (unità minima).
  for (const day of sorted) {
    if (used(day.date) + duration > 120) continue
    const fit = firstFit(freeIntervals(settings, day.date, events, now), duration)
    if (fit) return [make(fit)]
  }
  const pieces: Interval[] = []
  let left = duration
  for (const day of [...days].sort((a, b) => a.index - b.index)) {
    if (left <= 0) break
    const room = Math.min(left, 120 - used(day.date))
    const free = freeIntervals(settings, day.date, events, now)
    const taken = takeFromStart(free, Math.floor(room / QUARTER) * QUARTER)
    pieces.push(...taken)
    left -= taken.reduce((sum, item) => sum + minutesOf(item), 0)
  }
  return left > 0 ? [] : pieces.map(make)
}

/**
 * Ripartisce il budget settimanale di una priorità (P1 o P2) tra i suoi progetti.
 * Il totale è la somma dei budget indicati a mano (mai oltre il massimo); il minimo vale solo
 * se nessun progetto ha un budget, altrimenti è solo un avviso di `regeneratePlan`.
 * Ogni progetto ne riceve una quota proporzionale al proprio budget (senza budget: la media), a blocchi da 15 min.
 */
export function shareTargets(projects: PlannerProject[], min: number, max: number): Map<string, number> {
  const result = new Map<string, number>()
  if (!projects.length) return result
  const explicit = projects.map((p) => p.budgetMinutes ?? 0).filter((v) => v > 0)
  const sum = explicit.reduce((a, b) => a + b, 0)
  const total = Math.min(max, sum > 0 ? sum : min)
  const fallback = explicit.length ? sum / explicit.length : 1
  const weights = projects.map((p) => ((p.budgetMinutes ?? 0) > 0 ? (p.budgetMinutes as number) : fallback))
  const weightSum = weights.reduce((a, b) => a + b, 0)
  projects.forEach((p, i) => {
    result.set(p.id, Math.floor((total * (weights[i] ?? 0)) / weightSum / QUARTER) * QUARTER)
  })
  return result
}

export interface PlanResult {
  events: CalendarEvent[]
  alerts: string[]
}

/** Divide `total` minuti tra i giorni a blocchi da 15 min, in modo uniforme. */
function spreadEvenly(total: number, capacity: number[]): number[] {
  const quota = capacity.map(() => 0)
  let remaining = Math.floor(total / QUARTER) * QUARTER
  let progressed = true
  while (remaining > 0 && progressed) {
    progressed = false
    for (let index = 0; index < capacity.length && remaining > 0; index += 1) {
      if (quota[index] + QUARTER > capacity[index]) continue
      quota[index] += QUARTER
      remaining -= QUARTER
      progressed = true
    }
  }
  return quota
}

function takeFromStart(intervals: Interval[], requested: number): Interval[] {
  const selected: Interval[] = []
  let left = requested
  for (const interval of intervals) {
    if (left <= 0) break
    const length = Math.min(left, minutesOf(interval))
    if (length <= 0) continue
    selected.push({
      start: interval.start,
      end: new Date(interval.start.getTime() + length * 60_000),
    })
    left -= length
  }
  return selected
}

/**
 * "Rigenera piano": ridistribuisce solo gli slot automatici P1/P2/P3 futuri e
 * ricolloca gli slot "Altro" in conflitto. Permessi, ferie, meeting, emergenze e
 * slot forzati manualmente non vengono toccati.
 */
export function regeneratePlan(
  week: WeekInput,
  frame: CalendarEvent[],
  settings: Settings,
  weekStart: Date,
  now: Date,
): PlanResult {
  const alerts: string[] = []
  const isFutureAuto = (event: CalendarEvent) =>
    event.source === 'auto' &&
    new Date(event.start) >= now &&
    ['PROJECT_P1', 'PROJECT_P2', 'PROJECT_P3', 'EMERGENCY'].includes(event.type)
  let events = week.events.filter((event) => !isFutureAuto(event))
  const days = remainingDays(settings, weekStart, now)
  // Senza task assegnati un progetto non va a calendario.
  const plannable = week.projects.filter(hasWeekTasks)
  for (const project of week.projects.filter((item) => !hasWeekTasks(item)))
    alerts.push(
      `${project.priority} "${project.name}": nessun task assegnato, nessuno slot. Sceglilo in «Priorità progetti».`,
    )

  const allocateProject = (project: PlannerProject, total: number, dailyCap: number) => {
    const type = projectType(project.priority)
    const blockers = () => [...frame, ...events]
    const capacity = days.map((day) => {
      const free = freeIntervals(settings, day.date, blockers(), now).reduce(
        (sum, interval) => sum + minutesOf(interval),
        0,
      )
      return Math.max(0, Math.min(free, dailyCap - dailyMinutes(events, type, day.date)))
    })
    const quota = spreadEvenly(total, capacity)
    let placed = 0
    days.forEach((day, index) => {
      if (quota[index] <= 0) return
      const free = freeIntervals(settings, day.date, blockers(), now)
      takeFromStart(free, quota[index]).forEach((interval, part) => {
        events.push(
          makeEvent(`auto-${project.id}-${day.key}-${part}`, project.name, interval, type, {
            projectId: project.id,
          }),
        )
        placed += minutesOf(interval)
      })
    })
    return placed
  }

  // Card Emergenze: slot di tipo Emergenza dal primo spazio libero, nel turno della sua colonna e prima dei progetti.
  const placeEmergencies = (priority: 'P1' | 'P2' | 'P3') => {
    for (const card of plannable.filter((item) => isEmergencyCard(item) && item.priority === priority)) {
      for (const item of card.items ?? []) {
        let left = item.minutes
        days.forEach((day) => {
          if (left <= 0) return
          const free = freeIntervals(settings, day.date, [...frame, ...events], now)
          takeFromStart(free, left).forEach((interval, part) => {
            events.push(
              makeEvent(`auto-${card.id}-${item.id}-${day.key}-${part}`, item.title, interval, 'EMERGENCY', {
                projectId: card.id,
              }),
            )
            left -= minutesOf(interval)
          })
        })
        if (left > 0)
          alerts.push(
            `Emergenza "${item.title}": ${(left / 60).toFixed(2)} h non pianificate (calendario pieno).`,
          )
      }
    }
  }

  for (const priority of ['P1', 'P2'] as const) {
    placeEmergencies(priority)
    const type = projectType(priority)
    const dailyCap = DAILY_CAPS[type] ?? 120
    const group = plannable.filter((item) => item.priority === priority && !isEmergencyCard(item))
    const targets = shareTargets(group, settings.minBudgets[priority], WEEKLY_MAX[priority])
    const budgetSum = group.reduce((sum, item) => sum + (item.budgetMinutes ?? 0), 0)
    if (budgetSum > 0 && budgetSum < settings.minBudgets[priority])
      alerts.push(
        `${priority}: budget ${(budgetSum / 60).toFixed(1)} h sotto il minimo consigliato di ${(settings.minBudgets[priority] / 60).toFixed(1)} h.`,
      )
    for (const project of group) {
      const target = targets.get(project.id) ?? 0
      const already = events
        .filter((event) => event.projectId === project.id && event.type === type && !event.declined)
        .reduce((sum, event) => sum + durationOf(event), 0)
      const missing = Math.max(0, target - already)
      const placed = missing > 0 ? allocateProject(project, missing, dailyCap) : 0
      if (placed < missing)
        alerts.push(
          `${priority} "${project.name}": ${((missing - placed) / 60).toFixed(2)} h non pianificate (calendario pieno).`,
        )
    }
  }

  for (const priority of ['P1', 'P2', 'P3'] as const) {
    const count = week.projects.filter((item) => item.priority === priority && !isEmergencyCard(item)).length
    const limit = maxProjectsOf(settings, priority)
    if (count > limit)
      alerts.push(
        `${priority}: ${count} progetti in settimana, il limite è ${limit}. Rimuovine o aumenta il limite.`,
      )
  }

  placeEmergencies('P3')
  for (const project of plannable.filter((item) => item.priority === 'P3' && !isEmergencyCard(item))) {
    // Solo uno slot P3 già presente conta: un meeting collegato allo stesso progetto non lo sostituisce.
    const exists = events.some((event) => event.projectId === project.id && event.type === 'PROJECT_P3')
    if (exists) continue
    const placed = placeP3(project, [...frame, ...events], settings, weekStart, now)
    if (placed.length)
      events.push(
        ...placed.map((slot) => (project.linkedTaskId ? { ...slot, taskId: project.linkedTaskId } : slot)),
      )
    else
      alerts.push(
        `P3 "${project.name}": slot da ${project.durationMinutes ?? 60} min rimasto fuori dal calendario.`,
      )
  }

  // Task (Altro o di progetto) che coincidono con una riunione, o un «Altro» sotto una priorità superiore: si spostano.
  const taskInConflict = events.filter(
    (event) =>
      isTaskType(event.type) &&
      new Date(event.start) >= now &&
      [...frame, ...events].some(
        (other) =>
          other.id !== event.id &&
          occupies(other) &&
          (other.type === 'MEETING' || (event.type === 'CUSTOM' && PRIORITY[other.type] < PRIORITY.CUSTOM)) &&
          overlaps(other, event),
      ),
  )
  for (const item of taskInConflict) {
    const moved = relocate(item, [...frame, ...events], settings, weekStart, now)
    events = events.filter((event) => event.id !== item.id)
    if (moved) {
      events.push(moved)
      alerts.push(
        `${TYPE_LABELS[item.type]} "${item.title}" spostato a ${moved.start.slice(0, 10)} ${moved.start.slice(11, 16)}.`,
      )
    } else alerts.push(`${TYPE_LABELS[item.type]} "${item.title}" rimasto fuori dal calendario.`)
  }

  return { events, alerts }
}

/**
 * Dopo l'inserimento di uno slot di priorità superiore, gli slot "Altro"
 * sovrapposti vengono spostati automaticamente (con segnalazione).
 */
export function displaceCustom(
  inserted: CalendarEvent,
  events: CalendarEvent[],
  frame: CalendarEvent[],
  settings: Settings,
  weekStart: Date,
  now: Date,
): { events: CalendarEvent[]; messages: string[] } {
  if (inserted.type === 'CUSTOM') return { events, messages: [] }
  let next = events
  const messages: string[] = []
  const hit = events.filter(
    (event) =>
      event.type === 'CUSTOM' &&
      event.id !== inserted.id &&
      (inserted.type === 'VACATION'
        ? dateKey(new Date(event.start)) === dateKey(new Date(inserted.start))
        : overlaps(event, inserted)),
  )
  for (const item of hit) {
    const moved = relocate(item, [...frame, ...next], settings, weekStart, now)
    next = next.filter((event) => event.id !== item.id)
    if (moved) {
      next = [...next, moved]
      messages.push(
        `"${item.title}" (Altro) spostato a ${moved.start.slice(0, 10)} ${moved.start.slice(11, 16)}.`,
      )
    } else messages.push(`"${item.title}" (Altro) rimosso: nessuno spazio libero in settimana.`)
  }
  return { events: next, messages }
}

export interface TaskDisplacement {
  events: CalendarEvent[]
  messages: string[]
  /** Motivo per cui la riunione non si salva: un task non trova uno spazio libero. */
  error?: string
}

/**
 * Una riunione ha la precedenza sui task: quelli che la sovrappongono si spostano nel primo spazio libero
 * della settimana, con segnalazione. Se uno non trova posto la riunione non si salva e nulla viene spostato.
 */
export function displaceTasks(
  meeting: CalendarEvent,
  events: CalendarEvent[],
  frame: CalendarEvent[],
  settings: Settings,
  weekStart: Date,
  now: Date,
): TaskDisplacement {
  let next = events
  const messages: string[] = []
  const hits = events.filter(
    (event) =>
      event.id !== meeting.id && isTaskType(event.type) && occupies(event) && overlaps(event, meeting),
  )
  for (const item of hits) {
    const moved = relocate(item, [...frame, ...next], settings, weekStart, now)
    if (!moved)
      return {
        events,
        messages: [],
        error: `Nessuno spazio libero nella settimana per spostare "${item.title}" (${TYPE_LABELS[item.type]}): la riunione non è stata salvata.`,
      }
    next = [...next.filter((event) => event.id !== item.id), moved]
    messages.push(
      `"${item.title}" (${TYPE_LABELS[item.type]}) spostato a ${moved.start.slice(0, 10)} ${moved.start.slice(11, 16)}.`,
    )
  }
  return { events: next, messages }
}

export function vacationInterval(settings: Settings, date: Date): Interval {
  return {
    start: atTime(date, dayStart(settings, dayIndex(date))),
    end: atTime(date, dayEnd(settings, dayIndex(date))),
  }
}

/** Minuti dell'evento senza la pausa pranzo (ferie e permessi la attraversano; la preparazione invece conta). */
function workMinutes(event: Pick<CalendarEvent, 'start' | 'end'>, settings?: Settings): number {
  const total = durationOf(event)
  if (!settings) return total
  const day = new Date(event.start)
  const lunchStart = atTime(day, settings.lunchStart).getTime()
  const lunchEnd = atTime(day, settings.lunchEnd).getTime()
  const overlap = Math.min(new Date(event.end).getTime(), lunchEnd) - Math.max(day.getTime(), lunchStart)
  return total - Math.max(0, overlap) / 60_000
}

/**
 * Ore occupate della settimana: unione di tutti gli slot (preparazione e festivi compresi,
 * senza doppioni dove si sovrappongono, ad esempio ferie sopra la preparazione) meno la pausa pranzo.
 */
export function occupiedMinutes(events: CalendarEvent[], settings: Settings): number {
  const busy = events
    .filter((event) => event.type !== 'BREAK' && !event.declined && (occupies(event) || isBackground(event)))
    .map((event) => ({ start: event.start, end: event.end }))
    .sort((a, b) => a.start.localeCompare(b.start))
  const merged: { start: string; end: string }[] = []
  for (const item of busy) {
    const last = merged.at(-1)
    if (!last || item.start > last.end) merged.push({ ...item })
    else if (item.end > last.end) last.end = item.end
  }
  return merged.reduce((sum, item) => sum + workMinutes(item, settings), 0)
}

export function minutesByType(events: CalendarEvent[], settings?: Settings): Record<string, number> {
  const totals: Record<string, number> = {}
  for (const event of events.filter(occupies))
    totals[event.type] = (totals[event.type] ?? 0) + workMinutes(event, settings)
  return totals
}

export { addDays }
