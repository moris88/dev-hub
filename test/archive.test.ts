import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  openAsBlob,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BlobReader, BlobWriter, ZipReader, ZipWriter } from '@zip.js/zip.js'
import { describe, expect, it } from 'vitest'

/** Nomi delle voci di uno ZIP, ordinati (letti con la stessa libreria del servizio). */
async function zipNames(zipPath: string): Promise<string[]> {
  const reader = new ZipReader(new BlobReader(await openAsBlob(zipPath)))
  try {
    return (await reader.getEntries()).map((e) => e.filename).sort()
  } finally {
    await reader.close()
  }
}

import { compress, extract, generateArchivePassword, listFolder } from '../src/main/services/archive'
import {
  DEFAULT_EXCLUDED,
  DEV_FILTERS,
  filterRootContent,
  ignorePatternsFor,
  isSafeEntryName,
  isSafeZipPath,
  normalizeCustomPattern,
} from '../src/shared/archive'

const tmp = () => mkdtempSync(join(tmpdir(), 'devhub-arc-'))
const put = (root: string, rel: string, text: string) => {
  const full = join(root, rel)
  mkdirSync(join(full, '..'), { recursive: true })
  writeFileSync(full, text)
}

function project(): string {
  const dir = tmp()
  put(dir, 'src/index.ts', 'console.log(1)')
  put(dir, 'src/[id]/page.tsx', 'pagina')
  put(dir, '.env', 'SECRET=1')
  put(dir, 'README.md', '# ciao')
  put(dir, 'node_modules/pkg/index.js', 'x')
  put(dir, 'dist/app.js', 'x')
  put(dir, 'debug.log', 'x')
  put(dir, 'vecchio.zip', 'x')
  put(dir, '.git/config', 'x')
  put(dir, 'backup_2026/a.txt', 'x')
  return dir
}

describe('utilità', () => {
  it('password: 14 caratteri, diverse ogni volta', () => {
    const a = generateArchivePassword()
    expect(a).toHaveLength(14)
    expect(generateArchivePassword()).not.toBe(a)
  })

  it('filtri: di default si escludono git, node_modules, build e log', () => {
    expect(DEFAULT_EXCLUDED.sort()).toEqual(['build', 'git', 'logs', 'next', 'nodeModules'])
    expect(ignorePatternsFor(['logs'])).toEqual(['**/*.log'])
    expect(ignorePatternsFor([])).toEqual([])
    expect(DEV_FILTERS.length).toBeGreaterThan(8)
  })

  it('voci e percorsi sicuri', () => {
    expect(filterRootContent(['a', 'backup_1', 'x.ZIP', 'b.txt'])).toEqual(['a', 'b.txt'])
    expect(['a', '..', '', 'a/b', 'a\\b'].map(isSafeEntryName)).toEqual([true, false, false, false, false])
    expect(['a/b.txt', '../x', 'a/../../x', '/etc/passwd', 'C:\\x', 'a\\..\\x'].map(isSafeZipPath)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
    ])
  })
})

describe('backup ZIP con password', () => {
  it('elenca la cartella: cartelle prima, senza zip e vecchi backup', async () => {
    const list = await listFolder(project())
    expect(list.map((e) => e.name)).toEqual(
      ['.git', 'dist', 'node_modules', 'src', '.env', 'debug.log', 'README.md'].sort((a, b) => {
        const dirs = ['.git', 'dist', 'node_modules', 'src']
        const da = dirs.includes(a)
        const db = dirs.includes(b)
        return da === db ? a.localeCompare(b) : da ? -1 : 1
      }),
    )
    expect(list.find((e) => e.name === 'src')?.isDirectory).toBe(true)
  })

  it('comprime con le opzioni, cifra e si estrae con la password', async () => {
    const src = project()
    const out = join(tmp(), 'b.zip')
    const progress: number[] = []
    const res = await compress(
      {
        sourceDir: src,
        items: ['src', '.env', 'README.md', 'node_modules', 'debug.log'],
        outputPath: out,
        excludedFilters: DEFAULT_EXCLUDED,
      },
      (p) => progress.push(p.processedBytes),
    )
    expect(res.password).toHaveLength(14)
    expect(res.fileCount).toBe(4)
    const names = await zipNames(out)
    expect(names).toEqual(['.env', 'README.md', 'src/[id]/page.tsx', 'src/index.ts'])
    // i contenuti non si leggono senza password
    expect(readFileSync(out).includes('console.log(1)')).toBe(false)

    const dest = tmp()
    const ex = await extract({
      zipPath: out,
      destinationDir: dest,
      password: res.password,
    })
    expect(ex.fileCount).toBe(4)
    expect(ex.extractedTo.startsWith(join(dest, 'extracted_b_'))).toBe(true)
    expect(readFileSync(join(ex.extractedTo, 'src/[id]/page.tsx'), 'utf8')).toBe('pagina')
    expect(readFileSync(join(ex.extractedTo, '.env'), 'utf8')).toBe('SECRET=1')
  })

  it('i filtri escludono quello che chiedi (es. .env e AI) e includono node_modules se vuoi', async () => {
    const src = project()
    put(src, 'CLAUDE.md', 'x')
    put(src, '.github/workflows/ci.yml', 'x')
    const out = join(tmp(), 'f.zip')
    await compress(
      {
        sourceDir: src,
        items: ['.env', 'CLAUDE.md', '.github', 'node_modules', 'README.md'],
        outputPath: out,
        excludedFilters: ['env', 'ai', 'github'],
      },
      () => undefined,
    )
    expect(await zipNames(out)).toEqual(['README.md', 'node_modules/pkg/index.js'])
  })

  it('password sbagliata: errore chiaro e nessuna cartella lasciata', async () => {
    const src = project()
    const out = join(tmp(), 'p.zip')
    await compress({ sourceDir: src, items: ['src'], outputPath: out, excludedFilters: [] }, () => undefined)
    const dest = tmp()
    await expect(extract({ zipPath: out, destinationDir: dest, password: 'sbagliata' })).rejects.toThrow(
      /Estrazione fallita/,
    )
    expect(readdirSync(dest)).toEqual([])
    await expect(extract({ zipPath: out, destinationDir: dest, password: '' })).rejects.toThrow(/password/)
  })

  it('rifiuta percorsi che uscirebbero dalla cartella (zip slip)', async () => {
    const writer = new ZipWriter(new BlobWriter('application/zip'))
    await writer.add('../fuori.txt', new BlobReader(new Blob(['x'])))
    const path = join(tmp(), 'evil.zip')
    writeFileSync(path, Buffer.from(await (await writer.close()).arrayBuffer()))
    const dest = tmp()
    await expect(extract({ zipPath: path, destinationDir: dest, password: 'x' })).rejects.toThrow(
      /Unsafe filename|non sicuro/,
    )
    expect(existsSync(join(dest, '..', 'fuori.txt'))).toBe(false)
    expect(readdirSync(dest)).toEqual([])
  })

  it('errori di input: niente selezione, nessun file, cartella o estensione errate', async () => {
    const src = project()
    const base = {
      sourceDir: src,
      outputPath: join(tmp(), 'x.zip'),
      excludedFilters: [] as string[],
    }
    await expect(compress({ ...base, items: [] }, () => undefined)).rejects.toThrow(/almeno un elemento/)
    await expect(
      compress({ ...base, items: ['debug.log'], excludedFilters: ['logs'] }, () => undefined),
    ).rejects.toThrow(/Nessun file/)
    expect(existsSync(base.outputPath)).toBe(false)
    await expect(compress({ ...base, items: ['../x'] }, () => undefined)).rejects.toThrow(/non valido/)
    await expect(
      compress({ ...base, items: ['src'], sourceDir: join(src, 'no') }, () => undefined),
    ).rejects.toThrow(/non trovata/)
    await expect(
      compress({ ...base, items: ['src'], outputPath: join(tmp(), 'x.txt') }, () => undefined),
    ).rejects.toThrow(/\.zip/)
  })
})

describe('voci personalizzate del backup', () => {
  it('normalizza i percorsi e rifiuta quelli fuori dalla cartella', () => {
    expect(normalizeCustomPattern(' ./docs\\guide/ ')).toBe('docs/guide')
    expect(normalizeCustomPattern('**/*.sql')).toBe('**/*.sql')
    for (const bad of ['', '../x', '/etc', 'C:/x', 'a/../b', './'])
      expect(normalizeCustomPattern(bad)).toBeNull()
  })

  it('include i file scelti anche se esclusi dai filtri', async () => {
    const src = project()
    put(src, 'note/appunti.txt', 'x')
    const out = join(tmp(), 'c.zip')
    await compress(
      {
        sourceDir: src,
        items: ['README.md'],
        outputPath: out,
        excludedFilters: DEFAULT_EXCLUDED,
        customInclude: ['note', 'node_modules/pkg/index.js'],
      },
      () => undefined,
    )
    const names = await zipNames(out)
    expect(names).toEqual(['README.md', 'node_modules/pkg/index.js', 'note/appunti.txt'])
  })
})
