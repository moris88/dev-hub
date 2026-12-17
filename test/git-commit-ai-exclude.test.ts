import { commitAiExclude, prepareDiff } from '@shared/git-diff'
import { describe, expect, it } from 'vitest'

describe('commitAiExclude: all’AI solo file di codice', () => {
  it.each([
    'src/a.ts',
    'src/b.tsx',
    'lib/c.js',
    'ui/d.jsx',
    'src/types.d.ts',
    'public/index.html',
    'styles/app.css',
    'app/main.py',
    'src/Main.java',
    'cmd/server.go',
    'scripts/build.ps1',
  ])('accetta %s', (path) => {
    expect(commitAiExclude(path)).toBeNull()
  })

  it.each([
    ['package-lock.json', 'lockfile'],
    ['pnpm-lock.yaml', 'lockfile'],
    ['yarn.lock', 'lockfile'],
    ['README.md', 'documentazione'],
    ['docs/guida.mdx', 'documentazione'],
    ['data.json', 'file di configurazione'],
    ['ci.yml', 'file di configurazione'],
    ['slides.pptx', 'documento o foglio'],
    ['relazione.docx', 'documento o foglio'],
    ['conti.xlsx', 'documento o foglio'],
    ['app.db', 'database'],
    ['dump.sql', 'database'],
    ['.env.local', 'file di ambiente (segreti)'],
    ['vite.config.ts', 'file di configurazione'],
    ['tsconfig.json', 'file di configurazione'],
    ['logo.svg', 'non è un file di codice'],
    ['notes.txt', 'documentazione'],
  ])('esclude %s (%s)', (path, reason) => {
    expect(commitAiExclude(path)).toBe(reason)
  })

  it('riconosce anche i percorsi con barre rovesciate', () => {
    expect(commitAiExclude('src\\config\\settings.json')).toBe('file di configurazione')
  })
})

describe('prepareDiff con extraExclude', () => {
  const patch = [
    'diff --git a/src/a.ts b/src/a.ts',
    '--- a/src/a.ts',
    '+++ b/src/a.ts',
    '@@ -1 +1 @@',
    '-const a = 1',
    '+const a = 2',
    'diff --git a/README.md b/README.md',
    '--- a/README.md',
    '+++ b/README.md',
    '@@ -1 +1 @@',
    '-x',
    '+y',
    '',
  ].join('\n')

  it('invia solo i file che la regola accetta e dichiara gli altri', () => {
    const prepared = prepareDiff(patch, { extraExclude: commitAiExclude })
    expect(prepared.included.map((f) => f.path)).toEqual(['src/a.ts'])
    expect(prepared.excluded).toEqual([{ path: 'README.md', reason: 'documentazione' }])
    expect(prepared.text).not.toContain('README.md')
  })

  it('senza la regola il comportamento resta quello di prima', () => {
    const prepared = prepareDiff(patch)
    expect(prepared.included.map((f) => f.path)).toEqual(['src/a.ts', 'README.md'])
  })
})
