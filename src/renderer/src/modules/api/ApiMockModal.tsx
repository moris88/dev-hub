import { METHODS } from '@shared/api'
import {
  MOCK_DEFAULT_PORT,
  type MockLogEntry,
  type MockServerState,
  mockUrl,
  normalizeMock,
  routeFromRequest,
  validPort,
} from '@shared/api-mock'
import type { ApiCollection, ApiMock, ApiRequest, ApiSavedResponse, MockRoute } from '@shared/types'
import { Plus, Power, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  Empty,
  field,
  Label,
  listItem,
  Modal,
  useToast,
} from '../../components/ui'

const PORT_KEY = 'devhub.api.mockPort'
const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const blankMock = (collectionId: string): ApiMock =>
  normalizeMock({
    id: crypto.randomUUID(),
    name: '',
    collectionId,
    slug: '',
    cors: true,
    apiKey: { enabled: false, header: 'X-API-Key', value: '' },
    routes: [],
  })

const blankRoute = (): MockRoute => ({
  id: crypto.randomUUID(),
  enabled: true,
  method: 'GET',
  path: '/',
  status: 200,
  contentType: 'application/json; charset=utf-8',
  headers: [],
  body: '',
  delayMs: 0,
  errors: [],
})

/** Esito di una richiesta ricevuta dal mock, in parole semplici. */
const outcome = (e: MockLogEntry): string =>
  e.route
    ? `route ${e.route}`
    : e.status === 401
      ? 'API key mancante o errata'
      : e.status === 204
        ? 'richiesta CORS (preflight)'
        : 'nessuna route corrisponde'

/** Mock server: una risposta salvata diventa una route; un solo server locale per tutti i mock. */
export function ApiMockModal({
  collections,
  requests,
  onClose,
}: {
  collections: ApiCollection[]
  requests: ApiRequest[]
  onClose: () => void
}) {
  const toast = useToast()
  const [mocks, setMocks] = useState<ApiMock[]>([])
  const [saved, setSaved] = useState<ApiSavedResponse[]>([])
  const [draft, setDraft] = useState<ApiMock | null>(null)
  const [server, setServer] = useState<MockServerState>({
    running: false,
    port: 0,
    log: [],
  })
  const [port, setPort] = useState(() => Number(localStorage.getItem(PORT_KEY)) || MOCK_DEFAULT_PORT)
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async () => {
    const [m, r, s] = await Promise.all([
      window.desktop.apiMocks.list(),
      window.desktop.apiResponses.list(),
      window.desktop.apiMockServer.state(),
    ])
    setMocks(Array.isArray(m) ? m : [])
    setSaved(Array.isArray(r) ? r : [])
    setServer(s)
  }, [])

  useEffect(() => {
    reload().catch(() => undefined)
    const timer = window.setInterval(() => {
      window.desktop.apiMockServer
        .state()
        .then(setServer)
        .catch(() => undefined)
    }, 1500)
    return () => window.clearInterval(timer)
  }, [reload])

  const usedCollections = new Set(mocks.map((m) => m.collectionId))
  const freeCollections = collections.filter((c) => !usedCollections.has(c.id))
  const isSaved = draft ? mocks.some((m) => m.id === draft.id) : false
  const patch = (p: Partial<ApiMock>) => setDraft((d) => (d ? { ...d, ...p } : d))
  const patchRoute = (id: string, p: Partial<MockRoute>) =>
    setDraft((d) =>
      d
        ? {
            ...d,
            routes: d.routes.map((r) => (r.id === id ? { ...r, ...p } : r)),
          }
        : d,
    )
  const fromRequest = (req: ApiRequest) => {
    const response = saved.find((s) => s.id === req.id)
    setDraft((d) =>
      d
        ? {
            ...d,
            routes: [...d.routes, routeFromRequest(req, collections, response)],
          }
        : d,
    )
  }

  const save = async () => {
    if (!draft) return
    setBusy(true)
    try {
      const stored = await window.desktop.apiMocks.save(draft)
      setDraft(stored)
      await reload()
      toast('success', 'Mock salvato.')
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!draft || !isSaved) return
    const ok = await askConfirm({
      title: 'Eliminare il mock?',
      text: `Il mock «${draft.name || draft.slug}» verrà eliminato.`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    await window.desktop.apiMocks.remove(draft.id)
    setDraft(null)
    await reload()
  }

  const toggleServer = async () => {
    setBusy(true)
    try {
      if (server.running) {
        setServer(await window.desktop.apiMockServer.stop())
      } else {
        const problem = validPort(port)
        if (problem) throw new Error(problem)
        localStorage.setItem(PORT_KEY, String(port))
        setServer(await window.desktop.apiMockServer.start(port))
      }
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const draftLog = draft ? server.log.filter((e) => e.mockId === draft.id) : []
  const clearLog = async () => setServer(await window.desktop.apiMockServer.clearLog())

  const sameCollectionRequests = draft ? requests.filter((r) => r.collectionId === draft.collectionId) : []

  return (
    <Modal title="Mock server" onClose={onClose} xl>
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <div className="grid min-w-0 gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-2">
            <button
              type="button"
              className={btnPrimary}
              disabled={freeCollections.length === 0}
              onClick={() => setDraft(blankMock(freeCollections[0]?.id ?? ''))}
            >
              <Plus size={14} /> Nuovo mock
            </button>
            {freeCollections.length === 0 && (
              <p className="text-xs text-slate-500">
                Ogni mock è collegato a una collezione. Per crearne un altro aggiungi una collezione dalla
                gestione collezioni (ingranaggio nella barra laterale delle API).
              </p>
            )}
            {mocks.length === 0 && <Empty>Nessun mock. Ogni collezione può avere un mock.</Empty>}
            {mocks.map((m) => (
              <button
                key={m.id}
                type="button"
                className={listItem(draft?.id === m.id)}
                onClick={() => setDraft(m)}
              >
                <span className="block truncate">{m.name || 'Senza nome'}</span>
                <span className="block truncate text-xs text-slate-500">/{m.slug}</span>
              </button>
            ))}
          </div>

          <div className="min-w-0 space-y-4">
            <section className="space-y-2 border-slate-800 border-t pt-3">
              <Label text="Server locale (127.0.0.1)">{null}</Label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  aria-label="Porta del mock server"
                  type="number"
                  className={`${field} w-28`}
                  value={port}
                  disabled={server.running}
                  onChange={(e) => setPort(Number(e.target.value))}
                />
                <button
                  type="button"
                  className={server.running ? btnSecondary : btnPrimary}
                  disabled={busy}
                  onClick={() => void toggleServer()}
                >
                  <Power size={14} /> {server.running ? 'Ferma' : 'Avvia'}
                </button>
                <span className="text-xs text-slate-400">
                  {server.running ? `In ascolto sulla porta ${server.port}` : 'Fermo'}
                </span>
              </div>
              <p className="text-xs text-slate-500">Richieste ricevute: {server.log.length}</p>
            </section>

            {!draft && <Empty>Seleziona un mock o creane uno.</Empty>}
            {draft && (
              <div className="min-w-0 space-y-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <Label text="Collezione">{null}</Label>
                    <select
                      aria-label="Collezione del mock"
                      className={field}
                      value={draft.collectionId}
                      disabled={isSaved}
                      onChange={(e) => patch({ collectionId: e.target.value })}
                    >
                      {collections
                        .filter((c) => c.id === draft.collectionId || !usedCollections.has(c.id))
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <Label text="Nome">{null}</Label>
                    <input
                      className={field}
                      value={draft.name}
                      onChange={(e) => patch({ name: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <Label text="Indirizzo (slug)">{null}</Label>
                    <input
                      aria-label="Slug del mock"
                      className={field}
                      value={draft.slug}
                      placeholder="ordini"
                      onChange={(e) => patch({ slug: e.target.value })}
                    />
                    <p className="mt-1 break-all font-mono text-xs text-slate-500">
                      {mockUrl(server.port || port, draft.slug || 'slug')}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2">
                    <Checkbox checked={draft.cors} onChange={(v) => patch({ cors: v })} /> CORS
                  </label>
                  <label className="flex items-center gap-2">
                    <Checkbox
                      checked={draft.apiKey.enabled}
                      onChange={(v) =>
                        patch({
                          apiKey: {
                            ...draft.apiKey,
                            enabled: v,
                          },
                        })
                      }
                    />{' '}
                    Richiedi API key
                  </label>
                </div>
                {draft.apiKey.enabled && (
                  <div className="grid gap-3 md:grid-cols-2">
                    <input
                      aria-label="Header API key"
                      className={field}
                      value={draft.apiKey.header}
                      onChange={(e) =>
                        patch({
                          apiKey: { ...draft.apiKey, header: e.target.value },
                        })
                      }
                    />
                    <input
                      aria-label="Valore API key"
                      className={field}
                      value={draft.apiKey.value}
                      onChange={(e) =>
                        patch({
                          apiKey: { ...draft.apiKey, value: e.target.value },
                        })
                      }
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Crea route da richiesta salvata"
                    className={`${field} w-72`}
                    value=""
                    disabled={sameCollectionRequests.length === 0}
                    onChange={(e) => {
                      const req = sameCollectionRequests.find((r) => r.id === e.target.value)
                      if (req) fromRequest(req)
                    }}
                  >
                    <option value="">+ Route da richiesta salvata…</option>
                    {sameCollectionRequests.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title || r.url}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={btnSecondary}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        routes: [...draft.routes, blankRoute()],
                      })
                    }
                  >
                    <Plus size={14} /> Route vuota
                  </button>
                </div>

                {draft.routes.map((r) => (
                  <fieldset
                    key={r.id}
                    className="grid min-w-0 gap-2 border border-slate-800 p-3 md:grid-cols-[6rem_minmax(0,1fr)_5rem_5rem]"
                  >
                    <select
                      aria-label="Metodo"
                      className={field}
                      value={r.method}
                      onChange={(e) =>
                        patchRoute(r.id, {
                          method: e.target.value as MockRoute['method'],
                        })
                      }
                    >
                      {METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label="Percorso della route"
                      className={field}
                      value={r.path}
                      onChange={(e) => patchRoute(r.id, { path: e.target.value })}
                    />
                    <input
                      aria-label="Stato"
                      type="number"
                      className={field}
                      value={r.status}
                      onChange={(e) => patchRoute(r.id, { status: Number(e.target.value) })}
                    />
                    <input
                      aria-label="Ritardo ms"
                      type="number"
                      className={field}
                      value={r.delayMs}
                      onChange={(e) => patchRoute(r.id, { delayMs: Number(e.target.value) })}
                    />
                    <input
                      aria-label="Content-Type"
                      className={`${field} md:col-span-3`}
                      value={r.contentType}
                      onChange={(e) => patchRoute(r.id, { contentType: e.target.value })}
                    />
                    <textarea
                      aria-label="Corpo della risposta"
                      rows={4}
                      className={`${field} font-mono md:col-span-3`}
                      value={r.body}
                      onChange={(e) => patchRoute(r.id, { body: e.target.value })}
                    />
                    <div className="flex items-center justify-between gap-2 md:col-span-1">
                      <label className="flex items-center gap-2 text-sm">
                        <Checkbox checked={r.enabled} onChange={(v) => patchRoute(r.id, { enabled: v })} />{' '}
                        Attiva
                      </label>
                      <button
                        type="button"
                        aria-label="Rimuovi route"
                        className="text-slate-500 hover:text-red-400"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            routes: draft.routes.filter((x) => x.id !== r.id),
                          })
                        }
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="space-y-1 md:col-span-4">
                      <Label text="Errori simulati (si attivano con ?mock_error=CODICE)">{null}</Label>
                      {r.errors.map((err) => (
                        <div key={err.id} className="grid gap-2 md:grid-cols-[5rem_minmax(0,1fr)_2rem]">
                          <input
                            aria-label="Stato errore"
                            type="number"
                            className={field}
                            value={err.status}
                            onChange={(e) =>
                              patchRoute(r.id, {
                                errors: r.errors.map((x) =>
                                  x.id === err.id ? { ...x, status: Number(e.target.value) } : x,
                                ),
                              })
                            }
                          />
                          <input
                            aria-label="Corpo errore"
                            className={`${field} font-mono`}
                            value={err.body}
                            onChange={(e) =>
                              patchRoute(r.id, {
                                errors: r.errors.map((x) =>
                                  x.id === err.id ? { ...x, body: e.target.value } : x,
                                ),
                              })
                            }
                          />
                          <button
                            type="button"
                            aria-label="Rimuovi errore"
                            className="text-slate-500 hover:text-red-400"
                            onClick={() =>
                              patchRoute(r.id, {
                                errors: r.errors.filter((x) => x.id !== err.id),
                              })
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        className={btnSecondary}
                        onClick={() =>
                          patchRoute(r.id, {
                            errors: [
                              ...r.errors,
                              {
                                id: crypto.randomUUID(),
                                status: 500,
                                contentType: 'application/json; charset=utf-8',
                                body: '{"errore":true}',
                              },
                            ],
                          })
                        }
                      >
                        <Plus size={14} /> Errore
                      </button>
                    </div>
                  </fieldset>
                ))}

                {isSaved && (
                  <section className="space-y-2 border-slate-800 border-t pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <Label text="Indirizzi e richieste di questo mock">{null}</Label>
                      <button type="button" className={btnSecondary} onClick={() => void clearLog()}>
                        Svuota log
                      </button>
                    </div>
                    <div className="break-all font-mono text-xs text-slate-500">
                      {draft.routes
                        .filter((r) => r.enabled)
                        .map((r) => (
                          <p key={r.id}>
                            {r.method} {mockUrl(server.port || port, draft.slug)}
                            {r.path}
                          </p>
                        ))}
                    </div>
                    {draftLog.length === 0 && (
                      <p className="text-xs text-slate-500">Nessuna richiesta ricevuta da questo mock.</p>
                    )}
                    <ul
                      aria-label="Richieste ricevute dal mock"
                      className="max-h-64 space-y-1 overflow-y-auto font-mono text-xs"
                    >
                      {draftLog.map((e, i) => (
                        <li
                          key={`${e.at}-${i}`}
                          className={e.status >= 400 ? 'text-amber-400' : 'text-slate-200'}
                        >
                          <span className="text-slate-500">{new Date(e.at).toLocaleTimeString('it-IT')}</span>{' '}
                          {e.method} {e.path}
                          {e.query} → {e.status}{' '}
                          <span className="text-slate-500">
                            · {outcome(e)} · {e.ms} ms
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <div className="flex justify-between gap-2">
                  <button
                    type="button"
                    className={btnSecondary}
                    disabled={!isSaved}
                    onClick={() => void remove()}
                  >
                    <Trash2 size={14} /> Elimina mock
                  </button>
                  <button
                    type="button"
                    className={btnPrimary}
                    disabled={busy || !draft.collectionId}
                    onClick={() => void save()}
                  >
                    Salva mock
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}
