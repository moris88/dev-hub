import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ userData: '' }))

vi.mock('electron', () => ({
  app: { getPath: () => state.userData },
}))

import {
  appendRecording,
  cancelRecording,
  discardAllRecordings,
  finishRecording,
  hasActiveRecording,
  startRecording,
} from '../src/main/services/transcribe/recording'

const OWNER = 7
const OTHER = 8

beforeAll(async () => {
  state.userData = await mkdtemp(join(tmpdir(), 'devhub-rec-'))
})

afterAll(async () => {
  await discardAllRecordings()
  await rm(state.userData, { recursive: true, force: true })
})

describe.skipIf(process.platform !== 'win32')('registrazione su file (Windows)', () => {
  it('due blocchi in parallelo non si sovrappongono e l’intestazione dichiara la durata giusta', async () => {
    const id = await startRecording(OWNER)
    expect(hasActiveRecording()).toBe(true)
    const a = new Uint8Array(3200).fill(1)
    const b = new Uint8Array(1600).fill(2)
    await Promise.all([appendRecording(OWNER, id, a), appendRecording(OWNER, id, b)])

    const { path, durationMs } = await finishRecording(OWNER, id)
    expect(durationMs).toBe(4800 / 32)
    expect(hasActiveRecording()).toBe(false)

    const bytes = await readFile(path)
    expect(bytes.length).toBe(44 + 4800)
    expect(bytes.readUInt32LE(40)).toBe(4800)
    // I dati stanno dopo l'intestazione: primi 3200 byte = a, poi b.
    expect(bytes[44]).toBe(1)
    expect(bytes[44 + 3199]).toBe(1)
    expect(bytes[44 + 3200]).toBe(2)
  })

  it('un’altra finestra non può toccare la registrazione', async () => {
    const id = await startRecording(OWNER)
    await expect(appendRecording(OTHER, id, new Uint8Array(4))).rejects.toThrow('non trovata')
    await expect(finishRecording(OTHER, id)).rejects.toThrow('non trovata')
    await cancelRecording(OWNER, id)
  })

  it('annullare rimuove il file temporaneo', async () => {
    const dir = join(state.userData, 'transcribe', 'recordings')
    const count = async () => (await readdir(dir).catch(() => [])).length
    const before = await count()
    const id = await startRecording(OWNER)
    expect(await count()).toBe(before + 1)
    await cancelRecording(OWNER, id)
    expect(await count()).toBe(before)
  })

  it('un blocco vuoto o troppo grande viene rifiutato', async () => {
    const id = await startRecording(OWNER)
    await expect(appendRecording(OWNER, id, new Uint8Array(0))).rejects.toThrow('non valido')
    await expect(appendRecording(OWNER, id, new Uint8Array(65 * 1024))).rejects.toThrow('non valido')
    await cancelRecording(OWNER, id)
  })
})
