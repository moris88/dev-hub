import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

// Il server gira davvero su 127.0.0.1: l'unico finto è l'indirizzo di rete e il deposito dati.
const store = vi.hoisted(() => ({ dir: '' }))

vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:os')>()),
  networkInterfaces: () => ({
    test: [{ family: 'IPv4', address: '127.0.0.1', internal: false }],
  }),
}))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({ dir: store.dir }),
}))
vi.mock('../src/main/services/remote-api', () => ({
  handleData: async () => ({ status: 200, body: { ok: true } }),
}))

const { startRemote, stopRemote } = await import('../src/main/services/remote-server')

const PORT_OFF = 47811
const PORT_ON = 47812

afterEach(async () => {
  await stopRemote()
})

async function setup(): Promise<void> {
  store.dir = await mkdtemp(join(tmpdir(), 'devhub-remote-'))
}

describe('server remoto', () => {
  it('con la casella spenta risponde senza codice di accesso', async () => {
    await setup()
    const state = await startRemote(
      { address: '127.0.0.1', port: PORT_OFF, requireToken: false },
      () => undefined,
    )
    expect(state.requireToken).toBe(false)
    expect(state.address).toBe('127.0.0.1')
    expect(state.url).toBe(`http://127.0.0.1:${PORT_OFF}/`)

    const res = await fetch(`http://127.0.0.1:${PORT_OFF}/api/ping`)
    expect(res.status).toBe(200)
  })

  it('con la casella accesa chiede il codice e lo accetta solo se corretto', async () => {
    await setup()
    const state = await startRemote({ address: '127.0.0.1', port: PORT_ON }, () => undefined)
    expect(state.requireToken).toBe(true)
    const token = /#t=(.+)$/.exec(state.url ?? '')?.[1]
    expect(token).toBeTruthy()

    const anon = await fetch(`http://127.0.0.1:${PORT_ON}/api/ping`)
    expect(anon.status).toBe(401)

    const ok = await fetch(`http://127.0.0.1:${PORT_ON}/api/ping`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    expect(ok.status).toBe(200)
  })

  it('con la casella spenta elenca e scarica i file della cartella di scambio', async () => {
    await setup()
    const inbox = join(store.dir, 'remote-inbox')
    await mkdir(inbox, { recursive: true })
    await writeFile(join(inbox, 'prova file.txt'), 'ciao')
    await startRemote({ address: '127.0.0.1', port: PORT_OFF, requireToken: false }, () => undefined)

    const list = await fetch(`http://127.0.0.1:${PORT_OFF}/api/files`)
    expect(list.status).toBe(200)
    const files = (await list.json()) as { name: string }[]
    expect(files.map((f) => f.name)).toContain('prova file.txt')

    const dl = await fetch(`http://127.0.0.1:${PORT_OFF}/api/files/${encodeURIComponent('prova file.txt')}`)
    expect(dl.status).toBe(200)
    expect(await dl.text()).toBe('ciao')
  })
})
