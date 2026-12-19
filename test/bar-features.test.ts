import { describe, expect, it } from 'vitest'
import { minutesOf, nextEventAfter, type TodayEvent } from '../src/shared/bar-events'
import { pickBarRepo } from '../src/shared/bar-git-repo'
import {
  BAR_SECTIONS,
  isBarCaptureKind,
  isBarSection,
  MUSIC_TITLE_MAX,
  normalizeMusicSnapshot,
} from '../src/shared/bar-popovers'
import type { GitRepo } from '../src/shared/git'

const ev = (id: string, title: string, start: string): TodayEvent => ({
  id,
  title,
  start,
  end: '',
  meetLink: null,
})

describe('menu della barra: musica, cattura, sezioni', () => {
  it('normalizza il brano ricevuto dalla finestra principale', () => {
    expect(normalizeMusicSnapshot({ title: '  Brano  ', playing: true })).toEqual({
      title: 'Brano',
      playing: true,
    })
    expect(normalizeMusicSnapshot({ title: '   ', playing: true })).toEqual({
      title: null,
      playing: true,
    })
    expect(normalizeMusicSnapshot(null)).toEqual({
      title: null,
      playing: false,
    })
    expect(normalizeMusicSnapshot({ title: 'x'.repeat(500) }).title?.length).toBe(MUSIC_TITLE_MAX)
  })

  it('accetta solo le catture note', () => {
    expect(isBarCaptureKind('region')).toBe(true)
    expect(isBarCaptureKind('all')).toBe(true)
    expect(isBarCaptureKind('video')).toBe(false)
    expect(isBarCaptureKind(undefined)).toBe(false)
  })

  it('le nuove sezioni sono apribili dai menu', () => {
    for (const s of ['alarms', 'attachments', 'music']) {
      expect(BAR_SECTIONS).toContain(s)
      expect(isBarSection(s)).toBe(true)
    }
  })
})

describe('prossimo evento per l’orologio della barra', () => {
  it('legge l’orario HH:mm', () => {
    expect(minutesOf('14:05')).toBe(14 * 60 + 5)
    expect(minutesOf('')).toBeNull()
    expect(minutesOf('9:00')).toBeNull()
  })

  it('sceglie il primo evento che non è ancora iniziato', () => {
    const events = [ev('a', 'Caffè', '08:00'), ev('b', 'Daily', '14:05'), ev('c', 'Review', '16:00')]
    expect(nextEventAfter(events, 14 * 60 - 30)).toEqual({
      title: 'Daily',
      minutes: 35,
    })
    expect(nextEventAfter(events, 14 * 60 + 5)).toEqual({
      title: 'Daily',
      minutes: 0,
    })
  })

  it('non mostra nulla se la giornata è finita o gli eventi non hanno orario', () => {
    expect(nextEventAfter([ev('a', 'Caffè', '08:00')], 9 * 60)).toBeNull()
    expect(nextEventAfter([ev('a', 'Giorno intero', '')], 9 * 60)).toBeNull()
    expect(nextEventAfter([], 9 * 60)).toBeNull()
  })
})

describe('repo del menu Git della barra', () => {
  const repo = (id: string, path: string, lastOpenedAt: string) =>
    ({ id, name: id, path, lastOpenedAt }) as unknown as GitRepo

  it('segue la cartella di lavoro, poi l’ultimo repo scelto, poi quello aperto di recente', () => {
    const repos = [repo('a', 'E:/x/app', '2026-01-01'), repo('b', 'E:/x/lib', '2026-06-01')]
    expect(pickBarRepo(repos, 'E:/x/app/src', 'b')?.id).toBe('a')
    expect(pickBarRepo(repos, 'E:/altrove', 'a')?.id).toBe('a')
    expect(pickBarRepo(repos, '', null)?.id).toBe('b')
    expect(pickBarRepo([], '', null)).toBeNull()
  })
})
