import {
  DEFAULT_SCAFFOLD,
  installCommands,
  normalizeScaffold,
  packageName,
  scaffoldFiles,
  scaffoldPackages,
  scaffoldScripts,
} from '@shared/git-scaffold'
import { describe, expect, it } from 'vitest'

const paths = (o = DEFAULT_SCAFFOLD, name = 'app') => scaffoldFiles(name, o).map((f) => f.path)

describe('git-scaffold', () => {
  it('normalizza le opzioni', () => {
    expect(normalizeScaffold(null)).toBeNull()
    expect(normalizeScaffold('x')).toBeNull()
    expect(normalizeScaffold({})).toEqual(DEFAULT_SCAFFOLD)
    expect(normalizeScaffold({ template: 'altro', vitest: false, husky: 'si' })).toEqual({
      ...DEFAULT_SCAFFOLD,
      vitest: false,
    })
    expect(normalizeScaffold({ template: 'vanilla' })?.template).toBe('vanilla')
  })

  it('ricava un nome di pacchetto valido', () => {
    expect(packageName('Mio Progetto!')).toBe('mio-progetto')
    expect(packageName('___')).toBe('app')
  })

  it('elenca i pacchetti in base alle scelte', () => {
    const all = scaffoldPackages(DEFAULT_SCAFFOLD)
    expect(all.deps).toEqual(['react', 'react-dom'])
    for (const p of [
      'vite',
      'typescript',
      'tailwindcss',
      '@tailwindcss/vite',
      'vitest',
      'jsdom',
      '@commitlint/cli',
      'secretlint',
      'husky',
    ])
      expect(all.devDeps).toContain(p)
    const min = scaffoldPackages({
      template: 'vanilla',
      tailwind: false,
      vitest: false,
      commitlint: false,
      secretlint: false,
      husky: false,
    })
    expect(min.deps).toEqual([])
    expect(min.devDeps).toEqual(['vite', 'typescript'])
  })

  it('genera i file coerenti con le scelte', () => {
    const full = paths()
    for (const p of [
      'package.json',
      'vite.config.ts',
      'src/main.tsx',
      'src/App.test.tsx',
      '.husky/commit-msg',
      '.husky/pre-commit',
      'commitlint.config.mjs',
      '.secretlintrc.json',
      '.gitignore',
    ])
      expect(full).toContain(p)
    const van = paths({
      ...DEFAULT_SCAFFOLD,
      template: 'vanilla',
      vitest: false,
      husky: false,
      commitlint: false,
    })
    expect(van).toContain('src/main.ts')
    expect(van).not.toContain('src/counter.test.ts')
    expect(van.some((p) => p.startsWith('.husky') || p === 'commitlint.config.mjs')).toBe(false)
    const hooks = scaffoldFiles('app', DEFAULT_SCAFFOLD).filter((f) => f.executable)
    expect(hooks.map((f) => f.path).sort()).toEqual(['.husky/commit-msg', '.husky/pre-commit'])
  })

  it('package.json e vite.config sono validi', () => {
    const files = scaffoldFiles('Mio App', DEFAULT_SCAFFOLD)
    const pkg = JSON.parse(files.find((f) => f.path === 'package.json')?.content ?? '') as {
      name: string
      scripts: Record<string, string>
    }
    expect(pkg.name).toBe('mio-app')
    expect(pkg.scripts).toEqual(scaffoldScripts(DEFAULT_SCAFFOLD))
    const vite = files.find((f) => f.path === 'vite.config.ts')?.content ?? ''
    expect(vite).toContain('react(), tailwindcss()')
    expect(vite).toContain("environment: 'jsdom'")
  })

  it('comandi manuali', () => {
    expect(installCommands(DEFAULT_SCAFFOLD)[0]).toBe('pnpm add react react-dom')
    expect(installCommands({ ...DEFAULT_SCAFFOLD, template: 'vanilla' })).toHaveLength(1)
  })
})
