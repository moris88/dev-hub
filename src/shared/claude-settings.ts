// Modulo guidato per settings.json di Claude Code: da JSON a campi e ritorno, senza perdere le chiavi che il modulo non conosce.
import { validateSettings } from './git-claude'

export type PermissionList = 'allow' | 'ask' | 'deny'

export interface PermissionPreset {
  id: string
  list: PermissionList
  rule: string
  label: string
  help: string
}

export const PERMISSION_PRESETS: PermissionPreset[] = [
  {
    id: 'git-read',
    list: 'allow',
    rule: 'Bash(git status *)',
    label: 'Leggere lo stato di git',
    help: 'git status, senza chiedere.',
  },
  {
    id: 'git-diff',
    list: 'allow',
    rule: 'Bash(git diff *)',
    label: 'Vedere le differenze',
    help: 'git diff, senza chiedere.',
  },
  {
    id: 'git-log',
    list: 'allow',
    rule: 'Bash(git log *)',
    label: 'Leggere la cronologia',
    help: 'git log, senza chiedere.',
  },
  {
    id: 'npm-test',
    list: 'allow',
    rule: 'Bash(npm run test *)',
    label: 'Eseguire i test',
    help: 'npm run test, senza chiedere.',
  },
  {
    id: 'npm-lint',
    list: 'allow',
    rule: 'Bash(npm run lint *)',
    label: 'Eseguire il lint',
    help: 'npm run lint, senza chiedere.',
  },
  {
    id: 'npm-build',
    list: 'allow',
    rule: 'Bash(npm run build *)',
    label: 'Eseguire la build',
    help: 'npm run build, senza chiedere.',
  },
  {
    id: 'git-commit',
    list: 'ask',
    rule: 'Bash(git commit *)',
    label: 'Chiedere prima di committare',
    help: 'Conferma a ogni git commit.',
  },
  {
    id: 'git-push',
    list: 'ask',
    rule: 'Bash(git push *)',
    label: 'Chiedere prima di pubblicare',
    help: 'Conferma a ogni git push.',
  },
  {
    id: 'deny-env',
    list: 'deny',
    rule: 'Read(./.env)',
    label: 'Non leggere .env',
    help: 'Blocca la lettura di .env.',
  },
  {
    id: 'deny-env-all',
    list: 'deny',
    rule: 'Read(./.env.*)',
    label: 'Non leggere .env.*',
    help: 'Blocca .env.local, .env.production…',
  },
  {
    id: 'deny-secrets',
    list: 'deny',
    rule: 'Read(./secrets/**)',
    label: 'Non leggere ./secrets',
    help: 'Blocca la cartella secrets.',
  },
  {
    id: 'deny-rm',
    list: 'deny',
    rule: 'Bash(rm -rf *)',
    label: 'Vietare rm -rf',
    help: 'Blocca le cancellazioni ricorsive.',
  },
  {
    id: 'deny-force',
    list: 'deny',
    rule: 'Bash(git push --force *)',
    label: 'Vietare il push forzato',
    help: 'Blocca git push --force.',
  },
]

/** Solo le modalità che hanno effetto nei file di progetto (auto e bypassPermissions no). */
export const DEFAULT_MODES = [
  { value: '', label: 'Predefinita (chiede quando serve)' },
  { value: 'acceptEdits', label: 'Accetta le modifiche ai file' },
  { value: 'plan', label: 'Solo piano (non modifica nulla)' },
] as const

export interface EnvEntry {
  key: string
  value: string
}

export interface SettingsForm {
  defaultMode: string
  /** Id dei preset di `PERMISSION_PRESETS` attivi. */
  presets: string[]
  /** Regole aggiuntive, una per voce, che non corrispondono a un preset. */
  allow: string[]
  ask: string[]
  deny: string[]
  env: EnvEntry[]
  /** Comando eseguito dopo ogni modifica di file (formattatore/lint); vuoto = nessuno. */
  formatHook: string
  /** `''` = non impostato. */
  autoMemory: '' | 'on' | 'off'
}

export const EMPTY_FORM: SettingsForm = {
  defaultMode: '',
  presets: [],
  allow: [],
  ask: [],
  deny: [],
  env: [],
  formatHook: '',
  autoMemory: '',
}

const SCHEMA = 'https://json.schemastore.org/claude-code-settings.json'
const HOOK_MATCHER = 'Edit|Write'
const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []

/** Il gruppo di hook gestito dal modulo: PostToolUse con matcher `Edit|Write` e un solo hook di tipo command. */
function managedGroupIndex(groups: unknown): number {
  if (!Array.isArray(groups)) return -1
  return groups.findIndex(
    (g) =>
      isObj(g) &&
      g.matcher === HOOK_MATCHER &&
      Array.isArray(g.hooks) &&
      g.hooks.length === 1 &&
      isObj(g.hooks[0]) &&
      g.hooks[0].type === 'command' &&
      typeof g.hooks[0].command === 'string',
  )
}

/** Legge il JSON e lo porta nei campi del modulo; lancia se il JSON non è valido. */
export function settingsToForm(text: string): SettingsForm {
  const problem = validateSettings(text)
  if (problem) throw new Error(problem)
  const o = JSON.parse(text) as Obj
  const perms = isObj(o.permissions) ? o.permissions : {}
  const presets: string[] = []
  const rest: Record<PermissionList, string[]> = { allow: [], ask: [], deny: [] }
  for (const list of ['allow', 'ask', 'deny'] as const) {
    for (const rule of strings(perms[list])) {
      const preset = PERMISSION_PRESETS.find((p) => p.list === list && p.rule === rule)
      if (preset) {
        if (!presets.includes(preset.id)) presets.push(preset.id)
      } else rest[list].push(rule)
    }
  }
  const mode = typeof perms.defaultMode === 'string' ? perms.defaultMode : ''
  const hooks = isObj(o.hooks) ? o.hooks : {}
  const idx = managedGroupIndex(hooks.PostToolUse)
  const group = idx >= 0 ? (hooks.PostToolUse as Obj[])[idx] : undefined
  const hook = group && Array.isArray(group.hooks) && isObj(group.hooks[0]) ? group.hooks[0] : undefined
  return {
    defaultMode: DEFAULT_MODES.some((m) => m.value === mode) ? mode : '',
    presets,
    ...rest,
    env: isObj(o.env) ? Object.entries(o.env).map(([key, value]) => ({ key, value: String(value) })) : [],
    formatHook: typeof hook?.command === 'string' ? hook.command : '',
    autoMemory: o.autoMemoryEnabled === true ? 'on' : o.autoMemoryEnabled === false ? 'off' : '',
  }
}

const unique = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))]

/**
 * Applica i campi al JSON di partenza: cambia solo ciò che il modulo gestisce e lascia intatto il resto
 * (altre chiavi, altri hook, modalità non elencate). Con un JSON di partenza non valido riparte da zero.
 */
export function formToSettings(form: SettingsForm, baseText: string): string {
  let base: Obj = {}
  try {
    const parsed = JSON.parse(baseText) as unknown
    if (isObj(parsed)) base = parsed
  } catch {
    base = {}
  }
  const o: Obj = { ...base }
  if (typeof o.$schema !== 'string') o.$schema = SCHEMA
  const perms: Obj = isObj(o.permissions) ? { ...o.permissions } : {}
  for (const list of ['allow', 'ask', 'deny'] as const) {
    const fromPresets = PERMISSION_PRESETS.filter((p) => p.list === list && form.presets.includes(p.id)).map(
      (p) => p.rule,
    )
    const all = unique([...fromPresets, ...form[list]])
    if (all.length > 0) perms[list] = all
    else delete perms[list]
  }
  if (form.defaultMode) perms.defaultMode = form.defaultMode
  else if (typeof perms.defaultMode === 'string' && DEFAULT_MODES.some((m) => m.value === perms.defaultMode))
    delete perms.defaultMode
  if (Object.keys(perms).length > 0) o.permissions = perms
  else delete o.permissions

  const env: Obj = {}
  for (const e of form.env) if (e.key.trim()) env[e.key.trim()] = e.value
  if (Object.keys(env).length > 0) o.env = env
  else delete o.env

  const hooks: Obj = isObj(o.hooks) ? { ...o.hooks } : {}
  const groups = Array.isArray(hooks.PostToolUse) ? [...(hooks.PostToolUse as unknown[])] : []
  const idx = managedGroupIndex(groups)
  const command = form.formatHook.trim()
  if (command) {
    const group = { matcher: HOOK_MATCHER, hooks: [{ type: 'command', command }] }
    if (idx >= 0) groups[idx] = group
    else groups.push(group)
  } else if (idx >= 0) groups.splice(idx, 1)
  if (groups.length > 0) hooks.PostToolUse = groups
  else delete hooks.PostToolUse
  if (Object.keys(hooks).length > 0) o.hooks = hooks
  else delete o.hooks

  if (form.autoMemory === 'on') o.autoMemoryEnabled = true
  else if (form.autoMemory === 'off') o.autoMemoryEnabled = false
  else delete o.autoMemoryEnabled
  return `${JSON.stringify(o, null, 2)}\n`
}

/** Da righe `NOME=valore` a voci; ignora righe vuote e commenti. */
export function parseEnvLines(lines: string[]): EnvEntry[] {
  const out: EnvEntry[] = []
  for (const raw of lines) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    out.push({ key: line.slice(0, eq).trim(), value: line.slice(eq + 1).trim() })
  }
  return out
}

export const envToLines = (env: EnvEntry[]): string[] => env.map((e) => `${e.key}=${e.value}`)

/** Problemi nei campi (nomi di variabile non validi, doppioni). */
export function validateForm(form: SettingsForm): string | null {
  const seen = new Set<string>()
  for (const e of form.env) {
    if (!ENV_KEY.test(e.key)) return `Nome di variabile non valido: «${e.key}» (lettere, numeri e _).`
    if (seen.has(e.key)) return `La variabile ${e.key} compare due volte.`
    seen.add(e.key)
  }
  return null
}

/** Nomi che di solito indicano un segreto: in un file che va nel repository non vanno messi. */
export function looksSecret(entry: EnvEntry): boolean {
  return /(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL)/i.test(entry.key) && entry.value.trim() !== ''
}
