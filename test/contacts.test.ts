import { describe, expect, it } from 'vitest'
import {
  cleanContactInput,
  normalizeContact,
  parseContactsCsv,
  parseContactsFile,
  parseTagList,
  parseVcard,
  validateContact,
} from '../src/shared/contacts'

describe('tag dei contatti', () => {
  it('toglie # e doppioni ignorando le maiuscole', () => {
    expect(parseTagList('#cliente, Cliente, vip ,, ')).toEqual(['cliente', 'vip'])
  })
  it('accetta anche una lista', () => {
    expect(parseTagList(['a', ' b '])).toEqual(['a', 'b'])
  })
})

describe('validazione e pulizia', () => {
  it('richiede il nome', () => {
    expect(validateContact({ name: '  ', email: '' })).toMatch(/nome/)
  })
  it('controlla la forma dell’email solo se presente', () => {
    expect(validateContact({ name: 'A', email: 'non-una-mail' })).toMatch(/email/)
    expect(validateContact({ name: 'A', email: '' })).toBeNull()
    expect(validateContact({ name: 'A', email: 'a@b.it' })).toBeNull()
  })
  it('limita e ripulisce i campi', () => {
    const c = cleanContactInput({ name: ' Mario ', callBack: 'si' as unknown as boolean, tags: ['x', 'x'] })
    expect(c.name).toBe('Mario')
    expect(c.callBack).toBe(false)
    expect(c.tags).toEqual(['x'])
  })
  it('normalizza un contatto dal disco anche se incompleto', () => {
    const c = normalizeContact({ name: 'Luca' })
    expect(c.id).toBeTruthy()
    expect(c.email).toBe('')
    expect(c.tags).toEqual([])
  })
})

describe('import CSV', () => {
  it('riconosce intestazioni italiane e il punto e virgola di Excel', () => {
    const csv =
      'Nome;Email;Telefono;Azienda;Tag\nMario Rossi;mario@x.it;333;Acme;cliente, vip\n;senza@nome.it;;;'
    const r = parseContactsCsv(csv)
    expect(r.contacts).toHaveLength(1)
    expect(r.skipped).toBe(1)
    expect(r.contacts[0]).toMatchObject({ name: 'Mario Rossi', email: 'mario@x.it', company: 'Acme' })
    expect(r.contacts[0]?.tags).toEqual(['cliente', 'vip'])
  })
  it('accetta intestazioni inglesi con la virgola', () => {
    const r = parseContactsCsv('name,email\nAnna,anna@x.it')
    expect(r.contacts).toEqual([
      { name: 'Anna', email: 'anna@x.it', phone: '', company: '', notes: '', tags: [], callBack: false },
    ])
  })
  it('rifiuta un file senza colonna nome', () => {
    expect(() => parseContactsCsv('email,telefono\na@b.it,123')).toThrow(/Nome/)
  })
})

describe('import vCard', () => {
  it('legge nome, email, telefono, azienda e note con i caratteri escapati', () => {
    const vcf = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Anna Bianchi',
      'EMAIL;TYPE=INTERNET:anna@x.it',
      'TEL;TYPE=CELL:+39 02 1234',
      'ORG:Studio;Ufficio',
      'NOTE:Chiamare\\, dopo le 17',
      'END:VCARD',
    ].join('\r\n')
    const r = parseVcard(vcf)
    expect(r.contacts[0]).toMatchObject({
      name: 'Anna Bianchi',
      email: 'anna@x.it',
      phone: '+39 02 1234',
      company: 'Studio',
      notes: 'Chiamare, dopo le 17',
    })
  })
  it('ricava il nome da N quando manca FN e conta le schede senza nome', () => {
    const vcf = 'BEGIN:VCARD\nN:Verdi;Luca;;;\nEND:VCARD\nBEGIN:VCARD\nEMAIL:x@y.it\nEND:VCARD'
    const r = parseVcard(vcf)
    expect(r.contacts.map((c) => c.name)).toEqual(['Luca Verdi'])
    expect(r.skipped).toBe(1)
  })
  it('sceglie il formato dall’estensione o dal contenuto', () => {
    expect(parseContactsFile('rubrica.vcf', 'BEGIN:VCARD\nFN:Z\nEND:VCARD').contacts[0]?.name).toBe('Z')
    expect(parseContactsFile('rubrica.txt', 'Nome\nAnna').contacts[0]?.name).toBe('Anna')
  })
})

describe('import da Google Contacts', () => {
  const header =
    'First Name,Middle Name,Last Name,Name Prefix,Organization Name,Notes,Labels,E-mail 1 - Value,E-mail 2 - Value,Phone 1 - Value'
  it('compone il nome da più colonne e prende la prima email e il primo telefono', () => {
    const csv = `${header}\nAnna,,Bianchi,,Acme,Chiamare dopo le 17,* myContacts ::: Clienti,,anna@x.it,+39 02 1,`
    const r = parseContactsCsv(csv)
    expect(r.contacts).toEqual([
      {
        name: 'Anna Bianchi',
        email: 'anna@x.it',
        phone: '+39 02 1',
        company: 'Acme',
        notes: 'Chiamare dopo le 17',
        tags: ['Clienti'],
        callBack: false,
      },
    ])
  })
  it('un file con sola intestazione non dà contatti né errori', () => {
    expect(parseContactsCsv(`${header}\n`)).toEqual({ contacts: [], skipped: 0 })
  })
})
