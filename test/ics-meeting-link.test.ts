import { describe, expect, it } from 'vitest'
import { meetingLinkOf, parseIcs } from '../src/shared/ics'

describe('link della call dagli eventi .ics', () => {
  it('prende il link Meet dalla descrizione quando URL e LOCATION sono vuoti', () => {
    const ics = [
      'BEGIN:VEVENT',
      'UID:abc@google.com',
      'DTSTART:20261214T100000',
      'DTEND:20261214T110000',
      'SUMMARY:Allineamento',
      'DESCRIPTION:Partecipa qui: https\\://meet.google.com/abc-defg-hij?authuser=0',
      'END:VEVENT',
    ].join('\r\n')
    expect(parseIcs(ics)[0]?.meetLink).toBe('https://meet.google.com/abc-defg-hij?authuser=0')
  })

  it('preferisce un link di riunione a un URL generico', () => {
    expect(
      meetingLinkOf('https://www.esempio.it/pagina', undefined, 'Zoom: https://us02web.zoom.us/j/123'),
    ).toBe('https://us02web.zoom.us/j/123')
  })

  it('senza link di riunione usa l\u2019URL dell\u2019evento se è https', () => {
    expect(meetingLinkOf('https://www.esempio.it/evento')).toBe('https://www.esempio.it/evento')
    expect(meetingLinkOf(undefined, 'sala 3')).toBeUndefined()
  })

  it('non attacca il testo dopo il link quando la descrizione va a capo con \\n (Google)', () => {
    const ics = [
      'BEGIN:VEVENT',
      'UID:def@google.com',
      'DTSTART:20261214T100000',
      'DTEND:20261214T110000',
      'SUMMARY:Daily',
      'DESCRIPTION:Partecipa con Google Meet:\\nhttps\\://meet.google.com/abc-defg-hij\\n\\nAltri numeri\\n',
      'END:VEVENT',
    ].join('\r\n')
    expect(parseIcs(ics)[0]?.meetLink).toBe('https://meet.google.com/abc-defg-hij')
  })
})
