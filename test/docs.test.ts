import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => '.' } }))

describe('listDocs', () => {
  it('legge solo i .md, in ordine, e gestisce la cartella assente', async () => {
    const { listDocs } = await import('../src/main/services/docs')
    const dir = await mkdtemp(path.join(tmpdir(), 'docs-'))
    await writeFile(path.join(dir, 'b.md'), '# B')
    await writeFile(path.join(dir, 'a.md'), '# A')
    await writeFile(path.join(dir, 'x.txt'), 'no')
    expect((await listDocs(dir)).map((d) => d.name)).toEqual(['a.md', 'b.md'])
    expect(await listDocs(path.join(dir, 'manca'))).toEqual([])
  })

  it('i documenti del repo hanno un titolo e i link interni puntano a file esistenti', async () => {
    const { listDocs } = await import('../src/main/services/docs')
    const docs = await listDocs('docs')
    expect(docs.length).toBeGreaterThanOrEqual(6)
    const names = new Set(docs.map((d) => d.name))
    for (const d of docs) {
      expect(d.content).toMatch(/^# .+/m)
      for (const m of d.content.matchAll(/\]\(([^)#:]+\.md)\)/g)) expect(names.has(m[1] as string)).toBe(true)
    }
  })
})
