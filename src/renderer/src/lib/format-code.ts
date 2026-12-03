export interface FormatResult {
  ok: boolean
  code: string
  /** Messaggio di errore (sintassi non valida) quando ok = false. */
  error?: string
}

/** Formatta JavaScript con Prettier (caricato solo alla prima richiesta: pesa qualche centinaio di KB). */
export async function formatCode(code: string): Promise<FormatResult> {
  try {
    const [prettier, babel, estree] = await Promise.all([
      import('prettier/standalone'),
      import('prettier/plugins/babel'),
      import('prettier/plugins/estree'),
    ])
    const formatted = await prettier.format(code, {
      parser: 'babel',
      plugins: [babel, estree as never],
      semi: true,
      singleQuote: true,
      printWidth: 100,
      trailingComma: 'all',
    })
    return { ok: true, code: formatted }
  } catch (e) {
    const message = e instanceof Error ? e.message.split('\n')[0] : 'Codice non valido.'
    return { ok: false, code, error: message ?? 'Codice non valido.' }
  }
}
