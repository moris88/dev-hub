import { describe, expect, it } from 'vitest'
import {
  binaryFor,
  LLAMA_BINARIES,
  LLAMA_BUILD,
  LLAMA_CONTEXT_TOKENS,
  llamaServerArgs,
  normalizeLlamaContext,
  validPort,
} from '../src/shared/llama-server'

describe('binario llama-server', () => {
  it('per Windows l’impronta è quella verificata con il download reale', () => {
    const win = binaryFor('win32')
    expect(win).not.toBeNull()
    expect(win?.verified).toBe(true)
    expect(win?.sizeBytes).toBe(27_823_313)
    expect(win?.sha256).toBe('1f49881d952e0450dd2718ac75ee618b0c7a2ce2e835a5c4ed27e36d2c9df727')
    expect(win?.url).toContain(`/releases/download/${LLAMA_BUILD}/`)
  })

  it('ogni voce ha un’impronta di 64 caratteri e un nome con la build', () => {
    for (const b of LLAMA_BINARIES) {
      expect(b.sha256).toMatch(/^[0-9a-f]{64}$/)
      expect(b.fileName).toContain(LLAMA_BUILD)
      expect(b.url.startsWith('https://github.com/ggml-org/llama.cpp/')).toBe(true)
    }
  })

  it('una piattaforma non supportata non ha binario', () => {
    expect(binaryFor('darwin')).toBeNull()
  })
})

describe('argomenti di llama-server', () => {
  it('ascolta solo in loopback con porta e contesto indicati', () => {
    expect(llamaServerArgs({ modelPath: 'C:\\m\\a.gguf', port: 8123, contextTokens: 32000 })).toEqual([
      '-m',
      'C:\\m\\a.gguf',
      '--host',
      '127.0.0.1',
      '--port',
      '8123',
      '-c',
      '32000',
    ])
  })

  it('rifiuta porte non valide', () => {
    expect(validPort(80)).toBe(false)
    expect(validPort(70_000)).toBe(false)
    expect(validPort(8080.5)).toBe(false)
    expect(validPort('8080')).toBe(false)
    expect(validPort(8080)).toBe(true)
    expect(() => llamaServerArgs({ modelPath: 'a.gguf', port: 80, contextTokens: 4096 })).toThrow()
  })
})

describe('contesto del motore integrato', () => {
  it('usa il valore predefinito se manca o non è un numero', () => {
    expect(normalizeLlamaContext(undefined)).toBe(LLAMA_CONTEXT_TOKENS)
    expect(normalizeLlamaContext('nope')).toBe(LLAMA_CONTEXT_TOKENS)
  })

  it('tiene il valore dentro i limiti', () => {
    expect(normalizeLlamaContext(100)).toBe(4096)
    expect(normalizeLlamaContext(9_999_999)).toBe(131_072)
    expect(normalizeLlamaContext(8192.4)).toBe(8192)
  })
})
