import { validateConventional } from '@shared/git-commit'
import {
  COMMON_SCOPES,
  composeTemplateMessage,
  MAX_SCOPE_SUGGESTIONS,
  scopeSuggestions,
} from '@shared/git-commit-compose'
import { describe, expect, it } from 'vitest'

describe('scopeSuggestions', () => {
  it('propone prima gli ambiti del tipo, poi le cartelle più toccate, poi quelli generali', () => {
    const list = scopeSuggestions('docs', ['src/main/bar/a.ts', 'src/main/bar/b.ts', 'src/shared/git.ts'])
    expect(list.slice(0, 3)).toEqual(['docs', 'readme', 'bar'])
    expect(list).not.toContain('services')
    for (const s of COMMON_SCOPES.slice(0, 5)) expect(list).toContain(s)
  })

  it('non ripete gli ambiti e rispetta il limite anche con molte cartelle', () => {
    const paths = Array.from({ length: 40 }, (_, i) => `dir${i}/file.ts`)
    const list = scopeSuggestions('chore', paths)
    expect(new Set(list).size).toBe(list.length)
    expect(list.length).toBeLessThanOrEqual(MAX_SCOPE_SUGGESTIONS)
  })

  it('senza file in stage restano comunque ambiti utili', () => {
    expect(scopeSuggestions('feat', []).length).toBeGreaterThan(5)
  })
})

describe('composeTemplateMessage', () => {
  it('compone tipo, ambito, titolo e descrizione con emoji nel titolo', () => {
    const msg = composeTemplateMessage({
      type: 'feat',
      scope: 'git',
      subject: '✨ aggiungi i modelli',
      body: 'Perché: servono.',
    })
    expect(msg).toBe('feat(git): ✨ aggiungi i modelli\n\nPerché: servono.')
    expect(validateConventional(msg).ok).toBe(true)
  })

  it('senza ambito né descrizione resta una riga', () => {
    expect(composeTemplateMessage({ type: 'docs', scope: ' ', subject: 'aggiorna note ', body: '  ' })).toBe(
      'docs: aggiorna note',
    )
  })

  it('aggiunge ! dopo il tipo solo se la modifica è incompatibile', () => {
    const base = { type: 'feat', scope: 'api', subject: 'cambia il formato', body: '' }
    expect(composeTemplateMessage(base)).toBe('feat(api): cambia il formato')
    expect(composeTemplateMessage({ ...base, breaking: false })).toBe('feat(api): cambia il formato')
    const breaking = composeTemplateMessage({ ...base, breaking: true })
    expect(breaking).toBe('feat(api)!: cambia il formato')
    expect(validateConventional(breaking).ok).toBe(true)
  })
})
