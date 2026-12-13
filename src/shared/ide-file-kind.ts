/** Tipo di file per scegliere l'icona nell'albero dell'IDE: logica pura, dal solo nome del file. */

export type FileKind =
  | 'code'
  | 'markup'
  | 'style'
  | 'json'
  | 'data'
  | 'doc'
  | 'image'
  | 'archive'
  | 'config'
  | 'lock'
  | 'database'
  | 'script'
  | 'test'
  | 'package'
  | 'plain'

const EXT: Record<string, FileKind> = {
  ts: 'code',
  tsx: 'code',
  js: 'code',
  jsx: 'code',
  mjs: 'code',
  cjs: 'code',
  vue: 'code',
  svelte: 'code',
  py: 'code',
  go: 'code',
  rs: 'code',
  java: 'code',
  kt: 'code',
  swift: 'code',
  c: 'code',
  h: 'code',
  cpp: 'code',
  cs: 'code',
  rb: 'code',
  php: 'code',
  html: 'markup',
  htm: 'markup',
  xml: 'markup',
  svg: 'image',
  css: 'style',
  scss: 'style',
  sass: 'style',
  less: 'style',
  json: 'json',
  jsonc: 'json',
  json5: 'json',
  csv: 'data',
  tsv: 'data',
  xlsx: 'data',
  md: 'doc',
  mdx: 'doc',
  txt: 'doc',
  rst: 'doc',
  pdf: 'doc',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  ico: 'image',
  bmp: 'image',
  zip: 'archive',
  tar: 'archive',
  gz: 'archive',
  rar: 'archive',
  '7z': 'archive',
  yml: 'config',
  yaml: 'config',
  toml: 'config',
  ini: 'config',
  sql: 'database',
  db: 'database',
  sqlite: 'database',
  sh: 'script',
  bash: 'script',
  zsh: 'script',
  ps1: 'script',
  bat: 'script',
  cmd: 'script',
}

/** File di configurazione senza estensione (o con un nome riservato). */
const CONFIG_NAMES = new Set([
  '.gitignore',
  '.gitattributes',
  '.editorconfig',
  '.npmrc',
  '.nvmrc',
  '.prettierrc',
  '.eslintrc',
  'dockerfile',
  'makefile',
])

const LOCK_NAMES = new Set(['pnpm-lock.yaml', 'package-lock.json', 'yarn.lock', 'bun.lockb'])

/** Tipo del file dal nome: test, lock e configurazioni hanno precedenza sull'estensione. */
export function fileKind(name: string): FileKind {
  const lower = name.toLowerCase()
  if (lower === 'package.json') return 'package'
  if (LOCK_NAMES.has(lower) || lower.endsWith('.lock')) return 'lock'
  if (/\.(test|spec)\.[a-z0-9]+$/.test(lower)) return 'test'
  if (CONFIG_NAMES.has(lower) || lower.startsWith('.env')) return 'config'
  const dot = lower.lastIndexOf('.')
  if (dot <= 0) return 'plain'
  return EXT[lower.slice(dot + 1)] ?? 'plain'
}
