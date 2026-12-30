import { describe, expect, it } from 'vitest'
import {
  customModelUrl,
  findCatalogModel,
  formatModelSize,
  LLAMA_CATALOG,
  LLAMA_DEFAULT_MODEL_ID,
  safeModelFileName,
} from '../src/shared/llama-models'

describe('catalogo modelli llama-server', () => {
  it('ha un predefinito presente e per ogni voce un’impronta SHA-256 di 64 caratteri', () => {
    expect(findCatalogModel(LLAMA_DEFAULT_MODEL_ID)).not.toBeNull()
    for (const m of LLAMA_CATALOG) {
      expect(m.sha256).toMatch(/^[0-9a-f]{64}$/)
      expect(m.url.startsWith('https://huggingface.co/')).toBe(true)
      expect(m.fileName.endsWith('.gguf')).toBe(true)
      expect(m.sizeBytes).toBeGreaterThan(0)
    }
  })

  it('il predefinito sta nei limiti di 8 GB di RAM', () => {
    const def = findCatalogModel(LLAMA_DEFAULT_MODEL_ID)
    expect(def?.recommendedRamGb).toBeLessThanOrEqual(8)
  })

  it('un id sconosciuto non trova nulla', () => {
    expect(findCatalogModel('non-esiste')).toBeNull()
    expect(findCatalogModel(undefined)).toBeNull()
  })
})

describe('URL personalizzato', () => {
  it('accetta un https con file .gguf e ricava il nome', () => {
    const r = customModelUrl('https://huggingface.co/org/repo/resolve/main/modello%20v2.gguf')
    expect(r).toEqual({
      ok: true,
      url: 'https://huggingface.co/org/repo/resolve/main/modello%20v2.gguf',
      fileName: 'modello_v2.gguf',
    })
  })

  it('rifiuta http, credenziali, query e estensioni diverse', () => {
    expect(customModelUrl('http://example.com/a.gguf').ok).toBe(false)
    expect(customModelUrl('https://user:pw@example.com/a.gguf').ok).toBe(false)
    expect(customModelUrl('https://example.com/a.gguf?token=1').ok).toBe(false)
    expect(customModelUrl('https://example.com/a.bin').ok).toBe(false)
    expect(customModelUrl('non un indirizzo').ok).toBe(false)
    expect(customModelUrl('').ok).toBe(false)
    expect(customModelUrl(42).ok).toBe(false)
  })
})

describe('nomi e formato', () => {
  it('pulisce i nomi di file da caratteri pericolosi e punti iniziali', () => {
    expect(safeModelFileName('../../evil name.gguf')).toBe('evil_name.gguf')
    expect(safeModelFileName('...x.gguf')).toBe('x.gguf')
  })

  it('mostra le dimensioni in GB o MB', () => {
    expect(formatModelSize(2_104_932_800)).toBe('2.10 GB')
    expect(formatModelSize(850_000_000)).toBe('850 MB')
    expect(formatModelSize(0)).toBe('—')
  })
})
