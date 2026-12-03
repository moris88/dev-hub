import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { newProject, newTask } from '../src/shared/factories'

const mocks = vi.hoisted(() => ({
  calls: [] as { system: unknown; messages: unknown; max_tokens: number }[],
  reply: 'Risposta di prova',
  stopReason: 'end_turn',
  fail: false,
  storage: undefined as unknown,
}))

vi.mock('../src/main/services/app-config', () => ({ getStorage: () => mocks.storage }))
vi.mock('../src/main/services/ai', () => ({
  explain: (e: unknown) => (e instanceof Error ? e : new Error('errore')),
  client: async () => ({
    model: 'claude-test',
    anthropic: {
      messages: {
        stream: (params: { system: unknown; messages: unknown; max_tokens: number }) => ({
          finalMessage: async () => {
            mocks.calls.push(params)
            if (mocks.fail) throw new Error('Chiave API non valida o revocata.')
            return { content: [{ type: 'text', text: mocks.reply }], stop_reason: mocks.stopReason }
          },
        }),
      },
    },
  }),
}))

import {
  createChat,
  listChats,
  loadChatState,
  removeChat,
  sendChat as send,
  setChatSources,
} from '../src/main/services/chat'
import { DataStorage } from '../src/main/services/storage'

beforeEach(async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'devhub-chat-'))
  const storage = new DataStorage(dir)
  await storage.init()
  await storage.writeCollection('projects', [newProject({ name: 'Alfa' })])
  await storage.writeCollection('tasks', [{ ...newTask(), title: 'Scrivere API' }])
  mocks.storage = storage
  mocks.calls.length = 0
  mocks.reply = 'Risposta di prova'
  mocks.stopReason = 'end_turn'
  mocks.fail = false
  id = (await createChat()).id
})

const storage = () => mocks.storage as DataStorage
let id = ''
const sendChat = (text: string) => send(id, text)

describe("chat con l'AI", () => {
  it("manda all'AI solo i dati scelti e li ricorda per la conversazione", async () => {
    const state = await setChatSources(id, { tasks: false, projects: true })
    expect(state.sources?.tasks).toBe(false)
    expect(state.sources?.notes).toBe(true)
    await sendChat('Ciao')
    const system = JSON.stringify(mocks.calls[0]?.system)
    expect(system).not.toContain('Scrivere API')
    expect(system).toContain('Alfa')
    expect(system).toContain('NON inclusi')
    expect((await loadChatState(id)).sources?.tasks).toBe(false)
    // /clear tiene la scelta; una nuova conversazione parte con le stesse fonti.
    await sendChat('/clear')
    expect((await loadChatState(id)).sources?.tasks).toBe(false)
    await sendChat('Domanda')
    expect((await createChat()).sources?.tasks).toBe(false)
  })

  it("manda all'AI solo i singoli task scelti e ricorda la selezione", async () => {
    await storage().writeCollection('tasks', [
      { ...newTask(), id: 'tk1', title: 'Scrivere API' },
      { ...newTask(), id: 'tk2', title: 'Task riservato' },
    ])
    const state = await setChatSources(id, {}, { tasks: ['tk2', 'tk2', 7] })
    expect(state.picks).toEqual({ tasks: ['tk2'] })
    await sendChat('Ciao')
    const system = JSON.stringify(mocks.calls[0]?.system)
    expect(system).toContain('Task riservato')
    expect(system).not.toContain('Scrivere API')
    expect(system).toContain('task (1 su 2)')
    expect((await loadChatState(id)).picks).toEqual({ tasks: ['tk2'] })
    // /usage mostra il conteggio, /fork e le nuove conversazioni ereditano la selezione.
    expect((await sendChat('/usage')).messages.at(-1)?.content).toMatch(/Task: ~\S+ \(1 su 2 elementi\)/)
    expect((await sendChat('/fork')).picks).toEqual({ tasks: ['tk2'] })
    expect((await createChat()).picks).toEqual({ tasks: ['tk2'] })
    // Senza selezione si torna a «tutti».
    expect((await setChatSources(id, {}, {})).picks).toBeUndefined()
  })

  it('parte vuota', async () => {
    const state = await loadChatState(id)
    expect(state.messages).toEqual([])
    expect(state.usage.level).toBe('ok')
  })

  it('invia i dati attuali come contesto e salva la cronologia in chats/<id>.json', async () => {
    const state = await sendChat('Cosa devo fare?')
    expect(state.messages.map((m) => [m.role, m.content])).toEqual([
      ['user', 'Cosa devo fare?'],
      ['assistant', 'Risposta di prova'],
    ])
    const system = JSON.stringify(mocks.calls[0]?.system)
    expect(system).toContain('Scrivere API')
    expect(system).toContain('Alfa')
    expect(system).toContain('cache_control')
    const saved = JSON.parse(await readFile(path.join(storage().dir, 'chats', `${id}.json`), 'utf8'))
    expect(saved.messages).toHaveLength(2)
    // La domanda successiva riceve tutta la conversazione.
    await sendChat('E poi?')
    expect(mocks.calls[1]?.messages).toHaveLength(3)
    expect((await loadChatState(id)).messages).toHaveLength(4)
  })

  it("se l'AI fallisce non salva la domanda", async () => {
    mocks.fail = true
    await expect(sendChat('Ciao')).rejects.toThrow(/Chiave API/)
    expect((await loadChatState(id)).messages).toEqual([])
  })

  it('/clear cancella conversazione e riassunto', async () => {
    await sendChat('Ciao')
    const state = await sendChat('/clear')
    expect(state.messages).toEqual([])
    expect(state.summary).toBe('')
    expect((await storage().readChat(id))?.messages).toEqual([])
  })

  it('/compact sostituisce i messaggi con un riassunto usato nelle domande successive', async () => {
    await sendChat('Parlami del progetto Alfa')
    mocks.reply = '- Si è parlato del progetto Alfa'
    const state = await sendChat('/compact')
    expect(state.summary).toBe('- Si è parlato del progetto Alfa')
    expect(state.messages.every((m) => m.kind === 'notice')).toBe(true)
    mocks.reply = 'Ok'
    await sendChat('Continua')
    const system = JSON.stringify(mocks.calls.at(-1)?.system)
    expect(system).toContain('RIASSUNTO DELLA CONVERSAZIONE PRECEDENTE')
    expect(system).toContain('Si è parlato del progetto Alfa')
    // Dopo il compact la conversazione inviata riparte dalla nuova domanda.
    expect(mocks.calls.at(-1)?.messages).toEqual([{ role: 'user', content: 'Continua' }])
  })

  it("/compact senza conversazione non chiama l'AI", async () => {
    const state = await sendChat('/compact')
    expect(mocks.calls).toHaveLength(0)
    expect(state.messages[0]?.content).toMatch(/nulla da compattare/)
  })

  it('/help e comandi sconosciuti restano locali', async () => {
    const help = await sendChat('/help')
    expect(help.messages.at(-1)?.kind).toBe('notice')
    const unknown = await sendChat('/boh')
    expect(unknown.messages.at(-1)?.content).toMatch(/sconosciuto/)
    expect(mocks.calls).toHaveLength(0)
    // Gli avvisi non vengono inviati all'AI.
    await sendChat('Ciao')
    expect(mocks.calls[0]?.messages).toEqual([{ role: 'user', content: 'Ciao' }])
  })

  it('segnala la risposta troncata', async () => {
    mocks.stopReason = 'max_tokens'
    const state = await sendChat('Racconta tutto')
    expect(state.messages.at(-1)?.content).toMatch(/troncata/)
  })

  it('file della conversazione corrotto o parziale = conversazione vuota', async () => {
    await storage().writeChat({
      schemaVersion: 1,
      id,
      title: 7 as never,
      createdAt: 1 as never,
      summary: 5 as never,
      messages: [{ nope: true } as never],
      updatedAt: 1 as never,
    })
    const state = await loadChatState(id)
    expect(state.summary).toBe('')
    expect(state.title).toBe('')
    expect(state.messages).toEqual([])
  })

  it('più conversazioni indipendenti, con titolo dalla prima domanda', async () => {
    await sendChat('Prima domanda')
    const second = await createChat()
    expect(second.id).not.toBe(id)
    await send(second.id, 'Seconda domanda')
    const list = await listChats()
    expect(list.map((c) => c.title).sort()).toEqual(['Prima domanda', 'Seconda domanda'])
    expect(list[0]?.id).toBe(second.id) // la più recente per prima
    // Ognuna ha la sua cronologia: la seconda non riceve i messaggi della prima.
    expect(mocks.calls.at(-1)?.messages).toEqual([{ role: 'user', content: 'Seconda domanda' }])
    expect((await loadChatState(id)).messages).toHaveLength(2)
  })

  it('una nuova conversazione riusa quella ancora vuota', async () => {
    expect((await createChat()).id).toBe(id)
    expect(await listChats()).toHaveLength(1)
  })

  it('elimina una conversazione e non ne trova più il file', async () => {
    await sendChat('Ciao')
    await removeChat(id)
    expect(await listChats()).toEqual([])
    await expect(loadChatState(id)).rejects.toThrow(/non trovata/)
    await expect(loadChatState('../x')).rejects.toThrow(/non valido/)
  })

  it("/fork clona la conversazione con lo stesso contesto, separata dall'originale", async () => {
    await setChatSources(id, { tasks: false })
    await sendChat('Domanda iniziale')
    const original = await loadChatState(id)
    const forked = await sendChat('/fork')
    expect(forked.id).not.toBe(id)
    expect(forked.title).toBe('Domanda iniziale (copia)')
    expect(forked.sources?.tasks).toBe(false)
    expect(forked.messages.filter((m) => m.kind !== 'notice').map((m) => m.content)).toEqual(
      original.messages.map((m) => m.content),
    )
    expect(forked.messages.at(-1)?.kind).toBe('notice')
    expect(await listChats()).toHaveLength(2)
    // Le due strade sono indipendenti: l'AI riceve la storia clonata ma non gli avvisi.
    await send(forked.id, 'Solo nella copia')
    expect(JSON.stringify(mocks.calls.at(-1)?.messages)).toContain('Domanda iniziale')
    expect(JSON.stringify(mocks.calls.at(-1)?.messages)).not.toContain('clonata')
    expect((await loadChatState(id)).messages).toHaveLength(2)
    expect((await loadChatState(forked.id)).messages).toHaveLength(5)
  })

  it('/rename cambia il titolo, senza testo spiega come usarlo', async () => {
    await sendChat('Domanda lunga')
    expect((await sendChat('/rename   Piano  sprint 12 ')).title).toBe('Piano sprint 12')
    expect((await sendChat('/rename')).messages.at(-1)?.content).toMatch(/nuovo titolo/)
    expect((await loadChatState(id)).title).toBe('Piano sprint 12')
    expect(mocks.calls).toHaveLength(1)
  })

  it("/undo toglie l'ultimo scambio, /retry lo rifà", async () => {
    expect((await sendChat('/undo')).messages.at(-1)?.content).toMatch(/niente da annullare/)
    expect((await sendChat('/retry')).messages.at(-1)?.content).toMatch(/nessuna domanda/)
    await sendChat('Prima')
    mocks.reply = 'Seconda risposta'
    await sendChat('Seconda')
    const undone = await sendChat('/undo')
    expect(undone.messages.filter((m) => m.kind !== 'notice').map((m) => m.content)).toEqual([
      'Prima',
      'Risposta di prova',
    ])
    await sendChat('Seconda')
    mocks.reply = 'Risposta nuova'
    const retried = await sendChat('/retry')
    expect(retried.messages.filter((m) => m.kind !== 'notice').map((m) => m.content)).toEqual([
      'Prima',
      'Risposta di prova',
      'Seconda',
      'Risposta nuova',
    ])
    // Il retry rimanda la domanda con la storia precedente, senza duplicarla.
    expect(mocks.calls.at(-1)?.messages).toEqual([
      { role: 'user', content: 'Prima' },
      { role: 'assistant', content: 'Risposta di prova' },
      { role: 'user', content: 'Seconda' },
    ])
  })

  it("/retry che fallisce lascia la conversazione com'era", async () => {
    await sendChat('Prima')
    mocks.fail = true
    await expect(sendChat('/retry')).rejects.toThrow()
    mocks.fail = false
    expect((await loadChatState(id)).messages.map((m) => m.content)).toEqual(['Prima', 'Risposta di prova'])
  })

  it("/usage mostra il peso di ogni gruppo senza chiamare l'AI", async () => {
    await setChatSources(id, { notes: false })
    const out = await sendChat('/usage')
    const text = out.messages.at(-1)?.content ?? ''
    expect(text).toMatch(/Contesto: ~/)
    expect(text).toMatch(/Task: ~/)
    expect(text).toMatch(/Note: _escluso_/)
    expect(mocks.calls).toHaveLength(0)
  })

  it('/export salva la conversazione in Documenti e avvisa la UI', async () => {
    expect((await sendChat('/export')).messages.at(-1)?.content).toMatch(/niente da esportare/)
    await sendChat('Cosa devo fare?')
    const notify = vi.fn()
    const out = await send(id, '/export', notify)
    expect(notify).toHaveBeenCalledTimes(1)
    expect(out.messages.at(-1)?.content).toMatch(/salvata in Documenti/i)
    const docs = await storage().listDocuments()
    expect(docs).toHaveLength(1)
    expect(docs[0]?.tags).toEqual(['assistente-ai'])
    expect(docs[0]?.content).toContain('### Tu\n\nCosa devo fare?')
    expect(docs[0]?.content).toContain('### Assistente\n\nRisposta di prova')
    expect(docs[0]?.content).not.toContain('salvata in Documenti')
  })

  it("/task e /note creano elementi veri senza passare dall'AI", async () => {
    const notify = vi.fn()
    expect((await send(id, '/task', notify)).messages.at(-1)?.content).toMatch(/titolo/)
    const t = await send(id, '/task Rispondere   al cliente', notify)
    expect(t.messages.at(-1)?.content).toMatch(/Task creato: «Rispondere al cliente»/)
    const tasks = await storage().readCollection('tasks')
    expect(tasks.map((x) => x.title)).toContain('Rispondere al cliente')
    expect(tasks.find((x) => x.title === 'Rispondere al cliente')?.status).toBe('todo')
    await send(id, '/note Chiamare Mario', notify)
    const notes = await storage().listNotes()
    expect(notes.map((n) => n.content)).toEqual(['Chiamare Mario'])
    expect(notify).toHaveBeenCalledTimes(2)
    expect(mocks.calls).toHaveLength(0)
  })

  it('/email rifinisce la bozza, la salva in Email e la mostra in chat', async () => {
    expect((await sendChat('/email')).messages.at(-1)?.content).toMatch(/Scrivi la bozza/)
    expect(mocks.calls).toHaveLength(0)
    mocks.reply = 'Ciao Mario, ti invio il report entro venerdì.'
    const notify = vi.fn()
    const out = await send(
      id,
      '/email ciao mario ti mando il report venerdì, scrivi a mario@example.it',
      notify,
    )
    // Una chiamata per il testo e una per l'oggetto; la conversazione resta senza messaggi dell'AI.
    expect(mocks.calls).toHaveLength(2)
    expect(JSON.stringify(mocks.calls[0])).not.toContain('mario@example.it')
    expect(notify).toHaveBeenCalledTimes(1)
    const last = out.messages.at(-1)
    expect(last?.kind).toBe('notice')
    expect(last?.content).toContain('Ciao Mario, ti invio il report entro venerdì.')
    expect(last?.content).toMatch(/sezione Email/)
    const emails = await storage().listEmails()
    expect(emails).toHaveLength(1)
    expect(emails[0]?.result).toContain('report entro venerdì')
    expect(emails[0]?.draft).toContain('mario@example.it')
    expect(emails[0]?.resultSource).toBe('refine')
    // Il testo dell'email non finisce nella cronologia inviata all'AI.
    await sendChat('Ciao')
    expect(JSON.stringify(mocks.calls.at(-1)?.messages)).not.toContain('report entro venerdì')
  })

  it('/email che fallisce non salva nulla', async () => {
    mocks.fail = true
    await expect(sendChat('/email una bozza')).rejects.toThrow()
    expect(await storage().listEmails()).toHaveLength(0)
  })

  it('/clear svuota ma resta la stessa conversazione', async () => {
    await sendChat('Ciao')
    expect((await sendChat('/clear')).id).toBe(id)
    expect(await listChats()).toHaveLength(1)
  })

  it('la vecchia chat.json diventa la prima conversazione', async () => {
    const { writeFile } = await import('node:fs/promises')
    await removeChat(id)
    await writeFile(
      path.join(storage().dir, 'chat.json'),
      JSON.stringify({
        schemaVersion: 1,
        summary: '',
        messages: [{ id: 'm1', role: 'user', content: 'Domanda di una volta', createdAt: 'a' }],
        updatedAt: '2026-11-01T10:00:00.000Z',
      }),
    )
    const list = await listChats()
    expect(list).toHaveLength(1)
    expect(list[0]?.title).toBe('Domanda di una volta')
    expect(list[0]?.messageCount).toBe(1)
    // La migrazione avviene una volta sola.
    expect(await listChats()).toHaveLength(1)
  })
})
