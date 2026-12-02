const pad = (n: number) => String(n).padStart(2, '0')

/** 'YYYY-MM-DD' nel fuso locale. */
export function localDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function addDaysToKey(key: string, days: number): string {
  const [y = 0, m = 1, d = 1] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d + days)
  return localDateKey(date)
}

/** Lunedì (come 'YYYY-MM-DD') della settimana che contiene la data. */
export function mondayKeyOf(key: string): string {
  const [y = 0, m = 1, d = 1] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return addDaysToKey(key, -((date.getDay() + 6) % 7))
}

export function isOverdue(dueDate: string | null, today: string = localDateKey()): boolean {
  return dueDate !== null && dueDate < today
}

export function formatItalianDate(key: string | null): string {
  if (!key) return ''
  const [y = 0, m = 1, d = 1] = key.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}
