import { describe, expect, it } from 'vitest'
import {
  buildDataContext,
  CHAT_SOURCES,
  groupCounts,
  normalizeSources,
  pickableItems,
  safeUrl,
} from '../src/shared/chat'
import {
  ATTACH_MAX_CHARS,
  ATTACH_TOTAL_MAX_CHARS,
  attachmentKind,
  attachmentsContext,
  type ChatAttachment,
  clipAttachmentText,
  normalizeAttachments,
} from '../src/shared/chat-attachments'
import { newApiRequest, newSnippet } from '../src/shared/factories'

const NOW = new Date('2026-12-03T10:00:00Z')
const base = { projects: [], sprints: [], tasks: [], notes: [], documents: [], estimates: [] }
const kv = (key: string, value: string) => ({ id: key, key, value, enabled: true })

describe('contesto: Snippets, API e SQL', () => {
  const snippet = newSnippet({ title: 'Somma', code: 'const a = 1\nconsole.log(a + 1)' })
  const request = newApiRequest({
    title: 'Lista post',
    method: 'POST',
    url: 'https://user:pw@api.test/posts?id=1&api_key=SEGRETO&token=XYZ',
    headers: [kv('Authorization', 'Bearer SEGRETO'), kv('Accept', 'application/json')],
    auth: { type: 'bearer', token: 'SEGRETO-TOKEN', username: '', password: 'PW-SEGRETA' },
    bodyType: 'json',
    body: '{"a":1}',
  })
  const data = {
    ...base,
    snippets: [snippet],
    requests: [request],
    sqlQueries: [
      {
        id: 'q1',
        title: 'Conta',
        sql: 'SELECT count(*) FROM clienti',
        source: 'c1',
        createdAt: '',
        updatedAt: '',
        deletedAt: null,
      },
    ],
    sqlConnections: [
      {
        id: 'c1',
        name: 'Produzione',
        engine: 'postgres' as const,
        file: '',
        host: 'db.test',
        port: 5432,
        database: 'app',
        user: 'admin',
        password: 'PASSWORD-DB',
        ssl: true,
        createdAt: '',
        updatedAt: '',
      },
    ],
    sqlCsv: [
      {
        id: 'f1',
        path: 'C:\\dati\\clienti.csv',
        table: 'clienti',
        delimiter: '',
        header: true,
        createdAt: '',
        updatedAt: '',
      },
    ],
  }

  it('include codice, richieste e SQL', () => {
    const text = buildDataContext(data, NOW)
    expect(text).toContain('## Snippets')
    expect(text).toContain('console.log(a + 1)')
    expect(text).toContain('## API')
    expect(text).toContain('POST https://api.test/posts')
    expect(text).toContain('Accept: application/json')
    expect(text).toContain('## SQL (1 query salvate, 1 connessioni, 1 file CSV')
    expect(text).toContain('SELECT count(*) FROM clienti')
    expect(text).toContain('sorgente Produzione')
    expect(text).toContain('db.test:5432, database app')
    expect(text).toContain('clienti.csv')
  })

  it('non fa mai uscire credenziali, token o password', () => {
    const text = buildDataContext(data, NOW)
    for (const secret of ['SEGRETO', 'XYZ', 'PW-SEGRETA', 'PASSWORD-DB', 'user:pw', 'admin'])
      expect(text).not.toContain(secret)
    expect(text).toContain('Authorization: ***')
    expect(text).toMatch(/api_key=\[(omesso|TOKEN_\d+)\]/)
  })

  it('rispetta gruppi esclusi e selezione puntuale', () => {
    const none = Object.fromEntries(CHAT_SOURCES.map((s) => [s.id, false])) as never
    expect(buildDataContext(data, NOW, undefined, none)).not.toContain('Snippets')
    const only = buildDataContext(data, NOW, undefined, normalizeSources({}), { sql: ['q1'], snippets: [] })
    expect(only).toContain('SELECT count(*)')
    expect(only).not.toContain('Produzione":')
    expect(only).not.toContain('console.log')
    expect(only).toContain('snippet')
  })

  it('elenca gli elementi scegliibili con i gruppi per tipo', () => {
    const items = pickableItems(data)
    expect(items.snippets).toHaveLength(1)
    expect(items.requests[0]?.facets).toContain('metodo: POST')
    expect(items.sql.map((i) => i.hint)).toEqual(['query', 'postgres', 'CSV'])
    expect(items.sql[0]?.facets).toContain('sorgente: Produzione')
    expect(groupCounts(data, { sql: ['q1'] }).sql).toEqual({ shown: 1, total: 3 })
  })

  it('safeUrl toglie credenziali e valori sensibili', () => {
    expect(safeUrl('https://a:b@h.test/x?q=1&password=zz')).toBe('https://h.test/x?q=1&password=[omesso]')
    expect(safeUrl('/solo/percorso')).toBe('/solo/percorso')
  })
})

describe('allegati della chat', () => {
  const att = (over: Partial<ChatAttachment> = {}): ChatAttachment => ({
    id: 'a1',
    name: 'spec.pdf',
    kind: 'pdf',
    text: 'Testo del documento',
    chars: 19,
    truncated: false,
    pages: 3,
    addedAt: '',
    ...over,
  })

  it('accetta solo PDF e Markdown', () => {
    expect(attachmentKind('A.PDF')).toBe('pdf')
    expect(attachmentKind('note.md')).toBe('md')
    expect(attachmentKind('x.markdown')).toBe('md')
    expect(attachmentKind('x.docx')).toBeNull()
    expect(attachmentKind('senza-estensione')).toBeNull()
  })

  it('taglia i testi lunghi e pulisce i caratteri di controllo', () => {
    const r = clipAttachmentText(`${'a'.repeat(ATTACH_MAX_CHARS + 10)}`)
    expect(r.truncated).toBe(true)
    expect(r.text).toHaveLength(ATTACH_MAX_CHARS)
    expect(r.chars).toBe(ATTACH_MAX_CHARS + 10)
    expect(clipAttachmentText('a\u0000b\r\nc').text).toBe('ab\nc')
  })

  it('normalizza file vecchi o malformati', () => {
    expect(normalizeAttachments(undefined)).toEqual([])
    expect(normalizeAttachments([null, { id: 1 }, { id: 'x', name: 'n', kind: 'exe', text: 't' }])).toEqual(
      [],
    )
    expect(normalizeAttachments([{ id: 'x', name: 'n.md', kind: 'md', text: 'ciao' }])[0]).toMatchObject({
      kind: 'md',
      chars: 4,
      pages: null,
    })
  })

  it('costruisce il testo di contesto e rispetta il budget totale', () => {
    expect(attachmentsContext([])).toBe('')
    const one = attachmentsContext([att()])
    expect(one).toContain('Allegato 1: spec.pdf (PDF, 3 pagine)')
    expect(one).toContain('Testo del documento')
    const big = Array.from({ length: 4 }, (_, i) =>
      att({
        id: `b${i}`,
        name: `b${i}.md`,
        kind: 'md',
        text: 'x'.repeat(ATTACH_MAX_CHARS),
        chars: ATTACH_MAX_CHARS,
        pages: null,
      }),
    )
    const total = attachmentsContext(big)
    expect(total.length).toBeLessThan(ATTACH_TOTAL_MAX_CHARS + 2_000)
    expect(total).toContain('testo parziale')
  })
})
