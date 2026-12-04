import {
  DEFAULT_SCAFFOLD,
  installCommands,
  normalizeScaffold,
  packageName,
  pmArgs,
  type ScaffoldOptions,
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
    expect(normalizeScaffold({ template: 'altro', linter: 'boh', vitest: false, husky: 'si' })).toEqual({
      ...DEFAULT_SCAFFOLD,
      vitest: false,
    })
    expect(normalizeScaffold({ template: 'next', linter: 'eslint' })).toMatchObject({
      template: 'next',
      linter: 'eslint',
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
      linter: 'none',
      pm: 'pnpm',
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

  it('Next.js: pacchetti, file e script propri', () => {
    const next = { ...DEFAULT_SCAFFOLD, template: 'next' as const }
    const pk = scaffoldPackages(next)
    expect(pk.deps).toEqual(['next', 'react', 'react-dom'])
    expect(pk.devDeps).toContain('@tailwindcss/postcss')
    expect(pk.devDeps).not.toContain('vite')
    expect(pk.devDeps).toContain('@vitejs/plugin-react')
    const p = paths(next)
    for (const f of [
      'next.config.ts',
      'postcss.config.mjs',
      'src/app/layout.tsx',
      'src/app/page.tsx',
      'src/app/page.test.tsx',
      'vitest.config.mts',
    ])
      expect(p).toContain(f)
    expect(p).not.toContain('vite.config.ts')
    expect(scaffoldScripts(next)).toMatchObject({ dev: 'next dev', build: 'next build', start: 'next start' })
    const page = scaffoldFiles('app', next).find((f) => f.path === 'src/app/page.tsx')?.content ?? ''
    expect(page.startsWith("'use client'")).toBe(true)
  })

  it('un solo linter: Biome oppure ESLint + Prettier', () => {
    const biome = paths({ ...DEFAULT_SCAFFOLD, linter: 'biome' })
    expect(biome).toContain('biome.json')
    expect(biome).not.toContain('eslint.config.mjs')
    expect(scaffoldPackages(DEFAULT_SCAFFOLD).devDeps).toContain('@biomejs/biome')
    const es = { ...DEFAULT_SCAFFOLD, linter: 'eslint' as const }
    expect(paths(es)).toEqual(expect.arrayContaining(['eslint.config.mjs', '.prettierrc.json']))
    expect(paths(es)).not.toContain('biome.json')
    const d = scaffoldPackages(es).devDeps
    expect(d).toEqual(
      expect.arrayContaining(['eslint', 'prettier', 'eslint-config-prettier', 'typescript-eslint']),
    )
    expect(d).not.toContain('@biomejs/biome')
    expect(scaffoldScripts(es)).toMatchObject({ lint: 'eslint .', format: 'prettier --write .' })
    expect(scaffoldScripts({ ...DEFAULT_SCAFFOLD, linter: 'none' }).lint).toBeUndefined()
    const nextEs =
      scaffoldFiles('a', { ...es, template: 'next' }).find((f) => f.path === 'eslint.config.mjs')?.content ??
      ''
    expect(nextEs).toContain('eslint-config-next/core-web-vitals')
    expect(scaffoldPackages({ ...es, template: 'next' }).devDeps).toContain('eslint-config-next')
  })

  it('gestore di pacchetti: comandi, hook, lockfile', () => {
    expect(normalizeScaffold({ pm: 'yarn' })?.pm).toBe('yarn')
    expect(normalizeScaffold({ pm: 'bun' })?.pm).toBe('pnpm')
    const npm = { ...DEFAULT_SCAFFOLD, pm: 'npm' as const }
    const yarn = { ...DEFAULT_SCAFFOLD, pm: 'yarn' as const }
    expect(installCommands(npm)[0]).toBe('npm install react react-dom')
    expect(installCommands(yarn)[1]).toMatch(/^yarn add -D vite/)
    expect(pmArgs.exec('pnpm', 'husky')).toEqual(['exec', 'husky'])
    expect(pmArgs.exec('npm', 'husky')).toEqual(['exec', '--no', '--', 'husky'])
    expect(pmArgs.exec('yarn', 'husky')).toEqual(['husky'])
    const hook = (o: ScaffoldOptions, f: string) => scaffoldFiles('a', o).find((x) => x.path === f)?.content
    expect(hook(DEFAULT_SCAFFOLD, '.husky/pre-commit')).toBe('pnpm exec secretlint "**/*"\n')
    expect(hook(npm, '.husky/pre-commit')).toBe('npx --no -- secretlint "**/*"\n')
    expect(hook(yarn, '.husky/commit-msg')).toBe('yarn commitlint --edit "$1"\n')
    expect(hook(npm, '.secretlintignore')).toContain('package-lock.json')
    expect(hook(yarn, '.secretlintignore')).toContain('yarn.lock')
    expect(hook(yarn, '.yarnrc.yml')).toBe('nodeLinker: node-modules\n')
    expect(hook(npm, '.yarnrc.yml')).toBeUndefined()
    expect(hook(npm, 'README.md')).toContain('`npm run dev`')
    expect(hook(yarn, 'README.md')).toContain('`yarn dev`')
  })

  it('comandi manuali', () => {
    expect(installCommands(DEFAULT_SCAFFOLD)[0]).toBe('pnpm add react react-dom')
    expect(installCommands({ ...DEFAULT_SCAFFOLD, template: 'vanilla' })).toHaveLength(1)
  })
})
