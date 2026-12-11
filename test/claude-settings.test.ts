import { describe, expect, it } from 'vitest'
import {
  EMPTY_FORM,
  formToSettings,
  looksSecret,
  parseEnvLines,
  settingsToForm,
  validateForm,
} from '../src/shared/claude-settings'
import { validateSettings } from '../src/shared/git-claude'

const parse = (t: string) => JSON.parse(t) as Record<string, unknown>

describe('modulo settings.json', () => {
  it('da un modulo vuoto produce un JSON valido con solo lo schema', () => {
    const out = formToSettings(EMPTY_FORM, '')
    expect(validateSettings(out)).toBeNull()
    expect(parse(out)).toEqual({ $schema: 'https://json.schemastore.org/claude-code-settings.json' })
  })

  it('preset, regole extra, modalità, env, hook e memoria finiscono nel JSON giusto', () => {
    const out = parse(
      formToSettings(
        {
          ...EMPTY_FORM,
          defaultMode: 'acceptEdits',
          presets: { 'npm-test': 'allow', 'deny-env': 'deny', 'git-push': 'ask' },
          allow: ['Bash(npm run typecheck *)', ' Bash(npm run typecheck *) ', ''],
          deny: ['Read(./config/prod.json)'],
          env: [{ key: 'NODE_ENV', value: 'development' }],
          hooks: [{ event: 'PostToolUse', matcher: 'Edit|Write', command: 'npx biome check --write' }],
          autoMemory: 'off',
        },
        '',
      ),
    )
    expect(out.permissions).toEqual({
      allow: ['Bash(npm run test *)', 'Bash(npm run typecheck *)'],
      ask: ['Bash(git push *)'],
      deny: ['Read(./.env)', 'Read(./config/prod.json)'],
      defaultMode: 'acceptEdits',
    })
    expect(out.env).toEqual({ NODE_ENV: 'development' })
    expect(out.hooks).toEqual({
      PostToolUse: [
        { matcher: 'Edit|Write', hooks: [{ type: 'command', command: 'npx biome check --write' }] },
      ],
    })
    expect(out.autoMemoryEnabled).toBe(false)
    expect(validateSettings(JSON.stringify(out))).toBeNull()
  })

  it('round-trip: riconosce i preset e non perde chiavi, hook e modalità sconosciute', () => {
    const base = JSON.stringify({
      model: 'claude-sonnet-5',
      permissions: {
        allow: ['Bash(npm run test *)', 'Bash(cargo build *)'],
        deny: ['Read(./.env)'],
        defaultMode: 'bypassPermissions',
        additionalDirectories: ['../shared'],
      },
      hooks: {
        PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: './check.sh' }] }],
        PostToolUse: [
          { matcher: 'Bash', hooks: [{ type: 'command', command: 'echo altro' }] },
          { matcher: 'Edit|Write', hooks: [{ type: 'command', command: 'prettier -w .' }] },
        ],
      },
    })
    const form = settingsToForm(base)
    expect(form.presets).toEqual({ 'npm-test': 'allow', 'deny-env': 'deny' })
    expect(form.allow).toEqual(['Bash(cargo build *)'])
    expect(form.hooks).toEqual([
      { event: 'PreToolUse', matcher: 'Bash', command: './check.sh' },
      { event: 'PostToolUse', matcher: 'Bash', command: 'echo altro' },
      { event: 'PostToolUse', matcher: 'Edit|Write', command: 'prettier -w .' },
    ])
    expect(form.defaultMode).toBe('')
    const same = parse(formToSettings(form, base))
    expect(same.model).toBe('claude-sonnet-5')
    expect((same.permissions as Record<string, unknown>).additionalDirectories).toEqual(['../shared'])
    expect((same.permissions as Record<string, unknown>).defaultMode).toBe('bypassPermissions')
    const hooks = same.hooks as Record<string, unknown[]>
    expect(hooks.PreToolUse).toHaveLength(1)
    expect(hooks.PostToolUse).toHaveLength(2)
    // togliere il comando rimuove solo il gruppo gestito
    expect(same.hooks).toEqual(parse(base).hooks)
    const removed = parse(formToSettings({ ...form, hooks: form.hooks.slice(0, 2) }, base))
    expect((removed.hooks as Record<string, unknown[]>).PostToolUse).toEqual([
      { matcher: 'Bash', hooks: [{ type: 'command', command: 'echo altro' }] },
    ])
  })

  it('togliendo tutto spariscono le chiavi vuote', () => {
    const base = JSON.stringify({ permissions: { allow: ['Bash(git status *)'] }, env: { A: 'b' } })
    const out = parse(formToSettings({ ...settingsToForm(base), presets: {}, env: [] }, base))
    expect(out.permissions).toBeUndefined()
    expect(out.env).toBeUndefined()
  })

  it('un JSON non valido non entra nel modulo', () => {
    expect(() => settingsToForm('{ "a": 1, }')).toThrow(/JSON non valido/)
  })

  it('variabili: parsing righe, nomi validi, doppioni e segreti', () => {
    expect(parseEnvLines(['A=1', '  # nota', 'B = due=tre', 'senza uguale', ''])).toEqual([
      { key: 'A', value: '1' },
      { key: 'B', value: 'due=tre' },
    ])
    expect(validateForm({ ...EMPTY_FORM, env: [{ key: '1X', value: 'a' }] })).toMatch(/non valido/)
    expect(
      validateForm({
        ...EMPTY_FORM,
        env: [
          { key: 'A', value: '1' },
          { key: 'A', value: '2' },
        ],
      }),
    ).toMatch(/due volte/)
    expect(looksSecret({ key: 'API_TOKEN', value: 'abc' })).toBe(true)
    expect(looksSecret({ key: 'API_TOKEN', value: '' })).toBe(false)
    expect(looksSecret({ key: 'NODE_ENV', value: 'x' })).toBe(false)
  })

  it("un preset si può spostare in un'altra lista", () => {
    const base = JSON.stringify({ permissions: { deny: ['Bash(git push *)'] } })
    const form = settingsToForm(base)
    expect(form.presets['git-push']).toBe('deny')
    const out = parse(formToSettings({ ...form, presets: { 'git-push': 'allow' } }, base))
    expect(out.permissions).toEqual({ allow: ['Bash(git push *)'] })
  })

  it('hook con opzioni o non command restano intatti; quelli nuovi si uniscono al gruppo con lo stesso matcher', () => {
    const base = JSON.stringify({
      hooks: {
        PostToolUse: [
          {
            matcher: 'Edit|Write|MultiEdit',
            hooks: [
              { type: 'command', command: 'node a.mjs', timeout: 30 },
              { type: 'command', command: 'node b.mjs' },
            ],
          },
        ],
      },
    })
    const form = settingsToForm(base)
    expect(form.hooks).toEqual([
      { event: 'PostToolUse', matcher: 'Edit|Write|MultiEdit', command: 'node b.mjs' },
    ])
    const out = parse(
      formToSettings(
        {
          ...form,
          hooks: [
            ...form.hooks,
            { event: 'PostToolUse', matcher: 'Edit|Write|MultiEdit', command: 'node c.mjs' },
            { event: 'Stop', matcher: '', command: 'node fine.mjs' },
            { event: 'Stop', matcher: '', command: '  ' },
          ],
        },
        base,
      ),
    )
    expect(out.hooks).toEqual({
      PostToolUse: [
        {
          matcher: 'Edit|Write|MultiEdit',
          hooks: [
            { type: 'command', command: 'node a.mjs', timeout: 30 },
            { type: 'command', command: 'node b.mjs' },
            { type: 'command', command: 'node c.mjs' },
          ],
        },
      ],
      Stop: [{ hooks: [{ type: 'command', command: 'node fine.mjs' }] }],
    })
  })
})
