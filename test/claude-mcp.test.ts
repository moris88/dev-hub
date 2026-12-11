import { describe, expect, it } from 'vitest'
import {
  emptyServer,
  MCP_PRESETS,
  mcpSecrets,
  mcpToJson,
  parseMcp,
  parseMcpAi,
  parsePairs,
  uniqueServerName,
  validateMcp,
  validateServers,
} from '../src/shared/claude-mcp'
import {
  classifyPath,
  claudePath,
  claudeTemplate,
  kindsFor,
  validateClaudeContent,
} from '../src/shared/git-claude'

/** Segnaposto letterale `${NOME}` di Claude Code. */
const v = (name: string) => ['$', '{', name, '}'].join('')
const parse = (t: string) => JSON.parse(t) as Record<string, unknown>

describe('.mcp.json', () => {
  it('è un file della repo, non della configurazione generale', () => {
    expect(claudePath('mcp')).toBe('.mcp.json')
    expect(classifyPath('.mcp.json')?.kind).toBe('mcp')
    expect(kindsFor('user')).not.toContain('mcp')
    expect(validateClaudeContent('mcp', '', claudeTemplate('mcp'))).toBeNull()
  })

  it('validateMcp: forma di stdio, http e tipi sconosciuti', () => {
    expect(validateMcp('{')).toMatch(/JSON non valido/)
    expect(validateMcp('{}')).toMatch(/mcpServers/)
    expect(validateMcp('{"mcpServers":{"a":{"type":"stdio"}}}')).toMatch(/command/)
    expect(validateMcp('{"mcpServers":{"a":{"type":"http","url":"ftp://x"}}}')).toMatch(/url/)
    expect(validateMcp('{"mcpServers":{"a":{"type":"ws","url":"https://x"}}}')).toMatch(/Tipo/)
    expect(validateMcp('{"mcpServers":{"a b":{"command":"x"}}}')).toMatch(/Nome/)
    expect(validateMcp('{"mcpServers":{"a":{"url":"https://x"}}}')).toBeNull()
  })

  it('round-trip: conserva chiavi sconosciute di file e server', () => {
    const base = JSON.stringify({
      extra: 1,
      mcpServers: {
        pw: { command: 'npx', args: ['-y', '@playwright/mcp@latest'], timeout: 5 },
        gh: {
          type: 'http',
          url: 'https://api.githubcopilot.com/mcp/',
          headers: { Authorization: `Bearer ${v('T')}` },
        },
      },
    })
    const servers = parseMcp(base)
    expect(servers.map((s) => [s.name, s.type])).toEqual([
      ['pw', 'stdio'],
      ['gh', 'http'],
    ])
    const out = parse(mcpToJson(servers, base))
    expect(out.extra).toBe(1)
    expect((out.mcpServers as Record<string, unknown>).pw).toEqual({
      type: 'stdio',
      timeout: 5,
      command: 'npx',
      args: ['-y', '@playwright/mcp@latest'],
    })
    // cambiando tipo spariscono i campi dell'altro tipo
    const switched = parse(
      mcpToJson([{ ...(servers[0] ?? emptyServer('pw')), type: 'http', url: 'https://x' }], base),
    )
    expect((switched.mcpServers as Record<string, Record<string, unknown>>).pw?.command).toBeUndefined()
  })

  it('il modulo legge anche un server ancora senza comando, ma il file non si può salvare', () => {
    const json = mcpToJson([emptyServer('nuovo')], '')
    expect(parseMcp(json)).toEqual([emptyServer('nuovo')])
    expect(validateMcp(json)).toMatch(/command/)
    const filled = mcpToJson([{ ...emptyServer('nuovo'), command: 'npx', args: ['-y', 'x'] }], json)
    expect(validateMcp(filled)).toBeNull()
    expect(() => parseMcp('{"altro":1}')).toThrow(/mcpServers/)
  })

  it('controlli del modulo, segreti in chiaro, nomi unici e coppie', () => {
    expect(validateServers([emptyServer('a'), emptyServer('a')])).toMatch(/due volte/)
    expect(validateServers([{ ...emptyServer('a'), env: [{ key: '1x', value: '' }] }])).toMatch(/Variabile/)
    expect(
      mcpSecrets([
        { ...emptyServer('a'), env: [{ key: 'API_KEY', value: 'abc' }] },
        { ...emptyServer('b'), env: [{ key: 'API_KEY', value: v('API_KEY') }] },
      ]),
    ).toEqual(['a: API_KEY'])
    expect(uniqueServerName('github', [emptyServer('github'), emptyServer('github-2')])).toBe('github-3')
    expect(parsePairs(['Authorization: Bearer x', 'rotto', '# c'], ':')).toEqual([
      { key: 'Authorization', value: 'Bearer x' },
    ])
  })

  it('i server pronti producono un file valido', () => {
    const json = mcpToJson(
      MCP_PRESETS.map((p) => p.server),
      '',
    )
    expect(validateMcp(json)).toBeNull()
  })

  it('parseMcpAi scarta i server malformati', () => {
    const r = parseMcpAi({
      servers: [
        { name: 'pw', type: 'stdio', command: 'npx', args: ['-y', 'x'] },
        { name: 'rotto', type: 'http', url: 'nope' },
        { name: 'pw', type: 'stdio', command: 'npx' },
      ],
      notes: 'ok',
    })
    expect(r.servers.map((s) => s.name)).toEqual(['pw'])
    expect(r.rejected).toEqual(['rotto'])
    expect(() => parseMcpAi({ servers: [], notes: '' })).toThrow()
  })
})
