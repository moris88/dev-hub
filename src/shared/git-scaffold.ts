/** Scaffolding di un progetto (Vite o Next.js, TypeScript) creato insieme alla repo, installato con pnpm, npm o yarn. */

export type ScaffoldTemplate = 'react' | 'vanilla' | 'next'
/** Un solo strumento di qualità del codice: Biome oppure ESLint + Prettier. */
export type ScaffoldLinter = 'none' | 'biome' | 'eslint'

export type PackageManager = 'pnpm' | 'npm' | 'yarn'

export interface ScaffoldOptions {
  template: ScaffoldTemplate
  linter: ScaffoldLinter
  pm: PackageManager
  tailwind: boolean
  vitest: boolean
  commitlint: boolean
  secretlint: boolean
  /** Hook git: `commit-msg` con commitlint e `pre-commit` con secretlint (solo per gli strumenti scelti). */
  husky: boolean
}

export const DEFAULT_SCAFFOLD: ScaffoldOptions = {
  template: 'react',
  linter: 'biome',
  pm: 'pnpm',
  tailwind: true,
  vitest: true,
  commitlint: true,
  secretlint: true,
  husky: true,
}

export const SCAFFOLD_TEMPLATES: { id: ScaffoldTemplate; label: string }[] = [
  { id: 'react', label: 'Vite + React + TypeScript' },
  { id: 'next', label: 'Next.js (App Router) + TypeScript' },
  { id: 'vanilla', label: 'Vite + TypeScript senza framework' },
]

export const SCAFFOLD_LINTERS: { id: ScaffoldLinter; label: string }[] = [
  { id: 'biome', label: 'Biome (lint e formattazione)' },
  { id: 'eslint', label: 'ESLint + Prettier' },
  { id: 'none', label: 'Nessuno' },
]

export const PACKAGE_MANAGERS: PackageManager[] = ['pnpm', 'npm', 'yarn']

const FLAGS = ['tailwind', 'vitest', 'commitlint', 'secretlint', 'husky'] as const

/** Ripulisce le opzioni ricevute dal renderer; null (o non un oggetto) = nessuno scaffolding. */
export function normalizeScaffold(raw: unknown): ScaffoldOptions | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const out: ScaffoldOptions = {
    ...DEFAULT_SCAFFOLD,
    template: r.template === 'vanilla' || r.template === 'next' ? r.template : 'react',
    linter: r.linter === 'none' || r.linter === 'eslint' ? r.linter : 'biome',
    pm: r.pm === 'npm' || r.pm === 'yarn' ? r.pm : 'pnpm',
  }
  for (const k of FLAGS) if (typeof r[k] === 'boolean') out[k] = r[k] as boolean
  return out
}

/** Nome valido per npm ricavato dal nome della cartella. */
export function packageName(folder: string): string {
  const n = folder
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '')
  return n || 'app'
}

export interface ScaffoldPackages {
  deps: string[]
  devDeps: string[]
}

/** Pacchetti da installare (sempre l'ultima versione: li risolve il gestore scelto). Solo nomi fissi, mai testo dell'utente. */
export function scaffoldPackages(o: ScaffoldOptions): ScaffoldPackages {
  const next = o.template === 'next'
  const react = o.template !== 'vanilla'
  // typescript-eslint non supporta ancora TypeScript 7: con ESLint si resta sulla serie 6
  const ts = o.linter === 'eslint' ? 'typescript@6' : 'typescript'
  const deps = next ? ['next', 'react', 'react-dom'] : react ? ['react', 'react-dom'] : []
  const dev: string[] = next
    ? [ts, '@types/node', '@types/react', '@types/react-dom']
    : ['vite', ts, ...(react ? ['@vitejs/plugin-react', '@types/react', '@types/react-dom'] : [])]
  if (o.tailwind) dev.push('tailwindcss', next ? '@tailwindcss/postcss' : '@tailwindcss/vite')
  if (o.vitest)
    dev.push(
      'vitest',
      ...(react ? ['jsdom', '@testing-library/react', '@testing-library/dom'] : []),
      ...(next ? ['@vitejs/plugin-react'] : []),
    )
  if (o.linter === 'biome') dev.push('@biomejs/biome')
  if (o.linter === 'eslint')
    dev.push(
      'eslint',
      'eslint-config-prettier',
      'prettier',
      ...(next ? ['eslint-config-next'] : ['@eslint/js', 'typescript-eslint', 'globals']),
    )
  if (o.commitlint) dev.push('@commitlint/cli', '@commitlint/config-conventional')
  // il preset «recommend» è incluso in secretlint dalla v14: il pacchetto a parte è deprecato
  if (o.secretlint) dev.push('secretlint')
  if (o.husky) dev.push('husky')
  return { deps, devDeps: dev }
}

export interface ScaffoldFile {
  path: string
  content: string
  /** Gli hook di husky devono essere eseguibili su macOS e Linux. */
  executable?: boolean
}

const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`

export function scaffoldScripts(o: ScaffoldOptions): Record<string, string> {
  const next = o.template === 'next'
  return {
    dev: next ? 'next dev' : 'vite',
    build: next ? 'next build' : 'tsc --noEmit && vite build',
    [next ? 'start' : 'preview']: next ? 'next start' : 'vite preview',
    ...(o.linter === 'biome' ? { lint: 'biome check .', format: 'biome check --write .' } : {}),
    ...(o.linter === 'eslint' ? { lint: 'eslint .', format: 'prettier --write .' } : {}),
    ...(o.vitest ? { test: 'vitest --run', 'test:watch': 'vitest' } : {}),
    ...(o.secretlint ? { secrets: 'secretlint "**/*"' } : {}),
    ...(o.husky ? { prepare: 'husky' } : {}),
  }
}

/** Argomenti fissi dei comandi del gestore scelto (mai testo dell'utente). */
export const pmArgs = {
  add: (pm: PackageManager, pkgs: string[], dev: boolean): string[] => [
    pm === 'npm' ? 'install' : 'add',
    ...(dev ? ['-D'] : []),
    ...pkgs,
  ],
  /** Esegue un programma installato nel progetto. */
  exec: (pm: PackageManager, bin: string, args: string[] = []): string[] =>
    pm === 'pnpm'
      ? ['exec', bin, ...args]
      : pm === 'npm'
        ? ['exec', '--no', '--', bin, ...args]
        : [bin, ...args],
}

/** Comando da riga di comando (testo) per eseguire un programma del progetto, per gli hook di husky. */
const hookExec = (pm: PackageManager, bin: string, args: string): string =>
  `${pm === 'pnpm' ? 'pnpm exec' : pm === 'npm' ? 'npx --no --' : 'yarn'} ${bin} ${args}`

const lockFile = (pm: PackageManager) =>
  pm === 'pnpm' ? 'pnpm-lock.yaml' : pm === 'npm' ? 'package-lock.json' : 'yarn.lock'

/** Tutti i file del progetto (le dipendenze si aggiungono poi con il gestore scelto). */
export function scaffoldFiles(folder: string, o: ScaffoldOptions): ScaffoldFile[] {
  const next = o.template === 'next'
  const react = o.template !== 'vanilla'
  const name = packageName(folder)
  const ext = react ? 'tsx' : 'ts'
  const files: ScaffoldFile[] = []
  const add = (path: string, content: string, executable = false) => files.push({ path, content, executable })

  add(
    'package.json',
    json({
      name,
      private: true,
      version: '0.0.0',
      ...(next ? {} : { type: 'module' }),
      scripts: scaffoldScripts(o),
    }),
  )

  if (next) {
    add(
      'tsconfig.json',
      json({
        compilerOptions: {
          target: 'ES2022',
          lib: ['dom', 'dom.iterable', 'esnext'],
          allowJs: true,
          skipLibCheck: true,
          strict: true,
          noEmit: true,
          esModuleInterop: true,
          module: 'esnext',
          moduleResolution: 'bundler',
          resolveJsonModule: true,
          isolatedModules: true,
          jsx: 'react-jsx',
          incremental: true,
          plugins: [{ name: 'next' }],
        },
        include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
        exclude: ['node_modules'],
      }),
    )
    add(
      'next.config.ts',
      "import type { NextConfig } from 'next'\n\nconst nextConfig: NextConfig = {}\n\nexport default nextConfig\n",
    )
    if (o.tailwind)
      add(
        'postcss.config.mjs',
        "const config = { plugins: { '@tailwindcss/postcss': {} } }\n\nexport default config\n",
      )
    add(
      'src/app/globals.css',
      o.tailwind
        ? '@import "tailwindcss";\n'
        : 'body {\n  margin: 0;\n  font-family: system-ui, sans-serif;\n}\n',
    )
    add(
      'src/app/layout.tsx',
      `import type { Metadata } from 'next'\nimport type { ReactNode } from 'react'\nimport './globals.css'\n\nexport const metadata: Metadata = { title: '${name}' }\n\nexport default function RootLayout({ children }: { children: ReactNode }) {\n  return (\n    <html lang="it">\n      <body>{children}</body>\n    </html>\n  )\n}\n`,
    )
    add('src/app/page.tsx', counterPage(name, o.tailwind, true))
    if (o.vitest) {
      add(
        'vitest.config.mts',
        "import react from '@vitejs/plugin-react'\nimport { defineConfig } from 'vitest/config'\n\nexport default defineConfig({ plugins: [react()], test: { environment: 'jsdom' } })\n",
      )
      add('src/app/page.test.tsx', counterTest('./page'))
    }
  } else {
    add(
      'tsconfig.json',
      json({
        compilerOptions: {
          target: 'ES2022',
          lib: ['ES2022', 'DOM', 'DOM.Iterable'],
          module: 'ESNext',
          moduleResolution: 'bundler',
          ...(react ? { jsx: 'react-jsx' } : {}),
          strict: true,
          noEmit: true,
          skipLibCheck: true,
          isolatedModules: true,
          resolveJsonModule: true,
          types: ['vite/client'],
        },
        include: ['src', 'vite.config.ts'],
      }),
    )
    const imports = [
      ...(o.vitest ? ['/// <reference types="vitest/config" />'] : []),
      "import { defineConfig } from 'vite'",
      ...(react ? ["import react from '@vitejs/plugin-react'"] : []),
      ...(o.tailwind ? ["import tailwindcss from '@tailwindcss/vite'"] : []),
    ]
    const plugins = [...(react ? ['react()'] : []), ...(o.tailwind ? ['tailwindcss()'] : [])]
    add(
      'vite.config.ts',
      `${imports.join('\n')}\n\nexport default defineConfig({\n  plugins: [${plugins.join(', ')}],${
        o.vitest ? `\n  test: { environment: '${react ? 'jsdom' : 'node'}' },` : ''
      }\n})\n`,
    )
    add(
      'index.html',
      `<!doctype html>\n<html lang="it">\n  <head>\n    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n    <title>${name}</title>\n  </head>\n  <body>\n    <div id="app"></div>\n    <script type="module" src="/src/main.${ext}"></script>\n  </body>\n</html>\n`,
    )
    add('src/vite-env.d.ts', '/// <reference types="vite/client" />\n')
    add(
      'src/index.css',
      o.tailwind
        ? '@import "tailwindcss";\n'
        : 'body {\n  margin: 0;\n  font-family: system-ui, sans-serif;\n}\n',
    )
    if (react) {
      add(
        'src/main.tsx',
        `import { StrictMode } from 'react'\nimport { createRoot } from 'react-dom/client'\nimport App from './App'\nimport './index.css'\n\ncreateRoot(document.getElementById('app') as HTMLElement).render(\n  <StrictMode>\n    <App />\n  </StrictMode>,\n)\n`,
      )
      add('src/App.tsx', counterPage(name, o.tailwind, false))
      if (o.vitest) add('src/App.test.tsx', counterTest('./App'))
    } else {
      add(
        'src/main.ts',
        `import './index.css'\nimport { increment } from './counter'\n\nconst app = document.getElementById('app') as HTMLElement\nlet count = 0\nconst button = document.createElement('button')\nconst render = () => {\n  button.textContent = \`Contatore: \${count}\`\n}\nbutton.addEventListener('click', () => {\n  count = increment(count)\n  render()\n})\nrender()\napp.append(button)\n`,
      )
      add('src/counter.ts', 'export const increment = (n: number): number => n + 1\n')
      if (o.vitest)
        add(
          'src/counter.test.ts',
          "import { expect, it } from 'vitest'\nimport { increment } from './counter'\n\nit('incrementa di uno', () => {\n  expect(increment(1)).toBe(2)\n})\n",
        )
    }
  }

  if (o.pm === 'yarn') add('.yarnrc.yml', 'nodeLinker: node-modules\n')
  add(
    '.gitignore',
    `node_modules\n${o.pm === 'yarn' ? '.pnp.*\n.yarn/*\n!.yarn/releases\n' : ''}${next ? '.next\nout\nnext-env.d.ts\n' : 'dist\n'}coverage\n*.local\n.env\n.env.*\n!.env.example\n.DS_Store\n`,
  )
  if (o.linter === 'biome') {
    add(
      'biome.json',
      json({
        vcs: { enabled: true, clientKind: 'git', useIgnoreFile: true },
        files: { includes: ['**', '!package-lock.json'] },
        formatter: { indentStyle: 'space', lineWidth: 100 },
        javascript: { formatter: { quoteStyle: 'single', semicolons: 'asNeeded' } },
        linter: { enabled: true },
      }),
    )
  }
  if (o.linter === 'eslint') {
    add('eslint.config.mjs', eslintConfig(next))
    add('.prettierrc.json', json({ semi: false, singleQuote: true, printWidth: 100 }))
    add('.prettierignore', `node_modules\n${next ? '.next\n' : 'dist\n'}coverage\n${lockFile(o.pm)}\n`)
  }
  if (o.commitlint)
    add(
      'commitlint.config.mjs',
      "const config = { extends: ['@commitlint/config-conventional'] }\n\nexport default config\n",
    )
  if (o.secretlint) {
    add('.secretlintrc.json', json({ rules: [{ id: '@secretlint/secretlint-rule-preset-recommend' }] }))
    add('.secretlintignore', `node_modules\n${next ? '.next\n' : 'dist\n'}coverage\n${lockFile(o.pm)}\n`)
  }
  if (o.husky) {
    if (o.commitlint) add('.husky/commit-msg', `${hookExec(o.pm, 'commitlint', '--edit "$1"')}\n`, true)
    if (o.secretlint) add('.husky/pre-commit', `${hookExec(o.pm, 'secretlint', '"**/*"')}\n`, true)
  }
  const tools = [
    o.tailwind && 'Tailwind CSS',
    o.vitest && 'Vitest',
    o.linter === 'biome' && 'Biome',
    o.linter === 'eslint' && 'ESLint + Prettier',
    o.commitlint && 'commitlint (Conventional Commits)',
    o.secretlint && 'secretlint',
    o.husky && 'husky',
  ].filter(Boolean)
  const base = next ? 'Next.js + React' : `Vite${react ? ' + React' : ''}`
  add(
    'README.md',
    `# ${name}\n\nProgetto ${base} + TypeScript${tools.length ? `, con ${tools.join(', ')}` : ''}.\n\n## Comandi\n\n${Object.keys(
      scaffoldScripts(o),
    )
      .filter((s) => s !== 'prepare')
      .map((s) => `- \`${o.pm === 'pnpm' ? 'pnpm' : o.pm === 'npm' ? 'npm run' : 'yarn'} ${s}\``)
      .join('\n')}\n`,
  )
  return files
}

function counterPage(name: string, tailwind: boolean, client: boolean): string {
  const fn = client ? 'Page' : 'App'
  return `${client ? "'use client'\n\n" : ''}import { useState } from 'react'\n\nexport default function ${fn}() {\n  const [count, setCount] = useState(0)\n  return (\n    <main${tailwind ? ' className="mx-auto max-w-xl p-8"' : ''}>\n      <h1${tailwind ? ' className="font-bold text-2xl"' : ''}>${name}</h1>\n      <button type="button"${tailwind ? ' className="mt-4 rounded bg-slate-900 px-3 py-1 text-white"' : ''} onClick={() => setCount((c) => c + 1)}>\n        Contatore: {count}\n      </button>\n    </main>\n  )\n}\n`
}

function counterTest(from: string): string {
  return `import { cleanup, fireEvent, render, screen } from '@testing-library/react'\nimport { afterEach, expect, it } from 'vitest'\nimport Component from '${from}'\n\nafterEach(cleanup)\n\nit('incrementa il contatore', () => {\n  render(<Component />)\n  fireEvent.click(screen.getByRole('button'))\n  expect(screen.getByRole('button').textContent).toBe('Contatore: 1')\n})\n`
}

function eslintConfig(next: boolean): string {
  if (next)
    return `import nextVitals from 'eslint-config-next/core-web-vitals'\nimport nextTs from 'eslint-config-next/typescript'\nimport prettier from 'eslint-config-prettier'\nimport { defineConfig, globalIgnores } from 'eslint/config'\n\nexport default defineConfig([\n  ...nextVitals,\n  ...nextTs,\n  prettier,\n  globalIgnores(['.next/**', 'out/**', 'next-env.d.ts']),\n])\n`
  return `import js from '@eslint/js'\nimport prettier from 'eslint-config-prettier'\nimport globals from 'globals'\nimport tseslint from 'typescript-eslint'\nimport { defineConfig, globalIgnores } from 'eslint/config'\n\nexport default defineConfig([\n  globalIgnores(['dist', 'coverage']),\n  {\n    files: ['**/*.{ts,tsx}'],\n    extends: [js.configs.recommended, tseslint.configs.recommended],\n    languageOptions: { globals: globals.browser },\n  },\n  prettier,\n])\n`
}

/** Comando che riformatta i file generati, così il primo `lint` è pulito; null senza linter. */
export function formatCommand(o: ScaffoldOptions): string[] | null {
  if (o.linter === 'biome') return pmArgs.exec(o.pm, 'biome', ['check', '--write', '.'])
  if (o.linter === 'eslint') return pmArgs.exec(o.pm, 'prettier', ['--write', '.'])
  return null
}

/** Comandi per rifare a mano l'installazione, se non è riuscita. */
export function installCommands(o: ScaffoldOptions): string[] {
  const { deps, devDeps } = scaffoldPackages(o)
  const line = (pkgs: string[], dev: boolean) => `${o.pm} ${pmArgs.add(o.pm, pkgs, dev).join(' ')}`
  return [...(deps.length ? [line(deps, false)] : []), line(devDeps, true)]
}
