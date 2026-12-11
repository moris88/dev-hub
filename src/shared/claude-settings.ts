// Modulo guidato per settings.json di Claude Code: da JSON a campi e ritorno, senza perdere le chiavi che il modulo non conosce.

import { PERMISSION_PRESETS, type PermissionList } from './claude-presets'
import { validateSettings } from './git-claude'

export type { PermissionList } from './claude-presets'
export { PERMISSION_PRESETS } from './claude-presets'

/** Solo le modalità che hanno effetto nei file di progetto (auto e bypassPermissions no). */
export const DEFAULT_MODES = [
  { value: '', label: 'Predefinita (chiede quando serve)' },
  { value: 'acceptEdits', label: 'Accetta le modifiche ai file' },
  { value: 'plan', label: 'Solo piano (non modifica nulla)' },
] as const

/** Eventi degli hook di Claude Code; il matcher serve a quelli sugli strumenti e all'avvio. */
export const HOOK_EVENTS = [
  { id: 'PreToolUse', label: 'Prima di usare uno strumento', help: 'Può bloccare l’azione (uscita 2).' },
  {
    id: 'PostToolUse',
    label: 'Dopo aver usato uno strumento',
    help: 'Es. formattare il file appena modificato.',
  },
  { id: 'UserPromptSubmit', label: 'Quando invii un messaggio', help: 'Può aggiungere contesto o bloccare.' },
  { id: 'Stop', label: 'Quando Claude finisce di rispondere', help: 'Es. lanciare i test o una notifica.' },
  { id: 'SubagentStop', label: 'Quando un subagent finisce', help: '' },
  {
    id: 'SessionStart',
    label: 'All’avvio della sessione',
    help: 'Matcher: startup, resume, clear, compact.',
  },
  { id: 'SessionEnd', label: 'Alla fine della sessione', help: '' },
  { id: 'Notification', label: 'Quando Claude ti avvisa', help: 'Es. permesso richiesto o attesa.' },
  { id: 'PreCompact', label: 'Prima di compattare il contesto', help: 'Matcher: manual, auto.' },
] as const

export const HOOK_MATCHERS = ['Edit|Write|MultiEdit', 'Edit|Write', 'Bash', 'Read', 'mcp__.*', '*']

export interface HookEntry {
  event: string
  /** Vuoto = tutti. */
  matcher: string
  command: string
}

export interface EnvEntry {
  key: string
  value: string
}

export interface SettingsForm {
  defaultMode: string
  /** Preset di `PERMISSION_PRESETS` attivi, con la lista in cui stanno. */
  presets: Record<string, PermissionList>
  /** Regole aggiuntive, una per voce, che non corrispondono a un preset. */
  allow: string[]
  ask: string[]
  deny: string[]
  env: EnvEntry[]
  /** Hook di tipo command (solo `type` e `command`); gli altri restano nel JSON come sono. */
  hooks: HookEntry[]
  /** `''` = non impostato. */
  autoMemory: '' | 'on' | 'off'
}

export const EMPTY_FORM: SettingsForm = {
  defaultMode: '',
  presets: {},
  allow: [],
  ask: [],
  deny: [],
  env: [],
  hooks: [],
  autoMemory: '',
}

const SCHEMA = 'https://json.schemastore.org/claude-code-settings.json'
const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []

/** Un hook semplice: comando senza altre opzioni (timeout ecc.), che il modulo può gestire. */
const isSimpleHook = (h: unknown): boolean =>
  isObj(h) &&
  h.type === 'command' &&
  typeof h.command === 'string' &&
  Object.keys(h).every((k) => k === 'type' || k === 'command')

/** Tutti gli hook semplici del file, in ordine, con evento e matcher. */
function readHooks(hooks: Obj): HookEntry[] {
  const out: HookEntry[] = []
  for (const [event, groups] of Object.entries(hooks)) {
    if (!Array.isArray(groups)) continue
    for (const g of groups) {
      if (!isObj(g) || !Array.isArray(g.hooks)) continue
      const matcher = typeof g.matcher === 'string' ? g.matcher : ''
      for (const h of g.hooks)
        if (isSimpleHook(h)) out.push({ event, matcher, command: String((h as Obj).command) })
    }
  }
  return out
}

/** Riscrive gli hook: toglie quelli semplici dal file di partenza e rimette quelli del modulo. */
function writeHooks(base: Obj, entries: HookEntry[]): Obj {
  const out: Record<string, unknown[]> = {}
  const other: Obj = {}
  for (const [event, groups] of Object.entries(base)) {
    if (!Array.isArray(groups)) {
      other[event] = groups
      continue
    }
    const kept = groups
      .map((g) =>
        isObj(g) && Array.isArray(g.hooks) ? { ...g, hooks: g.hooks.filter((h) => !isSimpleHook(h)) } : g,
      )
      .filter((g) => !isObj(g) || !Array.isArray(g.hooks) || g.hooks.length > 0)
    if (kept.length > 0) out[event] = kept
  }
  for (const e of entries) {
    const event = e.event.trim()
    const command = e.command.trim()
    if (!event || !command) continue
    const groups = out[event] ?? []
    const matcher = e.matcher.trim()
    const hook = { type: 'command', command }
    const same = groups.find(
      (g) =>
        isObj(g) && Array.isArray(g.hooks) && (typeof g.matcher === 'string' ? g.matcher : '') === matcher,
    ) as Obj | undefined
    if (same) same.hooks = [...(same.hooks as unknown[]), hook]
    else groups.push(matcher ? { matcher, hooks: [hook] } : { hooks: [hook] })
    out[event] = groups
  }
  return { ...other, ...out }
}

/** Legge il JSON e lo porta nei campi del modulo; lancia se il JSON non è valido. */
export function settingsToForm(text: string): SettingsForm {
  const problem = validateSettings(text)
  if (problem) throw new Error(problem)
  const o = JSON.parse(text) as Obj
  const perms = isObj(o.permissions) ? o.permissions : {}
  const presets: Record<string, PermissionList> = {}
  const rest: Record<PermissionList, string[]> = { allow: [], ask: [], deny: [] }
  for (const list of ['allow', 'ask', 'deny'] as const) {
    for (const rule of strings(perms[list])) {
      const preset = PERMISSION_PRESETS.find((p) => p.rule === rule)
      if (preset && !presets[preset.id]) presets[preset.id] = list
      else if (!preset) rest[list].push(rule)
    }
  }
  const mode = typeof perms.defaultMode === 'string' ? perms.defaultMode : ''
  const hooks = isObj(o.hooks) ? o.hooks : {}
  return {
    defaultMode: DEFAULT_MODES.some((m) => m.value === mode) ? mode : '',
    presets,
    ...rest,
    env: isObj(o.env) ? Object.entries(o.env).map(([key, value]) => ({ key, value: String(value) })) : [],
    hooks: readHooks(hooks),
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
    const fromPresets = PERMISSION_PRESETS.filter((p) => form.presets[p.id] === list).map((p) => p.rule)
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

  const hooks = writeHooks(isObj(o.hooks) ? o.hooks : {}, form.hooks)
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
