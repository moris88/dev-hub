import { isInvalidMeetLink, normalizeMeetLink } from '@shared/meet-link'
import { describe, expect, it } from 'vitest'

describe('normalizeMeetLink', () => {
  it('accetta un link completo e lo lascia invariato', () => {
    expect(normalizeMeetLink('https://meet.google.com/abc-defg-hij')).toBe(
      'https://meet.google.com/abc-defg-hij',
    )
  })

  it('aggiunge https:// quando manca', () => {
    expect(normalizeMeetLink('meet.google.com/abc-defg-hij')).toBe('https://meet.google.com/abc-defg-hij')
    expect(normalizeMeetLink('  teams.microsoft.com/l/meetup  ')).toBe('https://teams.microsoft.com/l/meetup')
  })

  it('ignora il testo vuoto', () => {
    expect(normalizeMeetLink('   ')).toBeUndefined()
    expect(isInvalidMeetLink('')).toBe(false)
  })

  it('rifiuta testi che non sono un indirizzo web', () => {
    expect(normalizeMeetLink('riunione con Mario')).toBeUndefined()
    expect(normalizeMeetLink('ftp://meet.google.com/x')).toBeUndefined()
    expect(normalizeMeetLink('https://meet google.com')).toBeUndefined()
    expect(isInvalidMeetLink('riunione con Mario')).toBe(true)
  })
})
