/** File di ambiente di una repo: nomi ammessi e lettura/modifica che conserva commenti e ordine. */

export const ENV_PRESETS = ['.env', '.env.local', '.env.deployment', '.env.production']
export const MAX_ENV_BYTES = 256 * 1024

/** Solo nella radice: `.env` oppure `.env.qualcosa` (anche più suffissi). */
export const isEnvFileName = (name: unknown): name is string =>
  typeof name === 'string' && name.length <= 80 && /^\.env(\.[A-Za-z0-9_-]+)*$/.test(name)

/** I modelli senza segreti di solito si committano. */
export const isEnvTemplate = (name: string) => /\.(example|sample|template|dist)$/.test(name)

export const isEnvKey = (key: string) => /^[\w.-]+$/.test(key)

export interface EnvFileInfo {
  name: string
  exists: boolean
  /** Una regola di .gitignore la copre. */
  ignored: boolean
  /** Il file è già nell'indice di Git. */
  tracked: boolean
}

type Quote = '' | '"' | "'" | '`'

export interface EnvVar {
  key: string
  value: string
  /** Prima riga (da 0) e numero di righe occupate. */
  line: number
  span: number
  exported: boolean
  quote: Quote
  /** Ciò che segue il valore sulla stessa riga (commento), spazi compresi. */
  tail: string
}

const ENTRY = /^\s*(export\s+)?([\w.-]+)\s*=[ \t]*(.*)$/

function closing(text: string, quote: string): number {
  for (let i = 0; i < text.length; i++) if (text[i] === quote && text[i - 1] !== '\\') return i
  return -1
}

/** Le variabili di un file .env (testo con a capo `\n`), con le regole di dotenv. */
export function parseEnv(text: string): EnvVar[] {
  const lines = text.split('\n')
  const out: EnvVar[] = []
  for (let i = 0; i < lines.length; i++) {
    const m = ENTRY.exec((lines[i] as string).replace(/^﻿/, ''))
    if (!m) continue
    const base = { key: m[2] as string, line: i, exported: !!m[1] }
    const rest = m[3] as string
    const q = rest[0]
    if (q === '"' || q === "'" || q === '`') {
      let body = rest.slice(1)
      let end = i
      let at = closing(body, q)
      while (at < 0 && end + 1 < lines.length) {
        end++
        body += `\n${lines[end]}`
        at = closing(body, q)
      }
      if (at >= 0) {
        const raw = body.slice(0, at)
        out.push({
          ...base,
          value: q === '"' ? raw.replace(/\\n/g, '\n').replace(/\\r/g, '\r') : raw,
          span: end - i + 1,
          quote: q,
          tail: body.slice(at + 1),
        })
        i = end
        continue
      }
      // virgoletta mai chiusa: vale come testo semplice, solo su questa riga
    }
    const hash = rest.indexOf('#')
    const head = hash < 0 ? rest : rest.slice(0, hash)
    const value = head.trimEnd()
    out.push({
      ...base,
      value: value.trimStart(),
      span: 1,
      quote: '',
      tail: hash < 0 ? '' : rest.slice(value.length),
    })
  }
  return out
}

function fits(value: string, quote: Quote): boolean {
  if (quote === '') return !/[\r\n#]/.test(value) && value === value.trim() && !/^["'`]/.test(value)
  if (value.includes(quote) || value.endsWith('\\')) return false
  return quote !== '"' || !/\\[nr]/.test(value)
}

/** Scrive il valore tenendo, se si può, le virgolette di prima. */
export function formatEnvValue(value: string, preferred: Quote = ''): string {
  const clean = value.replace(/\r\n/g, '\n')
  const order: Quote[] = [preferred, '', '"', "'", '`']
  const quote = order.find((q) => fits(clean, q))
  if (quote === undefined) throw new Error('Questo valore non si può scrivere in un file .env.')
  return `${quote}${clean}${quote}`
}

function replaceLines(text: string, from: number, count: number, next: string[]): string {
  const lines = text.split('\n')
  lines.splice(from, count, ...next)
  return lines.join('\n')
}

/** Cambia chiave o valore della variabile che inizia alla riga `line`. */
export function setEnvVar(text: string, line: number, key: string, value: string): string {
  const found = parseEnv(text).find((v) => v.line === line)
  if (!found) return text
  if (!isEnvKey(key)) throw new Error('Nome di variabile non valido.')
  const tail = found.tail.startsWith('#') ? ` ${found.tail}` : found.tail
  const entry = `${found.exported ? 'export ' : ''}${key}=${formatEnvValue(value, found.quote)}${tail}`
  return replaceLines(text, line, found.span, entry.split('\n'))
}

export function removeEnvVar(text: string, line: number): string {
  const found = parseEnv(text).find((v) => v.line === line)
  return found ? replaceLines(text, line, found.span, []) : text
}

export function addEnvVar(text: string, key: string, value: string): string {
  if (!isEnvKey(key)) throw new Error('Il nome può contenere solo lettere, numeri, «_», «.» e «-».')
  if (parseEnv(text).some((v) => v.key === key)) throw new Error(`«${key}» c’è già in questo file.`)
  const head = text && !text.endsWith('\n') ? `${text}\n` : text
  return `${head}${key}=${formatEnvValue(value)}\n`
}

/** Le stesse chiavi di `text`, con i valori vuoti: per un nuovo ambiente o un `.env.example`. */
export function emptyEnvCopy(text: string): string {
  const keys = [...new Set(parseEnv(text).map((v) => v.key))]
  return keys.map((k) => `${k}=\n`).join('')
}
