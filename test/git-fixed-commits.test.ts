import { fixedCommitGroups, fixedKindOf } from '@shared/git-fixed-commits'
import { describe, expect, it } from 'vitest'

describe('fixedKindOf', () => {
  it('classifica i file non di codice per tipo', () => {
    expect(fixedKindOf('README.md')).toBe('docs')
    expect(fixedKindOf('docs/note.txt')).toBe('docs')
    expect(fixedKindOf('package.json')).toBe('config')
    expect(fixedKindOf('.github/workflows/ci.yml')).toBe('config')
    expect(fixedKindOf('pnpm-lock.yaml')).toBe('deps')
    expect(fixedKindOf('data/clienti.csv')).toBe('data')
    expect(fixedKindOf('assets/logo.PNG')).toBe('data')
  })

  it('non raggruppa il codice né i file .env', () => {
    expect(fixedKindOf('src/app.ts')).toBeNull()
    expect(fixedKindOf('src/index.html')).toBeNull()
    expect(fixedKindOf('.env')).toBeNull()
    expect(fixedKindOf('config/.env.local')).toBeNull()
  })

  it('usa gli slash di Windows e le maiuscole nel nome', () => {
    expect(fixedKindOf('docs\\GUIDA.MD')).toBe('docs')
  })
})

describe('fixedCommitGroups', () => {
  it('crea un commit per tipo nell’ordine fisso e lascia fuori il codice', () => {
    const { groups, left } = fixedCommitGroups(
      ['src/a.ts', 'README.md', 'package.json', 'pnpm-lock.yaml', 'data/x.csv', 'CHANGELOG.md', '.env'],
      'it',
    )
    expect(groups.map((g) => g.message)).toEqual([
      'docs: aggiorna la documentazione',
      'chore: aggiorna la configurazione',
      'chore: aggiorna le dipendenze',
      'chore: aggiorna dati e risorse',
    ])
    expect(groups[0]?.files).toEqual(['README.md', 'CHANGELOG.md'])
    expect(groups[1]?.files).toEqual(['package.json'])
    expect(left).toEqual(['src/a.ts', '.env'])
  })

  it('omette i gruppi vuoti e usa i messaggi inglesi se richiesto', () => {
    const { groups, left } = fixedCommitGroups(['docs/a.md'], 'en')
    expect(groups).toEqual([
      {
        files: ['docs/a.md'],
        message: 'docs: update documentation',
        reason: 'Documentation files (md, txt…)',
      },
    ])
    expect(left).toEqual([])
  })

  it('senza file non di codice non propone nulla', () => {
    expect(fixedCommitGroups(['src/a.ts'], 'it')).toEqual({ groups: [], left: ['src/a.ts'] })
  })
})
