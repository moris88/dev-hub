import { applyTrackOrder, type MusicTrack, moveItem, sortTracksByName } from '@shared/music'
import { describe, expect, it } from 'vitest'

const track = (name: string): MusicTrack => ({
  id: `id-${name}`,
  name,
  title: name.replace(/\.mp3$/i, ''),
  url: `devhub-music://track/id-${name}`,
})

const names = (tracks: readonly MusicTrack[]) => tracks.map((t) => t.name)

describe('sortTracksByName', () => {
  it('ordina alfabeticamente con i numeri in ordine naturale', () => {
    const sorted = sortTracksByName([track('10.mp3'), track('2.mp3'), track('b.mp3'), track('A.mp3')])
    expect(names(sorted)).toEqual(['2.mp3', '10.mp3', 'A.mp3', 'b.mp3'])
  })
})

describe('applyTrackOrder', () => {
  const tracks = [track('a.mp3'), track('b.mp3'), track('c.mp3')]

  it("senza ordine salvato lascia l'ordine alfabetico", () => {
    expect(names(applyTrackOrder(tracks, []))).toEqual(['a.mp3', 'b.mp3', 'c.mp3'])
  })

  it("segue l'ordine salvato", () => {
    expect(names(applyTrackOrder(tracks, ['c.mp3', 'a.mp3', 'b.mp3']))).toEqual(['c.mp3', 'a.mp3', 'b.mp3'])
  })

  it('i file nuovi vanno in fondo in ordine alfabetico e i nomi spariti si ignorano', () => {
    const more = [track('z.mp3'), track('b.mp3'), track('a.mp3'), track('y.mp3')]
    expect(names(applyTrackOrder(more, ['b.mp3', 'gone.mp3', 'a.mp3']))).toEqual([
      'b.mp3',
      'a.mp3',
      'y.mp3',
      'z.mp3',
    ])
  })
})

describe('moveItem', () => {
  it('sposta una voce in su e in giù', () => {
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
  })

  it('non cambia nulla per indici non validi o sullo stesso posto', () => {
    expect(moveItem(['a', 'b'], 0, 0)).toBeNull()
    expect(moveItem(['a', 'b'], -1, 0)).toBeNull()
    expect(moveItem(['a', 'b'], 0, 2)).toBeNull()
    expect(moveItem([], 0, 0)).toBeNull()
  })

  it("non modifica l'array originale", () => {
    const original = ['a', 'b', 'c']
    moveItem(original, 0, 2)
    expect(original).toEqual(['a', 'b', 'c'])
  })
})
