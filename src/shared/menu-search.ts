/**
 * Ricerca nei menu (puro): filtra le voci per nome, senza distinguere maiuscole e accenti.
 * «impost» trova «Impostazioni», «cattura» trova «Cattura».
 */
export const normalizeSearch = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

/** Vero se la voce contiene la ricerca. Una ricerca vuota mostra tutto. */
export const matchesSearch = (label: string, query: string): boolean => {
  const q = normalizeSearch(query)
  return q === '' || normalizeSearch(label).includes(q)
}
