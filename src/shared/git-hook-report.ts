import { stripAnsi } from './ansi'
import type { HookResult } from './git'

const STATUS_TEXT: Record<HookResult['status'], string> = {
  ok: 'riuscito',
  failed: 'fallito',
  timeout: 'tempo scaduto',
  skipped: 'saltato',
}

/** Testo da copiare negli appunti: errore, problemi e log di ogni comando eseguito. Codice puro. */
export function hookErrorReport(input: {
  message: string
  problems?: string[]
  hooks: HookResult[]
}): string {
  const lines = [`Errore: ${input.message}`]
  if (input.problems?.length) lines.push('', 'Problemi:', ...input.problems.map((p) => `- ${p}`))
  for (const h of input.hooks) {
    const code = h.code === null ? '' : `, codice ${h.code}`
    lines.push(
      '',
      `--- ${h.label || h.command} (${STATUS_TEXT[h.status]}${code}, ${(h.durationMs / 1000).toFixed(1)} s)`,
      `$ ${h.command}`,
      stripAnsi(h.output).trim() || '(nessun output)',
    )
  }
  return lines.join('\n')
}
