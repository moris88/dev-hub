import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MASCOT,
  MASCOT_ACTIVITIES,
  MASCOT_APP_TIPS,
  MASCOT_PHRASES,
  MASCOT_TALK_EVERY_MS,
  normalizeMascot,
  noticeRoute,
  pickOther,
  pickPhrase,
} from '../src/shared/mascot'
import { MASCOT_SEASON_GREETINGS, MASCOT_SEASON_PHRASES } from '../src/shared/mascot-text'
import type { SeasonId } from '../src/shared/seasons'

describe('robottino: impostazioni', () => {
  it('senza valori validi torna ai predefiniti campo per campo', () => {
    expect(normalizeMascot(null)).toEqual(DEFAULT_MASCOT)
    expect(normalizeMascot({ motion: 'sì', notifications: false })).toEqual({
      ...DEFAULT_MASCOT,
      notifications: false,
    })
  })

  it('i predefiniti: notifiche di sistema, frasi attive', () => {
    expect(DEFAULT_MASCOT).toEqual({
      motion: true,
      notifications: true,
      bubbleInApp: false,
      talk: true,
    })
  })

  it('le frasi hanno un interruttore a sé, separato dalle notifiche', () => {
    const off = normalizeMascot({ talk: false, notifications: true })
    expect(off.talk).toBe(false)
    expect(off.notifications).toBe(true)
  })
})

describe('robottino: instradamento delle notifiche', () => {
  it('notifiche spente: niente, né in primo piano né in background', () => {
    const off = { ...DEFAULT_MASCOT, notifications: false, bubbleInApp: true }
    expect(noticeRoute(off, true)).toBe('none')
    expect(noticeRoute(off, false)).toBe('none')
  })

  it('il fumetto solo con l’app in primo piano e canale del robottino', () => {
    const bubble = { ...DEFAULT_MASCOT, bubbleInApp: true }
    expect(noticeRoute(bubble, true)).toBe('bubble')
    expect(noticeRoute(bubble, false)).toBe('system')
  })

  it('canale di sistema: di sistema anche in primo piano', () => {
    expect(noticeRoute(DEFAULT_MASCOT, true)).toBe('system')
    expect(noticeRoute(DEFAULT_MASCOT, false)).toBe('system')
  })
})

describe('robottino: frasi e attività', () => {
  it('non ripete la frase precedente quando ce ne sono più di una', () => {
    const list = ['a', 'b', 'c']
    expect(pickPhrase(list, 'a', () => 0)).not.toBe('a')
    for (let i = 0; i < 50; i++) expect(pickPhrase(list, 'b')).not.toBe('b')
  })

  it('con una sola voce la ripete, con lista vuota non c’è nulla', () => {
    expect(pickPhrase(['solo'], 'solo')).toBe('solo')
    expect(pickPhrase([], null)).toBe('')
    expect(pickOther([], null)).toBeUndefined()
  })

  it('ogni frase è non vuota e l’intervallo è di 10 minuti', () => {
    expect(MASCOT_PHRASES.every((p) => p.trim().length > 0)).toBe(true)
    expect(MASCOT_TALK_EVERY_MS).toBe(10 * 60_000)
  })

  it('le attività sono almeno cinque e l’attività successiva non è mai la stessa', () => {
    expect(MASCOT_ACTIVITIES.length).toBeGreaterThanOrEqual(5)
    let last: (typeof MASCOT_ACTIVITIES)[number] = MASCOT_ACTIVITIES[0]
    for (let i = 0; i < 200; i++) {
      const next: (typeof MASCOT_ACTIVITIES)[number] | undefined = pickOther(MASCOT_ACTIVITIES, last)
      expect(next).not.toBe(last)
      if (next) last = next
    }
  })
})

describe('robottino: testi', () => {
  it('le frasi della barra laterale e i consigli sono almeno cento ciascuno, senza doppioni', () => {
    for (const list of [MASCOT_PHRASES, MASCOT_APP_TIPS]) {
      expect(list.length).toBeGreaterThanOrEqual(100)
      expect(new Set(list).size).toBe(list.length)
    }
  })
})

describe('robottino: frasi del periodo', () => {
  it('ogni periodo ha frasi e saluti, senza doppioni rispetto a quelli generali', () => {
    for (const id of Object.keys(MASCOT_SEASON_PHRASES) as SeasonId[]) {
      expect(MASCOT_SEASON_PHRASES[id].length).toBeGreaterThanOrEqual(5)
      expect(MASCOT_SEASON_GREETINGS[id].length).toBeGreaterThanOrEqual(2)
      expect(new Set(MASCOT_SEASON_PHRASES[id]).size).toBe(MASCOT_SEASON_PHRASES[id].length)
    }
  })
})
