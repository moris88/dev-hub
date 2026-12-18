import { describe, expect, it } from 'vitest'
import {
  addClip,
  CLIP_MAX_CHARS,
  classifyClip,
  clearClips,
  clipPreview,
  emptyClipHistory,
  filterClips,
  looksLikePassword,
  normalizeClipHistory,
  removeClip,
  togglePin,
  trimClipHistory,
} from '../src/shared/clipboard-history'

const NOW = '2026-12-18T10:00:00.000Z'

describe('classifyClip', () => {
  it('riconosce URL, colori e testo', () => {
    expect(classifyClip('https://esempio.it/a?b=1')).toBe('url')
    expect(classifyClip('  #1a2B3c  ')).toBe('color')
    expect(classifyClip('#abc')).toBe('color')
    expect(classifyClip('ciao mondo')).toBe('text')
    expect(classifyClip('https://due parole')).toBe('text')
  })
})

describe('looksLikePassword', () => {
  it('segnala stringhe con maiuscole, minuscole, cifre e simboli', () => {
    expect(looksLikePassword('Tr0ub4dor&3')).toBe(true)
  })
  it('non segnala frasi, hash esadecimali o testi corti', () => {
    expect(looksLikePassword('questa è una frase lunga')).toBe(false)
    expect(looksLikePassword('3f2a9c1e8b7d6054')).toBe(false)
    expect(looksLikePassword('Ab1!')).toBe(false)
  })
})

describe('addClip', () => {
  it('inserisce in cima e non duplica un testo già presente', () => {
    let h = addClip(emptyClipHistory(), 'primo', 'a', NOW)
    h = addClip(h, 'secondo', 'b', NOW)
    h = addClip(h, 'primo', 'c', '2026-12-18T11:00:00.000Z')
    expect(h.entries.map((e) => e.text)).toEqual(['primo', 'secondo'])
    expect(h.entries[0]?.id).toBe('a')
    expect(h.entries[0]?.at).toBe('2026-12-18T11:00:00.000Z')
  })

  it('ignora testi vuoti e troppo lunghi', () => {
    const h = emptyClipHistory()
    expect(addClip(h, '   ', 'a', NOW).entries).toHaveLength(0)
    expect(addClip(h, 'x'.repeat(CLIP_MAX_CHARS + 1), 'b', NOW).entries).toHaveLength(0)
  })

  it('salta le password quando il filtro è attivo', () => {
    const h = emptyClipHistory()
    expect(addClip(h, 'Tr0ub4dor&3', 'a', NOW, { skipPasswords: true }).entries).toHaveLength(0)
    expect(addClip(h, 'Tr0ub4dor&3', 'a', NOW).entries).toHaveLength(1)
  })

  it('rispetta il limite senza toccare le voci fissate', () => {
    let h = { ...emptyClipHistory(), max: 25 }
    h = togglePin(addClip(h, 'voce fissata', 'fissata', NOW), 'fissata')
    for (let i = 0; i < 26; i++) h = addClip(h, `voce ${i}`, `id${i}`, NOW)
    h = addClip(h, 'nuova', 'nuova', NOW)
    expect(h.entries.filter((e) => !e.pinned)).toHaveLength(25)
    expect(h.entries.some((e) => e.id === 'fissata')).toBe(true)
  })
})

describe('gestione delle voci', () => {
  it('fissa, rimuove e svuota mantenendo le fissate', () => {
    let h = addClip(emptyClipHistory(), 'uno', 'a', NOW)
    h = addClip(h, 'due', 'b', NOW)
    h = togglePin(h, 'a')
    expect(removeClip(h, 'b').entries.map((e) => e.id)).toEqual(['a'])
    expect(clearClips(h).entries.map((e) => e.id)).toEqual(['a'])
  })

  it('filtra per testo e mette le fissate in cima', () => {
    let h = addClip(emptyClipHistory(), 'alfa', 'a', NOW)
    h = addClip(h, 'beta', 'b', NOW)
    h = addClip(h, 'gamma alfa', 'c', NOW)
    h = togglePin(h, 'c')
    expect(filterClips(h.entries, 'ALFA').map((e) => e.id)).toEqual(['c', 'a'])
    expect(filterClips(h.entries, '  ').map((e) => e.id)).toEqual(['c', 'b', 'a'])
  })
})

describe('normalizeClipHistory', () => {
  it('scarta voci malformate e doppioni, e usa il limite predefinito per valori sconosciuti', () => {
    const h = normalizeClipHistory({
      max: 7,
      entries: [
        { id: 'a', text: 'ok', at: NOW },
        { id: 'a', text: 'doppione', at: NOW },
        { id: 'b', text: '   ', at: NOW },
        { id: 'c', at: NOW },
        'spazzatura',
      ],
    })
    expect(h.max).toBe(50)
    expect(h.entries.map((e) => e.id)).toEqual(['a'])
    expect(h.ignorePasswords).toBe(true)
  })

  it('riconosce i tipi e tronca l’eccesso al caricamento', () => {
    const entries = Array.from({ length: 30 }, (_, i) => ({
      id: `i${i}`,
      text: `t${i}`,
      at: NOW,
    }))
    const h = normalizeClipHistory({ max: 25, entries, paused: true })
    expect(h.entries).toHaveLength(25)
    expect(h.paused).toBe(true)
    expect(h.entries[0]?.kind).toBe('text')
  })
})

describe('trimClipHistory e clipPreview', () => {
  it('non tocca una cronologia entro il limite', () => {
    const h = addClip(emptyClipHistory(), 'x', 'a', NOW)
    expect(trimClipHistory(h)).toBe(h)
  })

  it('riduce il testo su una riga', () => {
    expect(clipPreview('riga uno\n\n   riga   due')).toBe('riga uno riga due')
    expect(clipPreview('abcdef', 3)).toBe('abc…')
  })
})
