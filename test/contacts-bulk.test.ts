import { describe, expect, it } from 'vitest'
import { applyContactBulk, parseContactBulk } from '../src/shared/contacts'
import type { Contact } from '../src/shared/types'

const contact = (over: Partial<Contact> = {}): Contact => ({
  id: 'c1',
  name: 'Anna',
  email: '',
  phone: '',
  company: '',
  notes: '',
  tags: ['cliente'],
  callBack: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...over,
})

describe('operazioni massive sulla rubrica', () => {
  it('aggiunge tag senza doppioni e ignorando le maiuscole', () => {
    const next = applyContactBulk(contact(), { kind: 'addTags', tags: ['Cliente', 'vip'] })
    expect(next?.tags).toEqual(['cliente', 'vip'])
  })

  it('toglie tag ignorando le maiuscole', () => {
    const next = applyContactBulk(contact({ tags: ['Cliente', 'vip'] }), {
      kind: 'removeTags',
      tags: ['cliente'],
    })
    expect(next?.tags).toEqual(['vip'])
  })

  it('segnala l eliminazione con null', () => {
    expect(applyContactBulk(contact(), { kind: 'remove' })).toBeNull()
  })

  it('scarta richieste senza selezione, con operazioni sconosciute o senza tag', () => {
    expect(() => parseContactBulk({ ids: [], op: { kind: 'remove' } })).toThrow()
    expect(() => parseContactBulk({ ids: ['a'], op: { kind: 'boh' } })).toThrow()
    expect(() => parseContactBulk({ ids: ['a'], op: { kind: 'addTags', tags: ' , ' } })).toThrow()
  })

  it('rimuove doppioni e id non testuali dalla selezione', () => {
    const r = parseContactBulk({ ids: ['a', 'a', 3, 'b'], op: { kind: 'remove' } })
    expect(r.ids).toEqual(['a', 'b'])
    expect(r.op).toEqual({ kind: 'remove' })
  })
})
