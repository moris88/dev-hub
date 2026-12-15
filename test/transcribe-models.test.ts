import { createHash } from 'node:crypto'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  downloadModel,
  downloadVerified,
  modelPathFor,
  modelReady,
} from '../src/main/services/transcribe/models'

const PAYLOAD = Buffer.from('modello di prova: contenuto fittizio per il test del checksum')
const PAYLOAD_SHA = createHash('sha256').update(PAYLOAD).digest('hex')

let server: Server
let baseUrl = ''
let dir = ''

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/ok.bin') {
      res.writeHead(200, { 'content-length': String(PAYLOAD.length) })
      res.end(PAYLOAD)
      return
    }
    res.writeHead(404)
    res.end('non trovato')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  baseUrl = `http://127.0.0.1:${port}`
  dir = await mkdtemp(join(tmpdir(), 'devhub-models-'))
})

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()))
  await rm(dir, { recursive: true, force: true })
})

describe('downloadVerified', () => {
  it('con il checksum giusto installa il file e non lascia parziali', async () => {
    const dest = join(dir, 'ok', 'model.bin')
    await downloadVerified({
      url: `${baseUrl}/ok.bin`,
      dest,
      sha256: PAYLOAD_SHA,
    })
    expect(await readdir(join(dir, 'ok'))).toEqual(['model.bin'])
  })

  it('con un checksum sbagliato non installa nulla e rimuove il parziale', async () => {
    const dest = join(dir, 'bad', 'model.bin')
    await expect(
      downloadVerified({
        url: `${baseUrl}/ok.bin`,
        dest,
        sha256: '0'.repeat(64),
      }),
    ).rejects.toThrow('checksum')
    expect(await readdir(join(dir, 'bad'))).toEqual([])
  })

  it('una risposta HTTP di errore non lascia nulla', async () => {
    const dest = join(dir, 'missing', 'model.bin')
    await expect(
      downloadVerified({
        url: `${baseUrl}/manca.bin`,
        dest,
        sha256: PAYLOAD_SHA,
      }),
    ).rejects.toThrow('HTTP 404')
    expect(await readdir(join(dir, 'missing'))).toEqual([])
  })
})

describe('downloadModel', () => {
  it('rifiuta un modello senza checksum verificato, senza scaricare', async () => {
    await expect(downloadModel(dir, 'small')).rejects.toThrow('non è ancora disponibile')
  })
})

describe('modelReady', () => {
  it('è falso se il modello manca o è vuoto', async () => {
    expect(await modelReady(dir, 'base')).toBe(false)
    expect(modelPathFor(dir, 'base')).toMatch(/ggml-base\.bin$/)
  })
})
