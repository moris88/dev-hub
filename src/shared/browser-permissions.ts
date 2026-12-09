/** Permessi di microfono e webcam dei siti del browser interno, decisi dall'utente per origine (puro). */

export type MediaDecision = 'allow' | 'deny'

export interface MediaPermission {
  origin: string
  decision: MediaDecision
  updatedAt: string
}

/** Origine https (o http di localhost) di un indirizzo; null per tutto il resto. */
export function mediaOrigin(url: string): string | null {
  if (!URL.canParse(url)) return null
  const u = new URL(url)
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]'
  if (u.protocol === 'https:' || (u.protocol === 'http:' && local)) return u.origin
  return null
}

/** Elenco letto dal disco: voci non valide e doppioni (vince l'ultima) scartati. */
export function normalizeMediaPermissions(input: unknown): MediaPermission[] {
  if (!Array.isArray(input)) return []
  const byOrigin = new Map<string, MediaPermission>()
  for (const item of input) {
    if (typeof item !== 'object' || item === null) continue
    const { origin, decision, updatedAt } = item as Record<string, unknown>
    const clean = typeof origin === 'string' ? mediaOrigin(origin) : null
    if (!clean || clean !== origin || (decision !== 'allow' && decision !== 'deny')) continue
    byOrigin.set(clean, {
      origin: clean,
      decision,
      updatedAt: typeof updatedAt === 'string' ? updatedAt : '',
    })
  }
  return [...byOrigin.values()].sort((a, b) => a.origin.localeCompare(b.origin))
}

export function mediaDecisionFor(list: MediaPermission[], origin: string): MediaDecision | null {
  return list.find((p) => p.origin === origin)?.decision ?? null
}

export function setMediaDecision(
  list: MediaPermission[],
  origin: string,
  decision: MediaDecision,
  now: string,
): MediaPermission[] {
  return normalizeMediaPermissions([
    ...list.filter((p) => p.origin !== origin),
    { origin, decision, updatedAt: now },
  ])
}

export function removeMediaDecision(list: MediaPermission[], origin: string): MediaPermission[] {
  return list.filter((p) => p.origin !== origin)
}

/** Descrizione italiana dei dispositivi richiesti (`mediaTypes` di Electron). */
export function mediaLabel(types: readonly string[]): string {
  const audio = types.includes('audio')
  const video = types.includes('video')
  if (audio && !video) return 'il microfono'
  if (video && !audio) return 'la webcam'
  return 'microfono e webcam'
}
