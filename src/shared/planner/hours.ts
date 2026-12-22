import { dayEnd, dayStart, type Settings } from './scheduler'

/** Nomi dei giorni lavorativi (indice 0 = lunedì), per i messaggi di errore. */
const DAY_LABELS = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato']

/** «HH:MM» → minuti dalla mezzanotte. */
export const toMinutes = (hhmm: string): number => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/**
 * Primo problema negli orari del Calendario, o null se sono coerenti:
 * - inizio giornata prima della fine;
 * - per ogni giorno, inizio ritardato non prima dell'inizio generale e prima della fine del giorno;
 * - per ogni giorno, fine ridotta dopo l'inizio del giorno e non dopo la fine generale.
 */
export function hoursProblem(settings: Settings): string | null {
  const start = toMinutes(settings.workStart)
  const end = toMinutes(settings.workEnd)
  if (start >= end) return '«Inizio giornata» deve essere prima di «Fine giornata».'
  for (let index = 0; index < DAY_LABELS.length; index++) {
    const name = DAY_LABELS[index]
    const late = settings.lateStartDays[String(index)]
    const short = settings.shortDays[String(index)]
    if (late !== undefined) {
      if (toMinutes(late) < start)
        return `${name}: l'inizio ritardato non può essere prima di «Inizio giornata».`
      if (toMinutes(late) >= toMinutes(dayEnd(settings, index)))
        return `${name}: l'inizio ritardato deve essere prima della fine della giornata.`
    }
    if (short !== undefined) {
      if (toMinutes(short) > end) return `${name}: la fine ridotta non può essere dopo «Fine giornata».`
      if (toMinutes(short) <= toMinutes(dayStart(settings, index)))
        return `${name}: la fine ridotta deve essere dopo l'inizio della giornata.`
    }
  }
  return null
}
