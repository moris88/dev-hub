import { describe, expect, it } from 'vitest'
import { frameEvents } from '../src/shared/planner/scheduleEngine'
import { DEFAULT_SETTINGS, getMonday, type Settings } from '../src/shared/planner/scheduler'

const monday = getMonday(new Date('2026-12-14T08:00:00'))

function withBlock(extra: { meetLink?: string }): Settings {
  const settings = structuredClone(DEFAULT_SETTINGS)
  settings.fixedBlocks = [{ id: 'fb-call', day: 0, start: '10:00', end: '11:00', title: 'Daily', ...extra }]
  return settings
}

describe('eventi obbligatori con link della call', () => {
  it('ogni occorrenza settimanale eredita il link permanente', () => {
    const events = frameEvents(monday, withBlock({ meetLink: 'https://meet.google.com/abc-defg-hij' }), [])
    const fixed = events.filter((event) => event.type === 'FIXED')
    expect(fixed).toHaveLength(1)
    expect(fixed[0]?.meetLink).toBe('https://meet.google.com/abc-defg-hij')
  })

  it('senza link l’evento non ne ha uno', () => {
    const events = frameEvents(monday, withBlock({}), [])
    const fixed = events.find((event) => event.type === 'FIXED')
    expect(fixed?.meetLink).toBeUndefined()
  })
})
