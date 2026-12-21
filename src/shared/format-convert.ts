/**
 * Conversione tra JSON, CSV, YAML e XML (Strumenti → Conversione formati). Funzioni pure.
 * Ogni formato si legge in valori JavaScript e da lì si scrive nel formato di destinazione.
 */
import { parseAllDocuments, stringify as stringifyYaml } from 'yaml'
import type { Result } from './devtools'
import { csvToRecords, recordsToCsv } from './format-table'
import { parseXml, toXml } from './format-xml'
import { validateXml } from './validators'

export type DataFormat = 'json' | 'csv' | 'yaml' | 'xml'

export const DATA_FORMATS: { id: DataFormat; label: string }[] = [
  { id: 'json', label: 'JSON' },
  { id: 'csv', label: 'CSV' },
  { id: 'yaml', label: 'YAML' },
  { id: 'xml', label: 'XML' },
]

/** Limite del testo in ingresso (circa 5 MB): oltre, l'interfaccia si bloccherebbe. */
export const FORMAT_CONVERT_MAX_CHARS = 5_000_000

export interface ConvertOptions {
  /** CSV → altri formati: converte numeri e booleani invece di lasciarli come testo. */
  inferTypes?: boolean
  /** → XML: nome dell'elemento radice quando non si può ricavare dai dati. */
  rootName?: string
}

const DEFAULT_ROOT = 'root'

function parseJson(text: string): Result<unknown> {
  try {
    return { ok: true, value: JSON.parse(text) as unknown }
  } catch (e) {
    return { ok: false, error: `JSON non valido: ${e instanceof Error ? e.message : String(e)}` }
  }
}

function parseYamlText(text: string): Result<unknown> {
  const docs = parseAllDocuments(text)
  const firstError = docs.flatMap((d) => d.errors)[0]
  if (firstError) return { ok: false, error: `YAML non valido: ${firstError.message.split('\n')[0] ?? ''}` }
  if (docs.length > 1) return { ok: false, error: 'YAML con più documenti: convertine uno alla volta.' }
  return { ok: true, value: docs[0]?.toJS() ?? null }
}

/** Testo → valori, secondo il formato di partenza. */
export function readData(text: string, format: DataFormat, options: ConvertOptions = {}): Result<unknown> {
  switch (format) {
    case 'json':
      return parseJson(text)
    case 'yaml':
      return parseYamlText(text)
    case 'csv':
      return csvToRecords(text, options.inferTypes ?? false)
    case 'xml':
      return parseXml(text)
  }
}

/** Valori → testo nel formato di destinazione. */
export function writeData(value: unknown, format: DataFormat, options: ConvertOptions = {}): Result<string> {
  switch (format) {
    case 'json': {
      const text = JSON.stringify(value, null, 2)
      return text === undefined
        ? { ok: false, error: 'Valore non rappresentabile in JSON.' }
        : { ok: true, value: text }
    }
    case 'yaml':
      return { ok: true, value: stringifyYaml(value) }
    case 'csv':
      return recordsToCsv(value)
    case 'xml': {
      const xml = toXml(value, options.rootName?.trim() || DEFAULT_ROOT)
      if (!xml.ok) return xml
      // Il formatter del validatore XML aggiunge i rientri; l'output resta valido.
      return { ok: true, value: validateXml(xml.value).formatted ?? xml.value }
    }
  }
}

/** Converte il testo da un formato all'altro. Il risultato o un messaggio di errore in italiano. */
export function convertData(
  text: string,
  from: DataFormat,
  to: DataFormat,
  options: ConvertOptions = {},
): Result<string> {
  if (text.trim() === '') return { ok: false, error: 'Incolla o apri un testo da convertire.' }
  if (text.length > FORMAT_CONVERT_MAX_CHARS) {
    return { ok: false, error: 'Testo troppo grande: il limite è di circa 5 MB.' }
  }
  const parsed = readData(text, from, options)
  if (!parsed.ok) return parsed
  return writeData(parsed.value, to, options)
}
