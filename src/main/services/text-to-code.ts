import { parseAiEngine } from '@shared/ai-engine'
import {
  CODE_SYSTEM,
  CODE_TOOL,
  codePrompt,
  type GeneratedCode,
  isSqlDialect,
  parseGenerated,
  SQL_SYSTEM,
  SQL_TOOL,
  sqlPrompt,
  TEXT_PROMPT_MAX,
} from '@shared/text-to-code'
import { callToolWith } from './ai-engine-call'

const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const promptOf = (v: unknown) => {
  const p = typeof v === 'string' ? v.trim().slice(0, TEXT_PROMPT_MAX) : ''
  if (!p) throw new Error('Scrivi cosa ti serve.')
  return p
}

/** Richiesta → una query SQL. Partono solo richiesta, dialetto e nomi di tabelle e colonne (mai i dati). */
export async function sqlFromText(raw: unknown): Promise<GeneratedCode> {
  const o = obj(raw)
  const schema = (Array.isArray(o.schema) ? o.schema : []).map((t) => {
    const r = obj(t)
    return {
      name: String(r.name ?? '').slice(0, 128),
      columns: (Array.isArray(r.columns) ? r.columns : []).map((c) => ({
        name: String(obj(c).name ?? '').slice(0, 128),
        type: String(obj(c).type ?? '').slice(0, 64),
      })),
    }
  })
  const prompt = sqlPrompt({
    prompt: promptOf(o.prompt),
    dialect: isSqlDialect(o.dialect) ? o.dialect : 'sqlite',
    schema,
  })
  const { input } = await callToolWith(parseAiEngine(o.engine), SQL_SYSTEM, prompt, SQL_TOOL, 2_000, 'sql')
  return parseGenerated(input, 'sql')
}

/** Richiesta → codice JavaScript per uno snippet (con il codice attuale come punto di partenza). */
export async function codeFromText(raw: unknown): Promise<GeneratedCode> {
  const o = obj(raw)
  const prompt = codePrompt({
    prompt: promptOf(o.prompt),
    current: typeof o.current === 'string' ? o.current : '',
  })
  const { input } = await callToolWith(parseAiEngine(o.engine), CODE_SYSTEM, prompt, CODE_TOOL, 8_000, 'code')
  return parseGenerated(input, 'code')
}
