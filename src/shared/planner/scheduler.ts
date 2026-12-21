export type ProjectPriority = 'P1' | 'P2' | 'P3'
/** Tipi di slot a calendario, in ordine di priorità decrescente. */
export type EventType =
  | 'VACATION'
  | 'LEAVE'
  | 'FIXED'
  | 'MEETING'
  | 'EMERGENCY'
  | 'PROJECT_P1'
  | 'PROJECT_P2'
  | 'PROJECT_P3'
  | 'CUSTOM'
  | 'BREAK'
  | 'SETUP'
  | 'HOLIDAY'

export type EventSource = 'manual' | 'auto'

export interface CalendarEvent {
  id: string
  title: string
  start: string
  end: string
  type: EventType
  /** manual = orario forzato dall'utente, auto = posizionato dal piano */
  source: EventSource
  projectId?: string
  /** Task su cui lavorare in questo slot (collegamento esplicito; altrimenti è dedotto dal piano). */
  taskId?: string
  /** Link della call (Meet, Teams, Zoom...) per gli slot meeting. */
  meetLink?: string
  /** Email dei colleghi invitati (scelti dalla rubrica), solo per gli slot meeting. */
  attendees?: string[]
  declined?: boolean
  display?: 'background'
  /** Evento importato da un calendario esterno: sola lettura, non salvato nella settimana. */
  origin?: 'google'
}

export interface PlannerProject {
  id: string
  /** Progetto dell'app (Project.id) a cui questa voce settimanale è collegata. */
  linkedProjectId?: string
  /** Task dell'app senza progetto (Task.id) pianificato come voce P3 a sé. */
  linkedTaskId?: string
  name: string
  description: string
  priority: ProjectPriority
  /** Budget settimanale in minuti (P1/P2) */
  budgetMinutes?: number
  /** Durata dello slot P3 in minuti (15-120) */
  durationMinutes?: number
  /** Task dell'app scelti per questa settimana, in ordine: solo loro riempiono gli slot del progetto. */
  taskIds?: string[]
  /** «emergency» = card Emergenze: non è un progetto dell'app, ha solo voci settimanali (`items`). */
  kind?: 'emergency'
  /** Task delle emergenze: nascono e muoiono nella settimana, non sono task dell'app. */
  items?: WeekItem[]
}

/** Task di emergenza della settimana (nome + durata). */
export interface WeekItem {
  id: string
  title: string
  minutes: number
}

export const isEmergencyCard = (project: PlannerProject): boolean => project.kind === 'emergency'

/** Minuti totali dei task di emergenza. */
export const emergencyMinutes = (project: PlannerProject): number =>
  (project.items ?? []).reduce((sum, item) => sum + item.minutes, 0)

/** Legge i task di emergenza salvati (dati vecchi o modificati a mano). */
export function normalizeWeekItems(raw: unknown): WeekItem[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item): WeekItem[] => {
    if (!item || typeof item !== 'object') return []
    const v = item as Record<string, unknown>
    if (typeof v.id !== 'string' || typeof v.title !== 'string' || !v.title.trim()) return []
    const minutes = typeof v.minutes === 'number' && Number.isFinite(v.minutes) ? Math.round(v.minutes) : 0
    if (minutes < 15) return []
    return [
      {
        id: v.id,
        title: v.title.trim().slice(0, 200),
        minutes: Math.min(minutes, 2400),
      },
    ]
  })
}

/** Un progetto entra nel calendario solo con almeno un task scelto (o se è esso stesso un task senza progetto);
 * la card Emergenze solo con almeno un task di emergenza. */
export const hasWeekTasks = (project: PlannerProject): boolean =>
  isEmergencyCard(project)
    ? (project.items?.length ?? 0) > 0
    : Boolean(project.linkedTaskId) || (project.taskIds?.length ?? 0) > 0

/** Legge gli id dei task scelti (dati vecchi o modificati a mano): solo stringhe, senza doppioni. */
export function normalizeTaskIds(raw: unknown): string[] {
  return Array.isArray(raw)
    ? [...new Set(raw.filter((id): id is string => typeof id === 'string' && id !== ''))]
    : []
}

/** Modifica di una singola occorrenza di un evento obbligatorio (il blocco ricorrente non cambia). */
export interface FixedEdit {
  title: string
  /** Orari completi, AAAA-MM-GGTHH:MM:SS, nello stesso giorno dell'occorrenza. */
  start: string
  end: string
  meetLink?: string
}

/** Legge le modifiche salvate (dati vecchi o modificati a mano): solo voci complete e con fine dopo inizio. */
export function normalizeFixedEdits(raw: unknown): Record<string, FixedEdit> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result: Record<string, FixedEdit> = {}
  for (const [id, value] of Object.entries(raw)) {
    if (!value || typeof value !== 'object') continue
    const v = value as Record<string, unknown>
    if (typeof v.title !== 'string' || !v.title.trim()) continue
    if (typeof v.start !== 'string' || typeof v.end !== 'string' || !(v.start < v.end)) continue
    result[id] = {
      title: v.title.trim().slice(0, 200),
      start: v.start,
      end: v.end,
      ...(typeof v.meetLink === 'string' && v.meetLink ? { meetLink: v.meetLink } : {}),
    }
  }
  return result
}

export interface FixedBlock {
  id: string
  day: number
  start: string
  end: string
  title: string
  /** Link permanente della call (Meet, Teams…): ogni occorrenza settimanale lo eredita. */
  meetLink?: string
}

export interface Settings {
  /** 0 = lunedì … 5 = sabato. La domenica non è mai lavorativa. */
  workDays: number[]
  workStart: string
  workEnd: string
  /** Orario di fine ridotto per giorni specifici (indice giorno → HH:MM) */
  shortDays: Record<string, string>
  lunchStart: string
  lunchEnd: string
  /** Minuti bloccati a inizio giornata per preparare la postazione */
  setupMinutes: number
  weeklyHours: number
  minBudgets: { P1: number; P2: number }
  /** Numero massimo di progetti per priorità in una settimana. */
  maxProjects: Record<ProjectPriority, number>
  holidays: string[]
  fixedBlocks: FixedBlock[]
}

export const DAY_NAMES = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato']

export const DURATION_OPTIONS = [15, 30, 45, 60, 75, 90, 105, 120]

export const PRIORITY: Record<EventType, number> = {
  VACATION: 1,
  LEAVE: 1,
  HOLIDAY: 1,
  FIXED: 2,
  MEETING: 2,
  EMERGENCY: 3,
  PROJECT_P1: 4,
  PROJECT_P2: 5,
  PROJECT_P3: 6,
  CUSTOM: 7,
  BREAK: 0,
  SETUP: 0,
}

/** Assenze: ferie, permessi e festivi non sono ore lavorate e restano fuori dai totali della retrospettiva. */
export const ABSENCE_TYPES: readonly EventType[] = ['VACATION', 'LEAVE', 'HOLIDAY']

export const isAbsence = (type: EventType): boolean => ABSENCE_TYPES.includes(type)

/** Task: attività di progetto, emergenze e slot «Altro». Non possono coincidere con una riunione. */
export const TASK_TYPES: readonly EventType[] = [
  'PROJECT_P1',
  'PROJECT_P2',
  'PROJECT_P3',
  'EMERGENCY',
  'CUSTOM',
]

export const isTaskType = (type: EventType): boolean => TASK_TYPES.includes(type)

/** Filtro del calendario: tutto, solo riunioni o solo task. */
export type KindFilter = 'all' | 'meetings' | 'tasks'

/**
 * Il filtro evidenzia solo l'altra famiglia; ferie, obbligatori e pause restano sempre visibili.
 * «Altro» (CUSTOM) non è un task: sta solo nel filtro «Tutti».
 */
export const keepsKind = (filter: KindFilter, type: EventType): boolean => {
  if (filter === 'all') return true
  if (type === 'CUSTOM') return false
  return filter === 'meetings' ? !isTaskType(type) : type !== 'MEETING'
}

/** Tipi che si possono inserire dalla vista Task: progetti ed emergenze, senza «Altro». */
export const TASK_CREATE_TYPES: EventType[] = TASK_TYPES.filter((type) => type !== 'CUSTOM')

export const TYPE_LABELS: Record<EventType, string> = {
  VACATION: 'Ferie',
  LEAVE: 'Permesso',
  HOLIDAY: 'Festivo',
  FIXED: 'Obbligatorio',
  MEETING: 'Meeting',
  EMERGENCY: 'Emergenza',
  PROJECT_P1: 'P1',
  PROJECT_P2: 'P2',
  PROJECT_P3: 'P3',
  CUSTOM: 'Altro',
  BREAK: 'Pausa',
  SETUP: 'Preparazione',
}

export const DAILY_CAPS: Partial<Record<EventType, number>> = {
  PROJECT_P1: 240,
  PROJECT_P2: 120,
  PROJECT_P3: 120,
  EMERGENCY: 120,
}

/** Limite di progetti per priorità (con le impostazioni salvate prima di questa opzione vale il valore predefinito). */
export const maxProjectsOf = (settings: Pick<Settings, 'maxProjects'>, priority: ProjectPriority): number =>
  settings.maxProjects?.[priority] ?? DEFAULT_MAX_PROJECTS[priority]

export const DEFAULT_MAX_PROJECTS: Record<ProjectPriority, number> = {
  P1: 2,
  P2: 3,
  P3: 8,
}

export const WEEKLY_MAX: { P1: number; P2: number } = { P1: 1200, P2: 600 }

export const DEFAULT_SETTINGS: Settings = {
  workDays: [0, 1, 2, 3, 4],
  workStart: '09:00',
  workEnd: '18:00',
  shortDays: { '4': '16:00' },
  lunchStart: '13:00',
  lunchEnd: '14:00',
  setupMinutes: 15,
  weeklyHours: 38,
  minBudgets: { P1: 600, P2: 360 },
  maxProjects: { ...DEFAULT_MAX_PROJECTS },
  holidays: [],
  fixedBlocks: [
    {
      id: 'fb-1',
      day: 0,
      start: '09:15',
      end: '10:00',
      title: 'Planning settimanale',
    },
    { id: 'fb-2', day: 0, start: '10:00', end: '10:30', title: 'Stand-up' },
    {
      id: 'fb-3',
      day: 1,
      start: '09:15',
      end: '10:00',
      title: 'Allineamento team',
    },
    {
      id: 'fb-4',
      day: 2,
      start: '09:15',
      end: '10:00',
      title: 'Allineamento team',
    },
    {
      id: 'fb-5',
      day: 3,
      start: '09:15',
      end: '10:00',
      title: 'Allineamento team',
    },
    {
      id: 'fb-6',
      day: 4,
      start: '15:30',
      end: '16:00',
      title: 'Review & retrospettiva',
    },
  ],
}

export function getMonday(date = new Date()): Date {
  const monday = new Date(date)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  return monday
}

export function dateKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const weekKey = dateKey

export function localDateTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${dateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}:00`
}

export function toMinutes(time: string): number {
  const [hours, minutes = 0] = time.split(':').map(Number)
  return hours * 60 + minutes
}

export function atTime(day: Date, time: string | number): Date {
  const total = typeof time === 'number' ? time : toMinutes(time)
  const result = new Date(day)
  result.setHours(Math.floor(total / 60), total % 60, 0, 0)
  return result
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}

export function dayIndex(date: Date): number {
  return (date.getDay() + 6) % 7
}

export function durationOf(event: Pick<CalendarEvent, 'start' | 'end'>): number {
  return (new Date(event.end).getTime() - new Date(event.start).getTime()) / 60_000
}

export function overlaps(
  left: Pick<CalendarEvent, 'start' | 'end'>,
  right: Pick<CalendarEvent, 'start' | 'end'>,
): boolean {
  return new Date(left.start) < new Date(right.end) && new Date(left.end) > new Date(right.start)
}

export function projectType(priority: ProjectPriority): EventType {
  return `PROJECT_${priority}` as EventType
}

export function dayEnd(settings: Settings, index: number): string {
  return settings.shortDays[String(index)] ?? settings.workEnd
}

export function isWorkingDay(settings: Settings, date: Date): boolean {
  const index = dayIndex(date)
  return index < 6 && settings.workDays.includes(index) && !settings.holidays.includes(dateKey(date))
}

/** Giorni lavorativi configurati (anche festivi) della settimana. */
export function weekDays(settings: Settings, weekStart: Date) {
  return [...settings.workDays]
    .filter((index) => index >= 0 && index < 6)
    .sort((a, b) => a - b)
    .map((index) => {
      const date = addDays(weekStart, index)
      return {
        index,
        name: DAY_NAMES[index],
        date,
        key: dateKey(date),
        holiday: settings.holidays.includes(dateKey(date)),
      }
    })
}

/** Fine dell'ultimo giorno lavorativo: dopo questo orario la settimana è in sola lettura. */
export function weekLockTime(settings: Settings, weekStart: Date): Date {
  const days = weekDays(settings, weekStart)
  const last = days.at(-1)
  if (!last) return addDays(weekStart, 5)
  return atTime(last.date, dayEnd(settings, last.index))
}
