import { describe, expect, it } from 'vitest'
import {
  hooksHash,
  hooksNeedTrust,
  normalizeGitRepo,
  normalizeGitSettings,
  normalizeHook,
  normalizeHooks,
} from '../src/shared/git'
import { cleanMessage, splitMessage, validateConventional } from '../src/shared/git-commit'
import { explainGitError } from '../src/shared/git-parse'

describe('conventional commits', () => {
  it.each([
    'feat: aggiunto il login',
    'fix(search): corretto il crash quando la stringa è vuota',
    'chore(deps)!: aggiornata la libreria pnpm',
    'feat(ui/popup): nuovo stile',
    'Merge branch "x" into main',
    'Revert "feat: prova"',
    'fixup! feat: uno',
  ])('accetta «%s»', (message) => {
    expect(validateConventional(message)).toEqual({ ok: true, problems: [] })
  })

  it('accetta un corpo separato da una riga vuota', () => {
    expect(validateConventional('feat: uno\n\nCorpo\nsu più righe').ok).toBe(true)
    expect(validateConventional('feat: uno\r\n\r\nCorpo').ok).toBe(true)
  })

  it.each([
    ['fatto cose', /tipo\(ambito\)/],
    ['Feat: maiuscola', /tipo\(ambito\)/],
    ['feat:senza spazio', /tipo\(ambito\)/],
    ['feat: ', /vuoto|tipo/],
    ['feat(): vuoto', /tipo\(ambito\)/],
    ['unknown: tipo non previsto', /tipo\(ambito\)/],
    ['feat: finisce con un punto.', /punto/],
    [`feat: ${'a'.repeat(110)}`, /massimo è 100/],
    ['feat: uno\ndue senza riga vuota', /riga vuota/],
  ])('rifiuta «%s»', (message, problem) => {
    const check = validateConventional(message)
    expect(check.ok).toBe(false)
    expect(check.problems.join(' ')).toMatch(problem)
  })

  it('rifiuta il messaggio vuoto', () => {
    expect(validateConventional('  \n ').problems).toEqual(['Il messaggio è vuoto.'])
  })

  it('divide e ripulisce il messaggio', () => {
    expect(splitMessage('feat: uno\n\nCorpo\r\n')).toEqual({
      subject: 'feat: uno',
      body: 'Corpo',
    })
    expect(cleanMessage('feat: uno  \r\n\r\nCorpo \n\n\n')).toBe('feat: uno\n\nCorpo\n')
  })
})

describe('git: hook e impostazioni', () => {
  it('normalizza i comandi e scarta quelli vuoti', () => {
    const hooks = normalizeHooks({
      preCommit: [{ command: ' pnpm test ', timeoutSec: 99999 }, { command: '   ' }, { label: 'x' }],
      prePush: 'boh' as never,
    })
    expect(hooks.preCommit).toHaveLength(1)
    expect(hooks.preCommit[0]).toMatchObject({
      enabled: true,
      blocking: true,
      timeoutSec: 1800,
    })
    expect(hooks.commitMsg).toEqual([])
    expect(hooks.prePush).toEqual([])
    expect(normalizeHook({ command: 'x', timeoutSec: -3 }).timeoutSec).toBe(30)
    expect(normalizeHook({ command: 'x', timeoutSec: 163 }).timeoutSec).toBe(300)
    expect(normalizeHook({ command: 'x', timeoutSec: 0 }).timeoutSec).toBe(0)
  })

  it('l’impronta cambia solo se cambiano i comandi attivi', () => {
    const base = normalizeHooks({
      preCommit: [{ id: 'a', label: 'Lint', command: 'pnpm lint' }],
    })
    const renamed = normalizeHooks({
      preCommit: [{ id: 'a', label: 'Altro nome', command: 'pnpm lint' }],
    })
    const changed = normalizeHooks({
      preCommit: [{ id: 'a', label: 'Lint', command: 'pnpm lint && rm -rf x' }],
    })
    const disabled = normalizeHooks({
      preCommit: [
        { id: 'a', command: 'pnpm lint' },
        { id: 'b', command: 'altro', enabled: false },
      ],
    })
    expect(hooksHash(base)).toBe(hooksHash(renamed))
    expect(hooksHash(base)).not.toBe(hooksHash(changed))
    expect(hooksHash(base)).toBe(hooksHash(disabled))
    expect(hooksHash(normalizeHooks(undefined))).toBe('')
  })

  it('chiede di riapprovare i comandi non confermati', () => {
    const hooks = normalizeHooks({ prePush: [{ command: 'pnpm test' }] })
    expect(hooksNeedTrust({ hooks, hooksTrust: '' })).toBe(true)
    expect(hooksNeedTrust({ hooks, hooksTrust: hooksHash(hooks) })).toBe(false)
    expect(hooksNeedTrust({ hooks: normalizeHooks(undefined), hooksTrust: '' })).toBe(false)
  })

  it('le repo vecchie senza hook si leggono senza errori', () => {
    const repo = normalizeGitRepo({ id: 'x', path: '/a/b' })
    expect(repo.hooks).toEqual({ preCommit: [], commitMsg: [], prePush: [] })
    expect(repo.hooksTrust).toBe('')
  })

  it('impostazioni Git: italiano e verifica attive di default', () => {
    expect(normalizeGitSettings(undefined)).toEqual({
      commitLanguage: 'it',
      verifyConventional: true,
      cloneDir: '',
    })
    expect(normalizeGitSettings({ commitLanguage: 'en', verifyConventional: false })).toEqual({
      commitLanguage: 'en',
      verifyConventional: false,
      cloneDir: '',
    })
    expect(normalizeGitSettings({ commitLanguage: 'fr' as never }).commitLanguage).toBe('it')
  })

  it('spiega l’identità mancante', () => {
    expect(explainGitError('Author identity unknown\n\n*** Please tell me who you are.')).toMatch(
      /identità.*nome.*email/,
    )
  })
})
