import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DataStorage } from '../src/main/services/storage'
import { newApiCollection, newApiEnvironment } from '../src/shared/factories'

describe('DataStorage: collezioni ed environment API', () => {
  it('salva, rilegge ed elimina collezioni e environment', async () => {
    const storage = new DataStorage(await mkdtemp(path.join(tmpdir(), 'devhub-api-')))
    await storage.init()
    const col = await storage.saveApiCollection(
      newApiCollection({ name: 'Pagamenti', baseUrl: 'https://pay.test' }),
    )
    const env = await storage.saveApiEnvironment(
      newApiEnvironment({ name: 'dev', variables: [{ id: 'v', key: 'token', value: 'abc', enabled: true }] }),
    )
    expect((await storage.listApiCollections()).map((c) => c.name)).toEqual(['Pagamenti'])
    expect((await storage.listApiEnvironments())[0]?.variables[0]?.value).toBe('abc')
    await storage.removeApiCollection(col.id)
    await storage.removeApiEnvironment(env.id)
    expect(await storage.listApiCollections()).toEqual([])
    expect(await storage.listApiEnvironments()).toEqual([])
  })
})
