import { describe, expect, it } from 'vitest'
import { fileKind } from '../src/shared/ide-file-kind'

describe('tipo di file per l’icona', () => {
  it('distingue codice, stili, dati e immagini', () => {
    expect(fileKind('App.tsx')).toBe('code')
    expect(fileKind('index.css')).toBe('style')
    expect(fileKind('report.CSV')).toBe('data')
    expect(fileKind('logo.png')).toBe('image')
    expect(fileKind('README.md')).toBe('doc')
  })

  it('riconosce pacchetti, lock e configurazioni', () => {
    expect(fileKind('package.json')).toBe('package')
    expect(fileKind('pnpm-lock.yaml')).toBe('lock')
    expect(fileKind('yarn.lock')).toBe('lock')
    expect(fileKind('.env.local')).toBe('config')
    expect(fileKind('.gitignore')).toBe('config')
    expect(fileKind('ci.yml')).toBe('config')
  })

  it('i test hanno un’icona propria anche se sono .ts', () => {
    expect(fileKind('ide-file-kind.test.ts')).toBe('test')
    expect(fileKind('login.spec.tsx')).toBe('test')
    expect(fileKind('latest.ts')).toBe('code')
  })

  it('file senza estensione o sconosciuti restano generici', () => {
    expect(fileKind('LICENSE')).toBe('plain')
    expect(fileKind('.hidden')).toBe('plain')
    expect(fileKind('strano.xyz')).toBe('plain')
  })
})
