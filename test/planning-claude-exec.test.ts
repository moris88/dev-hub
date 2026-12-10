import { describe, expect, it } from 'vitest'
import {
  CLAUDE_TOOLS,
  claudeArgs,
  claudePrompt,
  claudeSettings,
  parseClaudeLine,
  statusPaths,
  toolStatus,
} from '../src/shared/planning/claude-exec'
import { newSession, normalizeSession } from '../src/shared/planning/machine'

describe('claudeArgs', () => {
  it('limita gli strumenti, ignora le impostazioni della repo e non usa MCP', () => {
    const args = claudeArgs('sistema', [])
    expect(args[args.indexOf('--tools') + 1]).toBe(CLAUDE_TOOLS.join(','))
    expect(args[args.indexOf('--setting-sources') + 1]).toBe('')
    expect(args).toContain('--strict-mcp-config')
    expect(args).toContain('--no-session-persistence')
    expect(args[args.indexOf('--system-prompt') + 1]).toBe('sistema')
    expect(CLAUDE_TOOLS).not.toContain('Bash')
    expect(JSON.parse(args[args.indexOf('--json-schema') + 1] as string).required).toEqual(['summary'])
  })
})

describe('claudeSettings', () => {
  it('vieta lettura e scrittura di segreti e la modifica dei documenti del planning', () => {
    const deny = claudeSettings(['secret/**', 'config.local.json']).permissions.deny
    expect(deny).toContain('Read(**/.env)')
    expect(deny).toContain('Edit(**/.env.*)')
    expect(deny).toContain('Edit(./TODO.md)')
    expect(deny).not.toContain('Read(./TODO.md)')
    expect(deny).toContain('Read(./secret/**)')
    expect(deny).toContain('Edit(**/config.local.json)')
  })
  it('scarta i glob che romperebbero la regola', () => {
    const deny = claudeSettings(['a (b)', '  ']).permissions.deny
    expect(deny.some((r) => r.includes('a (b)'))).toBe(false)
  })
})

describe('claudePrompt', () => {
  it('aggiunge il controllo fallito solo se c’è', () => {
    expect(claudePrompt('task')).toBe('task')
    expect(claudePrompt('task', 'errore')).toContain('errore')
  })
})

describe('parseClaudeLine', () => {
  it('legge modello, testo, strumenti e risultato', () => {
    expect(parseClaudeLine('{"type":"system","subtype":"init","model":"m1"}')).toEqual([
      { kind: 'model', model: 'm1' },
    ])
    expect(
      parseClaudeLine('{"type":"stream_event","event":{"delta":{"type":"text_delta","text":"ciao"}}}'),
    ).toEqual([{ kind: 'text', text: 'ciao' }])
    expect(
      parseClaudeLine(
        JSON.stringify({
          type: 'assistant',
          message: {
            content: [
              {
                type: 'tool_use',
                name: 'Edit',
                input: { file_path: 'C:\\repo\\src\\a.ts' },
              },
            ],
          },
        }),
        'C:\\repo',
      ),
    ).toEqual([{ kind: 'tool', name: 'Edit', file: 'src/a.ts' }])
    const [result] = parseClaudeLine(
      JSON.stringify({
        type: 'result',
        subtype: 'success',
        is_error: false,
        structured_output: { summary: 'ok' },
        usage: { input_tokens: 2, output_tokens: 5 },
      }),
    )
    expect(result).toMatchObject({
      kind: 'result',
      ok: true,
      output: { summary: 'ok' },
      error: '',
    })
    expect(result?.kind === 'result' && result.usage?.output_tokens).toBe(5)
  })
  it('riporta gli errori e ignora le righe non valide', () => {
    const [r] = parseClaudeLine('{"type":"result","subtype":"error_max_turns","is_error":true}')
    expect(r).toMatchObject({ ok: false, error: 'error_max_turns' })
    expect(parseClaudeLine('non json')).toEqual([])
  })
})

describe('statusPaths', () => {
  it('include rinomine ed esclude .devhub', () => {
    expect(statusPaths(' M src/a.ts\0R  b.ts\0old.ts\0?? .devhub/x.json\0?? new.ts\0')).toEqual([
      'src/a.ts',
      'b.ts',
      'old.ts',
      'new.ts',
    ])
  })
})

describe('toolStatus', () => {
  it('descrive l’azione', () => {
    expect(toolStatus('Edit', 'a.ts')).toBe('Modifico a.ts…')
  })
})

describe('executor nella sessione', () => {
  it('è «api» di default e accetta solo valori noti', () => {
    const s = newSession('modify', 's1', new Date(0))
    expect(s.settings.executor).toBe('api')
    const cc = { ...s, settings: { ...s.settings, executor: 'claude-code' } }
    expect(normalizeSession(cc)?.settings.executor).toBe('claude-code')
    expect(normalizeSession({ ...s, settings: { ...s.settings, executor: 'x' } })?.settings.executor).toBe(
      'api',
    )
  })
})
