// Logica pura per la scheda «Claude» (file in .claude/ e CLAUDE.md) e per i file di pianificazione.
import { validateMcp } from './claude-mcp'

export type ClaudeKind =
  | 'claude-md'
  | 'settings'
  | 'settings-local'
  | 'mcp'
  | 'skill'
  | 'rule'
  | 'agent'
  | 'command'
  | 'plan'
  | 'todo'
  | 'bugs'
  | 'review'
  | 'testing'

export interface ClaudeKindInfo {
  label: string
  /** Se il tipo ha più file (con un nome) o uno solo. */
  named: boolean
  help: string
  group: 'claude' | 'planning'
}

export const CLAUDE_KINDS: Record<ClaudeKind, ClaudeKindInfo> = {
  'claude-md': {
    label: 'CLAUDE.md',
    named: false,
    group: 'claude',
    help: 'Istruzioni sempre presenti: comandi, convenzioni, struttura del progetto.',
  },
  settings: {
    label: 'settings.json',
    named: false,
    group: 'claude',
    help: 'Impostazioni condivise: permessi, hook, variabili d’ambiente (va nel repository).',
  },
  'settings-local': {
    label: 'settings.local.json',
    named: false,
    group: 'claude',
    help: 'Impostazioni personali per questa repo (non va committato).',
  },
  mcp: {
    label: '.mcp.json',
    named: false,
    group: 'claude',
    help: 'Server MCP del progetto: strumenti esterni che Claude può usare (va nel repository).',
  },
  skill: {
    label: 'Skill',
    named: true,
    group: 'claude',
    help: 'Procedura che Claude carica solo quando serve (.claude/skills/<nome>/SKILL.md).',
  },
  rule: {
    label: 'Regola',
    named: true,
    group: 'claude',
    help: 'Istruzioni per tema, anche limitate a certi file (.claude/rules/<nome>.md).',
  },
  agent: {
    label: 'Subagent',
    named: true,
    group: 'claude',
    help: 'Assistente specializzato (.claude/agents/<nome>.md).',
  },
  command: {
    label: 'Comando',
    named: true,
    group: 'claude',
    help: 'Comando con la barra, /nome (.claude/commands/<nome>.md).',
  },
  plan: { label: 'PLAN.md', named: false, group: 'planning', help: 'Piano del progetto.' },
  todo: { label: 'TODO.md', named: false, group: 'planning', help: 'Cose da fare, in ordine.' },
  bugs: { label: 'BUGS.md', named: false, group: 'planning', help: 'Bug noti e come riprodurli.' },
  review: { label: 'REVIEW.md', named: false, group: 'planning', help: 'Note di revisione del codice.' },
  testing: { label: 'TESTING.md', named: false, group: 'planning', help: 'Strategia di test e copertura.' },
}

export const CLAUDE_KIND_LIST = Object.keys(CLAUDE_KINDS) as ClaudeKind[]
export const PLANNING_KINDS: ClaudeKind[] = ['plan', 'todo', 'bugs', 'review', 'testing']

/** Ambito della configurazione generale di Claude: `~/.claude` (la radice è la cartella home). */
export const USER_SCOPE = 'user'
export type ClaudeLayout = 'repo' | 'user'

/** Tipi disponibili: nella repo tutti; nella configurazione generale solo quelli di Claude Code (niente locale). */
export function kindsFor(layout: ClaudeLayout): ClaudeKind[] {
  return CLAUDE_KIND_LIST.filter(
    (k) => layout === 'repo' || (CLAUDE_KINDS[k].group === 'claude' && k !== 'settings-local' && k !== 'mcp'),
  )
}

/** Percorso fisso del tipo nell'ambito (CLAUDE.md sta in `.claude/` nella configurazione generale). */
function fixedPath(kind: ClaudeKind, layout: ClaudeLayout): string | undefined {
  return layout === 'user' && kind === 'claude-md' ? '.claude/CLAUDE.md' : FIXED_PATH[kind]
}

export const MAX_CLAUDE_FILE_BYTES = 200 * 1024

const FIXED_PATH: Partial<Record<ClaudeKind, string>> = {
  'claude-md': 'CLAUDE.md',
  settings: '.claude/settings.json',
  'settings-local': '.claude/settings.local.json',
  mcp: '.mcp.json',
  plan: 'PLAN.md',
  todo: 'TODO.md',
  bugs: 'BUGS.md',
  review: 'REVIEW.md',
  testing: 'TESTING.md',
}

const NAME = /^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$/

export function validateClaudeName(name: string): string | null {
  const n = name.trim()
  if (!n) return 'Scrivi un nome.'
  if (!NAME.test(n)) return 'Usa solo minuscole, numeri e trattini (es. revisione-api).'
  return null
}

/** Percorso relativo del file (con `/`); il nome serve per i tipi che ne hanno uno. */
export function claudePath(kind: ClaudeKind, name = '', layout: ClaudeLayout = 'repo'): string {
  if (!kindsFor(layout).includes(kind))
    throw new Error('Questo file non esiste nella configurazione generale.')
  const fixed = fixedPath(kind, layout)
  if (fixed) return fixed
  const problem = validateClaudeName(name)
  if (problem) throw new Error(problem)
  const n = name.trim()
  if (kind === 'skill') return `.claude/skills/${n}/SKILL.md`
  if (kind === 'rule') return `.claude/rules/${n}.md`
  if (kind === 'agent') return `.claude/agents/${n}.md`
  return `.claude/commands/${n}.md`
}

/** Dal percorso relativo risale a tipo e nome; null se non è un file che gestiamo. */
export function classifyPath(
  rel: string,
  layout: ClaudeLayout = 'repo',
): { kind: ClaudeKind; name: string } | null {
  const p = rel.replace(/\\/g, '/')
  for (const kind of kindsFor(layout)) if (fixedPath(kind, layout) === p) return { kind, name: '' }
  let m = /^\.claude\/skills\/([a-z0-9-]+)\/SKILL\.md$/.exec(p)
  if (m?.[1]) return { kind: 'skill', name: m[1] }
  m = /^\.claude\/rules\/([a-z0-9-]+)\.md$/.exec(p)
  if (m?.[1]) return { kind: 'rule', name: m[1] }
  m = /^\.claude\/agents\/([a-z0-9-]+)\.md$/.exec(p)
  if (m?.[1]) return { kind: 'agent', name: m[1] }
  m = /^\.claude\/commands\/([a-z0-9-]+)\.md$/.exec(p)
  if (m?.[1]) return { kind: 'command', name: m[1] }
  return null
}

// ───────── Tipi scambiati con il main ─────────

export interface ClaudeFileInfo {
  kind: ClaudeKind
  name: string
  path: string
  exists: boolean
  size: number
}

export interface ClaudeFileData {
  kind: ClaudeKind
  name: string
  path: string
  exists: boolean
  /** Contenuto attuale, o il modello di partenza se il file non esiste. */
  content: string
  template: boolean
}

export interface ClaudeContextPreview {
  /** File di cui si manda il contenuto. */
  files: { path: string; chars: number }[]
  excluded: { path: string; reason: string }[]
  /** Quanti percorsi dell'elenco della repo vengono inviati (senza contenuto). */
  tree: number
  tokens: number
}

export interface ClaudeSaveResult {
  path: string
  warning: string
}

/** Script trovato in una cartella hooks, con il comando da usare nell'hook. */
export interface HookScript {
  name: string
  place: 'user' | 'repo'
  command: string
}

export interface ClaudeGenerated {
  content: string
  notes: string
  /** Problema di forma del file prodotto, se c'è: va mostrato prima di salvare. */
  problem: string | null
}

// ───────── Frontmatter e validazione ─────────

/** Frontmatter YAML elementare (chiave: valore, elenchi con «- »): basta per i controlli, non è un parser completo. */
export function splitFrontmatter(
  text: string,
): { meta: Record<string, string | string[]>; body: string } | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text.replace(/^﻿/, ''))
  if (!m) return null
  const meta: Record<string, string | string[]> = {}
  let listKey = ''
  for (const line of (m[1] ?? '').split(/\r?\n/)) {
    const item = /^\s+-\s+(.*)$/.exec(line)
    if (item && listKey) {
      const cur = meta[listKey]
      meta[listKey] = [...(Array.isArray(cur) ? cur : []), (item[1] ?? '').replace(/^["']|["']$/g, '')]
      continue
    }
    const kv = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line)
    if (!kv) continue
    listKey = kv[2] === '' ? (kv[1] ?? '') : ''
    meta[kv[1] ?? ''] = kv[2] === '' ? [] : (kv[2] ?? '').replace(/^["']|["']$/g, '')
  }
  return { meta, body: m[2] ?? '' }
}

const HOOK_EVENT = /^[A-Z][A-Za-z]+$/
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Controlla le impostazioni: JSON rigoroso (niente commenti né virgole finali) e la forma delle chiavi più usate. */
export function validateSettings(text: string): string | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (e) {
    return `JSON non valido: ${e instanceof Error ? e.message : String(e)}`
  }
  if (!isObj(data)) return 'Il file deve contenere un oggetto JSON.'
  if (data.permissions !== undefined) {
    if (!isObj(data.permissions)) return '«permissions» deve essere un oggetto.'
    for (const k of ['allow', 'deny', 'ask']) {
      const v = data.permissions[k]
      if (v !== undefined && (!Array.isArray(v) || v.some((x) => typeof x !== 'string')))
        return `«permissions.${k}» deve essere un elenco di stringhe.`
    }
  }
  if (data.env !== undefined) {
    if (!isObj(data.env)) return '«env» deve essere un oggetto.'
    if (Object.values(data.env).some((v) => typeof v !== 'string'))
      return 'I valori di «env» devono essere stringhe.'
  }
  if (data.hooks !== undefined) {
    if (!isObj(data.hooks)) return '«hooks» deve essere un oggetto.'
    for (const [event, groups] of Object.entries(data.hooks)) {
      if (!HOOK_EVENT.test(event)) return `Evento hook non valido: ${event}.`
      if (!Array.isArray(groups)) return `«hooks.${event}» deve essere un elenco.`
      for (const g of groups) {
        const list = isObj(g) ? g.hooks : undefined
        if (!Array.isArray(list) || list.length === 0)
          return `Ogni voce di «hooks.${event}» ha bisogno di un elenco «hooks».`
        for (const h of list)
          if (isObj(h) && h.type === 'command' && typeof h.command !== 'string')
            return `Un hook di tipo «command» in «${event}» non ha il comando.`
      }
    }
  }
  return null
}

/** Controlli di forma per ogni tipo; null se va bene. */
export function validateClaudeContent(kind: ClaudeKind, name: string, content: string): string | null {
  if (!content.trim()) return 'Il file è vuoto.'
  if (new TextEncoder().encode(content).length > MAX_CLAUDE_FILE_BYTES)
    return 'Il file è troppo grande (massimo 200 KB).'
  if (kind === 'settings' || kind === 'settings-local') return validateSettings(content)
  if (kind === 'mcp') return validateMcp(content)
  if (kind === 'rule' || kind === 'command') {
    const text = content.replace(/^﻿/, '')
    return text.startsWith('---') && !splitFrontmatter(text)
      ? 'Frontmatter non chiuso: manca il «---» finale.'
      : null
  }
  if (kind === 'skill' || kind === 'agent') {
    const fm = splitFrontmatter(content)
    if (!fm) return 'Serve il frontmatter YAML all’inizio del file, tra due righe «---».'
    const desc = fm.meta.description
    if (typeof desc !== 'string' || !desc.trim())
      return 'Nel frontmatter manca «description»: Claude la usa per decidere quando caricarlo.'
    if (kind === 'agent' && typeof fm.meta.name !== 'string')
      return 'Nel frontmatter di un subagent serve «name».'
    if (kind === 'skill' && typeof fm.meta.name === 'string' && fm.meta.name !== name)
      return `«name» (${fm.meta.name}) deve coincidere con la cartella (${name}).`
    if (kind === 'skill' && desc.length > 1500)
      return '«description» è troppo lunga: oltre 1.536 caratteri viene tagliata.'
  }
  return null
}

/** Punto di partenza quando non c'è ancora nulla. */
export function claudeTemplate(kind: ClaudeKind, name = ''): string {
  switch (kind) {
    case 'claude-md':
      return '# Nome del progetto\n\n## Comandi\n- Installazione: `npm install`\n- Test: `npm test`\n\n## Convenzioni\n- \n\n## Struttura\n- \n'
    case 'settings':
    case 'settings-local':
      return `${JSON.stringify(
        {
          $schema: 'https://json.schemastore.org/claude-code-settings.json',
          permissions: { allow: [], deny: ['Read(./.env)', 'Read(./.env.*)'] },
        },
        null,
        2,
      )}\n`
    case 'mcp':
      return `${JSON.stringify({ mcpServers: {} }, null, 2)}\n`
    case 'skill':
      return `---\nname: ${name}\ndescription: Cosa fa e quando usarla.\n---\n\nIstruzioni per Claude.\n`
    case 'rule':
      return '---\npaths:\n  - "src/**/*.ts"\n---\n\n# Titolo\n\n- Regola concreta e verificabile\n'
    case 'agent':
      return `---\nname: ${name}\ndescription: Quando delegare a questo subagent.\n---\n\nSei un assistente specializzato in…\n`
    case 'command':
      return '---\ndescription: Cosa fa il comando\n---\n\nIstruzioni eseguite quando scrivi il comando.\n'
    case 'plan':
      return '# Piano\n\n## Obiettivo\n\n## Fasi\n1. \n\n## Rischi e decisioni aperte\n'
    case 'todo':
      return '# TODO\n\n- [ ] \n'
    case 'bugs':
      return '# Bug noti\n\n## Aperti\n\n## Risolti\n'
    case 'review':
      return '# Revisione del codice\n\n## Da sistemare\n\n## Fatto\n'
    default:
      return '# Test\n\n## Strategia\n\n## Copertura\n\n## Da aggiungere\n'
  }
}

// ───────── Contesto inviato all'AI ─────────

export interface ClaudeContextFile {
  path: string
  content: string
}

export const CONTEXT_FILE_CHARS = 6_000
export const CONTEXT_TOTAL_CHARS = 40_000
export const CONTEXT_TREE_MAX = 300

/** File letti per dare contesto all'AI, in ordine di importanza. */
export const CONTEXT_CANDIDATES = [
  'CLAUDE.md',
  'AGENTS.md',
  'README.md',
  'package.json',
  'PLAN.md',
  'TODO.md',
  'BUGS.md',
  'REVIEW.md',
  'TESTING.md',
  '.claude/settings.json',
  'tsconfig.json',
  'biome.json',
  'pyproject.toml',
  'Cargo.toml',
  'go.mod',
]

/** Riduce un `package.json` ai campi utili (script e nomi dei pacchetti, non le versioni). */
export function summarizePackageJson(text: string): string {
  try {
    const p = JSON.parse(text) as Record<string, unknown>
    const names = (v: unknown) => (isObj(v) ? Object.keys(v).sort() : [])
    return JSON.stringify(
      {
        name: p.name,
        type: p.type,
        scripts: p.scripts,
        dependencies: names(p.dependencies),
        devDependencies: names(p.devDependencies),
        packageManager: p.packageManager,
      },
      null,
      2,
    )
  } catch {
    return text.slice(0, CONTEXT_FILE_CHARS)
  }
}

export function renderContext(tree: string[], files: ClaudeContextFile[], truncatedTree: boolean): string {
  const out = ['Elenco dei file della repo (solo percorsi):', tree.join('\n')]
  if (truncatedTree) out.push('[… elenco troncato]')
  for (const f of files) out.push('', `=== ${f.path} ===`, f.content)
  return out.join('\n')
}

// ───────── Prompt: generazione di un file ─────────

export const CLAUDE_FILE_SYSTEM =
  'Sei un esperto di Claude Code. Scrivi file di configurazione e istruzioni per un progetto software, ' +
  'concreti, brevi e verificabili, basati solo sul contesto fornito: non inventare comandi, percorsi o strumenti che non compaiono. ' +
  'Se un’informazione manca, lascia un segnaposto chiaro invece di indovinare. Usa lo strumento fornito e restituisci il file intero.'

const KIND_RULES: Record<ClaudeKind, string> = {
  'claude-md':
    'CLAUDE.md: massimo circa 200 righe, sezioni con titoli, comandi di build/test/lint reali, convenzioni e struttura. Niente ovvietà che si ricavano dal codice.',
  settings:
    'settings.json: JSON rigoroso (niente commenti né virgole finali), con «$schema». Regole in `permissions.allow/ask/deny` nel formato Tool(argomento), per esempio `Bash(npm run test *)` e `Read(./.env)`. Hook: `{"hooks":{"PostToolUse":[{"matcher":"Edit|Write","hooks":[{"type":"command","command":"..."}]}]}}`. Non mettere segreti.',
  'settings-local':
    'settings.local.json: come settings.json ma solo per preferenze personali di questa repo; JSON rigoroso, niente segreti.',
  // biome-ignore lint/suspicious/noTemplateCurlyInString: ${VARIABILE} è la sintassi letterale di Claude Code
  mcp: '.mcp.json: JSON rigoroso con «mcpServers»; ogni server `{"type":"stdio","command":"npx","args":[...]}` oppure `{"type":"http","url":"https://..."}`. Solo server reali e noti; segreti sempre come ${VARIABILE}, mai in chiaro.',
  skill:
    'SKILL.md: frontmatter YAML con `name` (uguale alla cartella) e `description` (cosa fa e quando usarla, prima il caso d’uso principale, sotto 1.500 caratteri), poi le istruzioni in passi. Campi opzionali solo se servono: `allowed-tools`, `disable-model-invocation`.',
  rule: 'Regola in .claude/rules: un solo tema, punti concreti; se vale solo per certi file, frontmatter con `paths:` (elenco di glob).',
  agent:
    'Subagent: frontmatter con `name`, `description` (quando delegare) e, se serve, `tools`; poi il prompt di sistema.',
  command:
    'Comando con la barra: frontmatter con `description` (e `argument-hint` se prende argomenti), poi le istruzioni; `$ARGUMENTS` per gli argomenti.',
  plan: 'PLAN.md: obiettivo, fasi ordinate con criteri di fine, decisioni prese, domande aperte.',
  todo: 'TODO.md: elenco a caselle `- [ ]` ordinato per priorità, ogni voce concreta e piccola.',
  bugs: 'BUGS.md: per ogni bug titolo, come riprodurlo, atteso/ottenuto, gravità, stato.',
  review: 'REVIEW.md: punti di revisione con file, motivo e proposta; separa aperti e chiusi.',
  testing:
    'TESTING.md: strategia, cosa è coperto e cosa no, comandi per i test e la copertura, test da aggiungere in ordine di valore.',
}

export function buildClaudeFilePrompt(i: {
  kind: ClaudeKind
  name: string
  request: string
  existing: string
  context: string
  language: 'it' | 'en'
}): string {
  const lang = i.language === 'it' ? 'italiano' : 'inglese'
  return [
    `Scrivi ${CLAUDE_KINDS[i.kind].label}${i.name ? ` «${i.name}»` : ''} in ${lang} (comandi e nomi tecnici restano com'è).`,
    KIND_RULES[i.kind],
    i.request.trim() ? `\nRichiesta dell'utente:\n"""\n${i.request.trim()}\n"""` : '',
    i.existing.trim()
      ? `\nIl file esiste già: miglioralo mantenendo ciò che è corretto e aggiornando solo ciò che serve.\n=== file attuale ===\n${i.existing}`
      : '',
    '\nContesto della repo:',
    i.context,
  ]
    .filter(Boolean)
    .join('\n')
}

export function parseClaudeFile(raw: unknown): { content: string; notes: string } {
  const o = isObj(raw) ? raw : {}
  const s = (v: unknown) => (typeof v === 'string' ? v : '')
  let content = s(o.content)
    .replace(/^```[a-z]*\r?\n/i, '')
    .replace(/\r?\n```\s*$/, '')
  if (content.trim() === '') content = ''
  else if (!content.endsWith('\n')) content += '\n'
  return { content, notes: s(o.notes).trim().slice(0, 1000) }
}

// ───────── Prompt: pianificazione a domande ─────────

export interface PlanQA {
  question: string
  answer: string
}

export const MAX_PLAN_ROUNDS = 6
export const MAX_QUESTIONS = 5

export const PLAN_SYSTEM =
  'Sei un senior engineer che aiuta a pianificare lavoro su un progetto software. Hai il contesto della repo e i requisiti dell’utente. ' +
  'Finché c’è un dubbio che cambierebbe il piano (scelte tecniche, priorità, vincoli, cosa è fuori scopo) fai domande: da 1 a 5 per volta, ' +
  'specifiche e a risposta breve, senza ripetere ciò che sai già dal contesto o dalle risposte. ' +
  'Quando non restano dubbi importanti consegna il documento completo. Non inventare requisiti. Usa lo strumento fornito.'

export function buildPlanPrompt(i: {
  kind: ClaudeKind
  requirements: string
  qa: PlanQA[]
  round: number
  existing: string
  context: string
  language: 'it' | 'en'
}): string {
  const lang = i.language === 'it' ? 'italiano' : 'inglese'
  const answered = i.qa
    .map(
      (x, n) =>
        `${n + 1}. ${x.question}\n   → ${x.answer.trim() || '(nessuna risposta: decidi tu con un’ipotesi dichiarata)'}`,
    )
    .join('\n')
  return [
    `Documento da produrre: ${CLAUDE_KINDS[i.kind].label} (in ${lang}). ${KIND_RULES[i.kind]}`,
    `\nRequisiti dell'utente:\n"""\n${i.requirements.trim()}\n"""`,
    i.qa.length ? `\nDomande già fatte e risposte:\n${answered}` : '',
    i.existing.trim()
      ? `\n=== ${CLAUDE_KINDS[i.kind].label} attuale (da aggiornare, non ricominciare) ===\n${i.existing}`
      : '',
    i.round >= MAX_PLAN_ROUNDS
      ? '\nQuesto è l’ultimo giro: consegna il documento ora; ciò che resta incerto va in «Decisioni aperte».'
      : `\nSe ti servono ancora chiarimenti fai domande (massimo ${MAX_QUESTIONS}); altrimenti consegna il documento.`,
    '\nContesto della repo:',
    i.context,
  ]
    .filter(Boolean)
    .join('\n')
}

export type PlanStep =
  | { kind: 'questions'; questions: string[] }
  | { kind: 'document'; content: string; notes: string }

export function parsePlanStep(raw: unknown, forceDocument: boolean): PlanStep {
  const o = isObj(raw) ? raw : {}
  const questions = Array.isArray(o.questions)
    ? o.questions
        .filter((q): q is string => typeof q === 'string' && q.trim() !== '')
        .map((q) => q.trim().slice(0, 400))
        .slice(0, MAX_QUESTIONS)
    : []
  const doc = parseClaudeFile({ content: o.document, notes: o.notes })
  if (doc.content) return { kind: 'document', ...doc }
  if (!forceDocument && questions.length > 0) return { kind: 'questions', questions }
  throw new Error('L’AI non ha restituito il documento: riprova.')
}

export function parsePlanQA(raw: unknown): PlanQA[] {
  if (!Array.isArray(raw)) return []
  return raw
    .slice(0, MAX_PLAN_ROUNDS * MAX_QUESTIONS)
    .map((x) => {
      const o = isObj(x) ? x : {}
      return {
        question: typeof o.question === 'string' ? o.question.slice(0, 400) : '',
        answer: typeof o.answer === 'string' ? o.answer.slice(0, 2000) : '',
      }
    })
    .filter((x) => x.question)
}
