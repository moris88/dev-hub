import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  appLabel,
  contentText,
  filterProjects,
  parseSessionLine,
  projectLabel,
  sessionMessages,
  sessionTitle,
} from '../src/shared/claude-history'

const line = (o: Record<string, unknown>) => JSON.stringify(o)
const user = (text: string, extra: Record<string, unknown> = {}) =>
  line({
    type: 'user',
    message: { role: 'user', content: [{ type: 'text', text }] },
    timestamp: '2026-12-05T10:00:00Z',
    cwd: 'E:\\Progetti\\app',
    entrypoint: 'claude-vscode',
    ...extra,
  })
const assistant = (content: unknown) =>
  line({ type: 'assistant', message: { role: 'assistant', content }, timestamp: '2026-12-05T10:00:05Z' })

describe('trascrizioni di Claude Code', () => {
  it('testo dei contenuti, strumenti per nome, risultati omessi', () => {
    expect(contentText('ciao')).toBe('ciao')
    expect(
      contentText([
        { type: 'text', text: 'Leggo' },
        { type: 'tool_use', name: 'Read' },
        { type: 'tool_result', content: 'segreto' },
      ]),
    ).toBe('Leggo\n[strumento: Read]')
  })

  it('scarta righe di servizio, sottoagenti, meta e promemoria; riconosce l’applicazione', () => {
    expect(parseSessionLine('{rotto')).toBeNull()
    expect(parseSessionLine(line({ type: 'queue-operation' }))).toBeNull()
    expect(parseSessionLine(user('x', { isSidechain: true }))).toBeNull()
    expect(parseSessionLine(user('<system-reminder>…'))).toBeNull()
    const m = parseSessionLine(user('sistema i warning'))
    expect(m).toMatchObject({
      role: 'user',
      text: 'sistema i warning',
      app: 'VS Code',
      cwd: 'E:\\Progetti\\app',
    })
    expect(appLabel('claude-desktop')).toBe('App desktop')
    expect(appLabel('cli')).toBe('Terminale')
  })

  it('titolo dal riepilogo o dalla prima domanda; messaggi in ordine', () => {
    const lines = [user('<command-name>/clear</command-name>'), user('prima domanda'), assistant('risposta')]
    expect(sessionTitle(lines)).toBe('prima domanda')
    expect(sessionTitle([line({ type: 'summary', summary: 'Riepilogo' }), ...lines])).toBe('Riepilogo')
    expect(sessionTitle([assistant('solo risposta')])).toBe('(senza domande)')
    expect(sessionMessages(lines).messages.map((m) => m.role)).toEqual(['user', 'assistant'])
  })

  it('etichetta e filtro dei progetti', () => {
    const p = { id: 'E--Progetti-app', cwd: 'E:\\Progetti\\app', sessions: 1, memories: 0, updatedAt: '' }
    expect(projectLabel(p)).toBe('app')
    expect(projectLabel({ ...p, cwd: '' })).toBe('E--Progetti-app')
    expect(filterProjects([p], 'progetti')).toHaveLength(1)
    expect(filterProjects([p], 'altro')).toHaveLength(0)
  })
})

describe('servizio in sola lettura', () => {
  let home = ''
  beforeAll(async () => {
    home = await fs.mkdtemp(path.join(os.tmpdir(), 'cc-home-'))
    const dir = path.join(home, '.claude', 'projects', 'E--Progetti-app')
    await fs.mkdir(path.join(dir, 'memory'), { recursive: true })
    await fs.writeFile(path.join(dir, 'abc-1.jsonl'), [user('ciao'), assistant('salve')].join('\n'))
    await fs.writeFile(path.join(dir, 'memory', 'MEMORY.md'), '- [Nota](nota.md)')
    await fs.writeFile(path.join(dir, 'memory', 'nota.md'), 'testo')
    vi.spyOn(os, 'homedir').mockReturnValue(home)
  })
  afterAll(async () => {
    vi.restoreAllMocks()
    await fs.rm(home, { recursive: true, force: true })
  })

  it('progetti, memoria, sessioni e trascrizione; rifiuta id non validi', async () => {
    const h = await import('../src/main/services/claude-history')
    const [p] = await h.claudeProjects()
    expect(p).toMatchObject({ id: 'E--Progetti-app', cwd: 'E:\\Progetti\\app', sessions: 1, memories: 2 })
    expect((await h.claudeMemory('E--Progetti-app')).map((f) => f.name)).toEqual(['MEMORY.md', 'nota.md'])
    const [s] = await h.claudeSessions('E--Progetti-app')
    expect(s).toMatchObject({ id: 'abc-1', title: 'ciao', app: 'VS Code' })
    const view = await h.claudeSession('E--Progetti-app', 'abc-1')
    expect(view.messages.map((m) => m.text)).toEqual(['ciao', 'salve'])
    await expect(h.claudeMemory('..')).rejects.toThrow()
    await expect(h.claudeSession('E--Progetti-app', '../x')).rejects.toThrow()
  })

  it('elimina per sempre la sessione e la sua cartella di supporto', async () => {
    const h = await import('../src/main/services/claude-history')
    const dir = path.join(home, '.claude', 'projects', 'E--Progetti-app')
    await fs.writeFile(path.join(dir, 'da-togliere.jsonl'), user('via'))
    await fs.mkdir(path.join(dir, 'da-togliere'))
    await fs.writeFile(path.join(dir, 'da-togliere', 'custom-title.json'), '{}')
    await expect(h.claudeDeleteSession('E--Progetti-app', '../abc-1')).rejects.toThrow()
    await h.claudeDeleteSession('E--Progetti-app', 'da-togliere')
    await expect(fs.stat(path.join(dir, 'da-togliere.jsonl'))).rejects.toThrow()
    await expect(fs.stat(path.join(dir, 'da-togliere'))).rejects.toThrow()
    expect((await h.claudeSessions('E--Progetti-app')).map((x) => x.id)).toEqual(['abc-1'])
    await expect(h.claudeDeleteSession('E--Progetti-app', 'da-togliere')).rejects.toThrow(/non trovata/)
  })
})
