/** Scaffolding di un progetto Vite (TypeScript) creato insieme alla repo, installato con pnpm. */

export type ScaffoldTemplate = 'react' | 'vanilla'

export interface ScaffoldOptions {
  template: ScaffoldTemplate
  tailwind: boolean
  vitest: boolean
  commitlint: boolean
  secretlint: boolean
  /** Hook git: `commit-msg` con commitlint e `pre-commit` con secretlint (solo per gli strumenti scelti). */
  husky: boolean
}

export const DEFAULT_SCAFFOLD: ScaffoldOptions = {
  template: 'react',
  tailwind: true,
  vitest: true,
  commitlint: true,
  secretlint: true,
  husky: true,
}

export const SCAFFOLD_TEMPLATES: { id: ScaffoldTemplate; label: string }[] = [
  { id: 'react', label: 'React + TypeScript' },
  { id: 'vanilla', label: 'TypeScript senza framework' },
]

/** Ripulisce le opzioni ricevute dal renderer; null (o non un oggetto) = nessuno scaffolding. */
export function normalizeScaffold(raw: unknown): ScaffoldOptions | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const flag = (k: keyof ScaffoldOptions) =>
    typeof r[k] === 'boolean' ? (r[k] as boolean) : (DEFAULT_SCAFFOLD[k] as boolean)
  return {
    template: r.template === 'vanilla' ? 'vanilla' : 'react',
    tailwind: flag('tailwind'),
    vitest: flag('vitest'),
    commitlint: flag('commitlint'),
    secretlint: flag('secretlint'),
    husky: flag('husky'),
  }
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

/** Pacchetti da installare (sempre l'ultima versione: li risolve `pnpm add`). Solo nomi fissi, mai testo dell'utente. */
export function scaffoldPackages(o: ScaffoldOptions): ScaffoldPackages {
  const react = o.template === 'react'
  const deps = react ? ['react', 'react-dom'] : []
  const devDeps = [
    'vite',
    'typescript',
    ...(react ? ['@vitejs/plugin-react', '@types/react', '@types/react-dom'] : []),
  ]
  if (o.tailwind) devDeps.push('tailwindcss', '@tailwindcss/vite')
  if (o.vitest) devDeps.push('vitest', ...(react ? ['jsdom', '@testing-library/react'] : []))
  if (o.commitlint) devDeps.push('@commitlint/cli', '@commitlint/config-conventional')
  if (o.secretlint) devDeps.push('secretlint', '@secretlint/secretlint-rule-preset-recommend')
  if (o.husky) devDeps.push('husky')
  return { deps, devDeps }
}

export interface ScaffoldFile {
  path: string
  content: string
  /** Gli hook di husky devono essere eseguibili su macOS e Linux. */
  executable?: boolean
}

const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`

export function scaffoldScripts(o: ScaffoldOptions): Record<string, string> {
  return {
    dev: 'vite',
    build: 'tsc --noEmit && vite build',
    preview: 'vite preview',
    ...(o.vitest ? { test: 'vitest --run', 'test:watch': 'vitest' } : {}),
    ...(o.secretlint ? { secrets: 'secretlint "**/*"' } : {}),
    ...(o.husky ? { prepare: 'husky' } : {}),
  }
}

/** Tutti i file del progetto (le dipendenze si aggiungono poi con `pnpm add`). */
export function scaffoldFiles(folder: string, o: ScaffoldOptions): ScaffoldFile[] {
  const react = o.template === 'react'
  const ext = react ? 'tsx' : 'ts'
  const files: ScaffoldFile[] = []
  const add = (path: string, content: string, executable = false) => files.push({ path, content, executable })

  add(
    'package.json',
    json({
      name: packageName(folder),
      private: true,
      version: '0.0.0',
      type: 'module',
      scripts: scaffoldScripts(o),
    }),
  )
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
    `<!doctype html>\n<html lang="it">\n  <head>\n    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n    <title>${packageName(folder)}</title>\n  </head>\n  <body>\n    <div id="app"></div>\n    <script type="module" src="/src/main.${ext}"></script>\n  </body>\n</html>\n`,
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
    add(
      'src/App.tsx',
      `import { useState } from 'react'\n\nexport default function App() {\n  const [count, setCount] = useState(0)\n  return (\n    <main${o.tailwind ? ' className="mx-auto max-w-xl p-8"' : ''}>\n      <h1${o.tailwind ? ' className="font-bold text-2xl"' : ''}>${packageName(folder)}</h1>\n      <button type="button"${o.tailwind ? ' className="mt-4 rounded bg-slate-900 px-3 py-1 text-white"' : ''} onClick={() => setCount((c) => c + 1)}>\n        Contatore: {count}\n      </button>\n    </main>\n  )\n}\n`,
    )
    if (o.vitest)
      add(
        'src/App.test.tsx',
        `import { cleanup, fireEvent, render, screen } from '@testing-library/react'\nimport { afterEach, expect, it } from 'vitest'\nimport App from './App'\n\nafterEach(cleanup)\n\nit('incrementa il contatore', () => {\n  render(<App />)\n  fireEvent.click(screen.getByRole('button'))\n  expect(screen.getByRole('button').textContent).toBe('Contatore: 1')\n})\n`,
      )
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

  add('.gitignore', 'node_modules\ndist\ncoverage\n*.local\n.env\n.env.*\n!.env.example\n.DS_Store\n')
  if (o.commitlint)
    add('commitlint.config.mjs', "export default { extends: ['@commitlint/config-conventional'] }\n")
  if (o.secretlint) {
    add('.secretlintrc.json', json({ rules: [{ id: '@secretlint/secretlint-rule-preset-recommend' }] }))
    add('.secretlintignore', 'node_modules\ndist\ncoverage\npnpm-lock.yaml\n')
  }
  if (o.husky) {
    if (o.commitlint) add('.husky/commit-msg', 'pnpm exec commitlint --edit "$1"\n', true)
    if (o.secretlint) add('.husky/pre-commit', 'pnpm exec secretlint "**/*"\n', true)
  }
  const tools = [
    o.tailwind && 'Tailwind CSS',
    o.vitest && 'Vitest',
    o.commitlint && 'commitlint (Conventional Commits)',
    o.secretlint && 'secretlint',
    o.husky && 'husky',
  ].filter(Boolean)
  add(
    'README.md',
    `# ${packageName(folder)}\n\nProgetto Vite + ${react ? 'React + ' : ''}TypeScript${tools.length ? `, con ${tools.join(', ')}` : ''}.\n\n## Comandi\n\n${Object.keys(
      scaffoldScripts(o),
    )
      .filter((s) => s !== 'prepare')
      .map((s) => `- \`pnpm ${s}\``)
      .join('\n')}\n`,
  )
  return files
}

/** Comandi per rifare a mano l'installazione, se non è riuscita. */
export function installCommands(o: ScaffoldOptions): string[] {
  const { deps, devDeps } = scaffoldPackages(o)
  return [...(deps.length ? [`pnpm add ${deps.join(' ')}`] : []), `pnpm add -D ${devDeps.join(' ')}`]
}
