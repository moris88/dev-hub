import { promises as fs } from 'node:fs'
import path from 'node:path'
import { type AiEngine, parseAiEngine } from '@shared/ai-engine'
import { app } from 'electron'

/**
 * Motore AI unico (Impostazioni → Intelligenza artificiale): API Anthropic o Claude Code installato.
 * Vale per questo computer, quindi sta in userData e non nella cartella dati.
 */
const engineFile = () => path.join(app.getPath('userData'), 'ai-engine.json')

let current: AiEngine = 'api'

/** Legge la scelta salvata; va chiamata all'avvio, prima di qualunque funzione AI. */
export async function loadAiEngine(): Promise<void> {
  try {
    const raw = JSON.parse(await fs.readFile(engineFile(), 'utf8')) as {
      engine?: unknown
    }
    current = parseAiEngine(raw.engine)
  } catch {
    current = 'api'
  }
}

export const defaultEngine = (): AiEngine => current

/** Salva la scelta e la restituisce. Un valore non valido torna «API». */
export async function setAiEngine(value: unknown): Promise<AiEngine> {
  current = parseAiEngine(value)
  await fs.writeFile(engineFile(), JSON.stringify({ engine: current }), {
    mode: 0o600,
  })
  return current
}
