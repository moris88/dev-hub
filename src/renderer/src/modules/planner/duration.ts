import type { CalendarEvent } from '@shared/planner/scheduler'

export const eventMinutes = (event: CalendarEvent) =>
  Math.max(0, Math.round((new Date(event.end).getTime() - new Date(event.start).getTime()) / 60_000))

/** Es. 90 → "1h30", 120 → "2h", 45 → "45min". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? (m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`) : `${m}min`
}
