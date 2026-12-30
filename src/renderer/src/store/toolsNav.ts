import { atom } from 'jotai'
import { TOOL_CATALOG } from '../lib/tool-catalog'

/**
 * Strumento aperto in Strumenti (id senza prefisso). Condiviso con la sidebar, così la voce
 * dello strumento aperto dalla barra laterale risulta selezionata.
 */
export const activeToolAtom = atom<string>(TOOL_CATALOG[0]?.id ?? 'json')
