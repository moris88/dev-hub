import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { newSession, normalizeSession } from '@shared/planning/machine'
import { attachmentName, docRel, isPlanDir, planDirName } from '@shared/planning/paths'
import { requirementsText } from '@shared/planning/prompts'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../src/main/services/app-notify', () => ({ notifyApp: () => {} }))

vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({ listGitRepos: async () => [] }),
}))
const ai = vi.hoisted(() => ({ prompts: [] as string[] }))
vi.mock('../src/main/services/ai', () => ({
  explain: (e: unknown) => e,
  callTool: async (_s: string, prompt: string) => {
    ai.prompts.push(prompt)
    return { input: { content: '# Recap\n- dal bando' }, model: 'm' }
  },
}))
vi.mock('../src/main/services/chat-files', () => ({
  pdfText: async (data: Uint8Array) => ({ text: Buffer.from(data).toString('utf-8'), pages: 1 }),
}))

import { addAttachments, removeAttachment, writeRecap } from '../src/main/services/planning/attachments'
import {
  advance,
  change,
  readSession,
  saveRequirements,
  startSession,
} from '../src/main/services/planning/session'

describe('cartella del planning (puro)', () => {
  it('nomi e percorsi', () => {
    expect(planDirName(new Date('2026-12-10T10:00:00Z'), 'Quiz per dòminio!', 'abc')).toBe(
      '.devhub/plans/2026-12-10-quiz-per-dominio',
    )
    expect(planDirName(new Date('2026-12-10T10:00:00Z'), '', 'AB-12cd34ef')).toBe(
      '.devhub/plans/2026-12-10-ab12cd34',
    )
    expect(docRel('planning/x', 'PLAN')).toBe('planning/x/PLAN.md')
    expect(docRel('planning/x', 'README')).toBe('README.md')
    expect(docRel('', 'TODO')).toBe('TODO.md')
    expect(isPlanDir('planning/../x')).toBe(false)
    expect(attachmentName('C:\\a\\Bando gara.PDF')).toBe('Bando-gara.pdf')
    expect(attachmentName('x.exe')).toBeNull()
  })

  it('RECAP.md entra nei requisiti per l’AI; le sessioni vecchie restano senza cartella', () => {
    const s = { ...newSession('create', 'a', new Date()), recap: 'scadenza 31/12' }
    expect(requirementsText(s)).toContain('RECAP.md')
    expect(normalizeSession({ ...s, dir: '../fuori' })?.dir).toBe('')
  })
})

describe('allegati e RECAP.md', () => {
  let root: string
  let work: string
  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-pattach-'))
    work = path.join(root, 'app')
    await fs.mkdir(work)
    await fs.writeFile(path.join(root, 'bando.pdf'), 'testo del bando')
    await fs.writeFile(path.join(root, 'note.txt'), 'x')
  })
  afterAll(() => fs.rm(root, { recursive: true, force: true }))

  it('copia i PDF, scrive RECAP.md una volta e rinomina la cartella dal titolo', async () => {
    const s = await startSession(work, 'create')
    await change(work, s.id, (x) => ({
      ...x,
      contextAt: '2026-12-22T10:00:00.000Z',
      contextDoc: '# Progetto',
    }))
    await advance(work, s.id)
    await expect(addAttachments(work, s.id, [path.join(root, 'note.txt')])).rejects.toThrow(/PDF/)
    const pdf = path.join(root, 'bando.pdf')
    const added = await addAttachments(work, s.id, [pdf, pdf])
    expect(added.attachments).toEqual(['bando.pdf', 'bando-2.pdf'])
    const removed = await removeAttachment(work, s.id, 'bando-2.pdf')
    expect(removed.attachments).toEqual(['bando.pdf'])
    const recap = await writeRecap(work, s.id)
    expect(ai.prompts.at(-1)).toContain('testo del bando')
    expect(recap.recap).toContain('dal bando')
    expect(await fs.readFile(path.join(work, s.dir, 'RECAP.md'), 'utf-8')).toContain('# Recap')
    await saveRequirements(work, s.id, { functional: 'Gestione quiz', nonFunctional: '', extra: '' })
    const next = await advance(work, s.id)
    expect(next.dir).toMatch(/-gestione-quiz$/)
    expect(await fs.readdir(path.join(work, next.dir))).toEqual(
      expect.arrayContaining(['RECAP.md', 'allegati']),
    )
    expect((await readSession(work, s.id))?.step).not.toBe('requirements')
    await expect(writeRecap(work, s.id)).rejects.toThrow(/requisiti/)
  })
})
