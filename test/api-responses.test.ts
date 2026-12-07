import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DataStorage } from '../src/main/services/storage'
import {
  type ApiResponse,
  MAX_SAVED_BODY,
  normalizeSavedResponse,
  savedResponseFrom,
} from '../src/shared/api'

const res = (over: Partial<ApiResponse> = {}): ApiResponse => ({
  status: 201,
  statusText: 'Created',
  durationMs: 10,
  sizeBytes: 12,
  headers: [['Content-Type', 'application/json; charset=utf-8']],
  body: '{"id":7}',
  isText: true,
  truncated: false,
  url: 'https://x.test/a',
  ...over,
})

describe('risposta salvata', () => {
  it('conserva stato, tipo e corpo testuale', () => {
    const saved = savedResponseFrom('r1', res())
    expect(saved).toEqual({
      id: 'r1',
      status: 201,
      statusText: 'Created',
      contentType: 'application/json; charset=utf-8',
      body: '{"id":7}',
      truncated: false,
    })
  })

  it('non salva il corpo binario, ma il tipo sì', () => {
    const saved = savedResponseFrom(
      'r1',
      res({ isText: false, body: '\u0000\u0001', headers: [['content-type', 'image/png']] }),
    )
    expect(saved.body).toBe('')
    expect(saved.contentType).toBe('image/png')
  })

  it('tronca i corpi troppo lunghi e lo segnala', () => {
    const saved = savedResponseFrom('r1', res({ body: 'a'.repeat(MAX_SAVED_BODY + 5) }))
    expect(saved.body.length).toBe(MAX_SAVED_BODY)
    expect(saved.truncated).toBe(true)
  })

  it('i file vecchi o alterati tornano a valori sicuri', () => {
    const n = normalizeSavedResponse({
      id: 'r1',
      status: 'x' as unknown as number,
      body: 5 as unknown as string,
    })
    expect(n).toMatchObject({ id: 'r1', status: 0, body: '', truncated: false })
  })

  it('si salva su disco e si rilegge, senza duplicare', async () => {
    const storage = new DataStorage(await mkdtemp(path.join(tmpdir(), 'devhub-resp-')))
    await storage.init()
    await storage.saveApiResponse(savedResponseFrom('r1', res({ status: 200 })))
    await storage.saveApiResponse(savedResponseFrom('r1', res({ status: 404 })))
    const list = await storage.listApiResponses()
    expect(list).toHaveLength(1)
    expect(list[0]?.status).toBe(404)
    await storage.removeApiResponse('r1')
    expect(await storage.listApiResponses()).toEqual([])
  })
})
