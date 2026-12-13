import {
  type ApiResponse,
  AUTH_TYPES,
  BODY_TYPES,
  canHaveBody,
  formatBytes,
  formatDuration,
  MAX_TIMEOUT_SEC,
  METHODS,
  MIN_TIMEOUT_SEC,
  pathVarNames,
  prettyBody,
  requestTitle,
  statusTone,
  toCurl,
} from '@shared/api'
import { resolveRequest, unresolvedPlaceholders, variableMap } from '@shared/api-collections'
import { newApiRequest } from '@shared/factories'
import { hasTag, matchesSearch } from '@shared/tags'
import type { ApiCollection, ApiEnvironment, ApiRequest, AuthType, BodyType, HttpMethod } from '@shared/types'
import { useAtom } from 'jotai'
import {
  Code,
  Copy,
  FileText,
  Folder,
  KeyRound,
  List,
  Loader2,
  Plus,
  Send,
  Server,
  Settings2,
  SlidersHorizontal,
  Square,
  Trash2,
} from 'lucide-react'
import { type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { TagFilter, TagInput, useTagFilter } from '../../components/tags'
import {
  btnPrimary,
  btnSecondary,
  confirmTrash,
  Empty,
  field,
  fieldFixed,
  iconBtn,
  Label,
  ListRow,
  listBox,
  PageHeader,
  Tabs,
  useToast,
} from '../../components/ui'
import { useAutosave } from '../../lib/useAutosave'
import { focusRequestAtom } from '../../store/atoms'
import { useRequests } from '../../store/codeApi'
import { ApiDocsModal } from './ApiDocsModal'
import { ApiManageModal } from './ApiManageModal'
import { ApiMockModal } from './ApiMockModal'
import { CodeSnippetModal } from './CodeSnippetModal'
import { KeyValueEditor } from './KeyValueEditor'

const ENV_KEY = 'devhub.api.env'

const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

const METHOD_COLOR: Record<HttpMethod, string> = {
  GET: 'text-emerald-400',
  POST: 'text-amber-400',
  PUT: 'text-sky-400',
  PATCH: 'text-sky-400',
  DELETE: 'text-red-400',
  HEAD: 'text-slate-400',
  OPTIONS: 'text-slate-400',
}

const TONE_CLASS = {
  ok: 'border-emerald-800 text-emerald-300',
  redirect: 'border-amber-800 text-amber-300',
  client: 'border-red-900 text-red-300',
  server: 'border-red-900 text-red-300',
  other: 'border-slate-700 text-slate-300',
} as const

const HEADER_NAMES = [
  'Accept',
  'Accept-Language',
  'Authorization',
  'Cache-Control',
  'Content-Type',
  'Cookie',
  'If-None-Match',
  'Origin',
  'Referer',
  'User-Agent',
  'X-Api-Key',
  'X-Requested-With',
]

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

type Outcome = { response: ApiResponse; error?: undefined } | { error: string; response?: undefined }

/** Ultima risposta di ogni richiesta: resta mentre l'app è aperta (non viene salvata su disco). */
const lastOutcomes = new Map<string, Outcome>()

function ResponsePanel({ outcome, loading }: { outcome: Outcome | null; loading: boolean }) {
  const toast = useToast()
  const [tab, setTab] = useState<'body' | 'headers'>('body')
  const [raw, setRaw] = useState(false)
  const res = outcome?.response
  const contentType = res?.headers.find(([k]) => k === 'content-type')?.[1] ?? ''
  const pretty = useMemo(() => (res?.isText ? prettyBody(contentType, res.body) : null), [res, contentType])

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast('success', 'Copiato.')
    } catch {
      toast('error', 'Copia non riuscita.')
    }
  }

  if (loading)
    return (
      <p className="flex items-center gap-2 p-4 text-slate-400 text-sm" role="status">
        <Loader2 size={14} className="animate-spin" /> Richiesta in corso…
      </p>
    )
  if (!outcome) return <p className="p-4 text-slate-500 text-sm">Premi Invia per vedere la risposta.</p>
  if (!res)
    return (
      <p role="alert" className="m-3 border border-red-900 bg-red-950/40 px-3 py-2 text-red-200 text-sm">
        {outcome.error}
      </p>
    )

  const shown = res.isText ? (raw || !pretty ? res.body : pretty.text) : ''
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-slate-800 border-b px-3 py-2 text-sm">
        <span
          role="status"
          className={`border px-2 py-0.5 font-medium ${TONE_CLASS[statusTone(res.status)]}`}
        >
          {res.status} {res.statusText}
        </span>
        <span className="text-slate-400">{formatDuration(res.durationMs)}</span>
        <span className="text-slate-400">{formatBytes(res.sizeBytes)}</span>
        <span className="min-w-0 flex-1 truncate text-slate-500 text-xs" title={res.url}>
          {res.url}
        </span>
        <button
          type="button"
          className={btnSecondary}
          onClick={() => void copy(shown)}
          disabled={!res.isText}
        >
          <Copy size={14} /> Copia
        </button>
      </div>
      <Tabs
        inline
        label="Risposta"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'body', icon: FileText, label: 'Body' },
          {
            id: 'headers',
            icon: List,
            label: `Header (${res.headers.length})`,
          },
        ]}
      />
      <div className="min-h-0 flex-1 overflow-auto p-3">
        {tab === 'headers' ? (
          <table className="w-full text-left text-sm">
            <tbody>
              {res.headers.map(([k, v]) => (
                <tr key={`${k}:${v}`} className="border-slate-800 border-b align-top">
                  <th className="whitespace-nowrap py-1 pr-4 font-mono font-normal text-slate-400">{k}</th>
                  <td className="break-all py-1 font-mono">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : !res.isText ? (
          <p className="text-slate-500 text-sm">
            Contenuto binario ({formatBytes(res.sizeBytes)}): non mostrato.
          </p>
        ) : res.body === '' ? (
          <p className="text-slate-500 text-sm">Risposta senza corpo.</p>
        ) : (
          <>
            {pretty?.json && (
              <label className="mb-2 flex items-center gap-2 text-slate-400 text-xs">
                <Checkbox checked={raw} onChange={(v) => setRaw(v)} /> Mostra il testo originale
              </label>
            )}
            <pre
              role="region"
              aria-label="Corpo della risposta"
              className="whitespace-pre-wrap wrap-break-word font-mono text-sm"
            >
              {shown}
            </pre>
            {res.truncated && (
              <p className="mt-2 text-amber-300 text-xs">Risposta tagliata a {formatBytes(res.sizeBytes)}.</p>
            )}
          </>
        )}
      </div>
    </div>
  )
}

type Section = 'params' | 'headers' | 'body' | 'auth' | 'options'

function RequestEditor({
  request,
  onSave,
  onDelete,
  collections,
  environment,
}: {
  request: ApiRequest
  onSave: (r: ApiRequest) => Promise<ApiRequest>
  onDelete: () => void
  collections: ApiCollection[]
  environment: ApiEnvironment | null
}) {
  const toast = useToast()
  const { local, update, flush } = useAutosave(request, onSave, () =>
    toast('error', 'Salvataggio non riuscito.'),
  )
  const [section, setSection] = useState<Section>('params')
  const [outcome, setOutcome] = useState<Outcome | null>(lastOutcomes.get(request.id) ?? null)
  const [loading, setLoading] = useState(false)
  const [codeOpen, setCodeOpen] = useState(false)
  const runId = useRef('')

  // Uscendo dalla richiesta quella in corso viene annullata.
  useEffect(
    () => () => {
      if (runId.current) void window.desktop.requests.cancel(runId.current)
    },
    [],
  )

  const send = async () => {
    if (loading) return
    await flush()
    const id = crypto.randomUUID()
    runId.current = id
    setLoading(true)
    let next: Outcome
    try {
      next = {
        response: await window.desktop.requests.send(id, local, environment?.id ?? null),
      }
    } catch (e) {
      next = { error: cleanError(e) }
    }
    lastOutcomes.set(request.id, next)
    setOutcome(next)
    setLoading(false)
  }

  const cancel = () => {
    if (loading) void window.desktop.requests.cancel(runId.current)
  }

  const copyCurl = async () => {
    if (missing.length > 0) {
      toast(
        'error',
        `Mancano i valori di ${missing.map((m) => `{{${m}}}`).join(', ')}: scegli un environment.`,
      )
      return
    }
    try {
      // Il comando usa i valori reali (collezione ed environment), come l'invio: il file non cambia.
      const resolved = resolveRequest(local, variableMap(collection, environment)).request
      await navigator.clipboard.writeText(toCurl(resolved))
      toast('success', 'Comando cURL copiato.')
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Copia non riuscita.')
    }
  }

  const onUrlKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      void send()
    }
  }

  const pathNames = useMemo(() => pathVarNames(local.url), [local.url])
  const collection = collections.find((c) => c.id === local.collectionId) ?? null
  const missing = useMemo(
    () => unresolvedPlaceholders(local, variableMap(collection, environment)),
    [local, collection, environment],
  )
  const setPathVar = (name: string, value: string) =>
    update({
      pathVars: local.pathVars.some((v) => v.key === name)
        ? local.pathVars.map((v) => (v.key === name ? { ...v, value } : v))
        : [...local.pathVars, { id: crypto.randomUUID(), key: name, value, enabled: true }],
    })
  const count = (list: { enabled: boolean; key: string }[]) =>
    list.filter((x) => x.enabled && x.key.trim()).length
  const jsonError = useMemo(() => {
    if (local.bodyType !== 'json' || !local.body.trim()) return ''
    try {
      JSON.parse(local.body)
      return ''
    } catch (e) {
      return e instanceof Error ? e.message : 'JSON non valido'
    }
  }, [local.bodyType, local.body])

  return (
    <>
      <div className="space-y-3 border-slate-800 border-b p-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Titolo della richiesta"
            className={`${field} min-w-0 flex-1`}
            placeholder="Titolo (facoltativo)"
            value={local.title}
            onChange={(e) => update({ title: e.target.value })}
          />
          <select
            aria-label="Collezione"
            className={`${fieldFixed} w-44`}
            value={local.collectionId ?? ''}
            onChange={(e) => update({ collectionId: e.target.value || null })}
          >
            <option value="">Non assegnata</option>
            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name || 'Senza nome'}
              </option>
            ))}
          </select>
          <TagInput
            label="Tag della richiesta"
            className="w-56"
            tags={local.tags}
            onChange={(tags) => update({ tags })}
          />
          <button type="button" className={btnSecondary} onClick={() => void copyCurl()}>
            <Copy size={14} /> Copia cURL
          </button>
          <button type="button" className={btnSecondary} onClick={() => setCodeOpen(true)}>
            <Code size={14} /> Codice
          </button>
          <button type="button" className={btnSecondary} onClick={onDelete}>
            <Trash2 size={14} /> Elimina
          </button>
        </div>
        <div className="flex gap-2">
          <select
            aria-label="Metodo"
            className={`${fieldFixed} w-28 font-medium ${METHOD_COLOR[local.method]}`}
            value={local.method}
            onChange={(e) => update({ method: e.target.value as HttpMethod })}
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <input
            aria-label="URL"
            className={`${field} min-w-0 flex-1 font-mono`}
            placeholder="https://api.esempio.it/risorsa"
            spellCheck={false}
            value={local.url}
            onChange={(e) => update({ url: e.target.value })}
            onKeyDown={onUrlKey}
          />
          {loading ? (
            <button type="button" className={btnSecondary} onClick={cancel}>
              <Square size={14} /> Annulla
            </button>
          ) : (
            <button type="button" className={btnPrimary} onClick={() => void send()}>
              <Send size={14} /> Invia
            </button>
          )}
        </div>
        {missing.length > 0 && (
          <p role="alert" className="text-amber-300 text-xs">
            Variabili senza valore: {missing.map((m) => `{{${m}}}`).join(', ')}. Scegli un environment o
            definiscile nella collezione.
          </p>
        )}
      </div>

      <div className="max-h-[46%] shrink-0 overflow-y-auto border-slate-800 border-b">
        <Tabs<Section>
          inline
          label="Parti della richiesta"
          value={section}
          onChange={setSection}
          tabs={[
            {
              id: 'params',
              icon: SlidersHorizontal,
              label: `Parametri${count(local.params) + pathNames.length ? ` (${count(local.params) + pathNames.length})` : ''}`,
            },
            {
              id: 'headers',
              label: `Header${count(local.headers) ? ` (${count(local.headers)})` : ''}`,
            },
            { id: 'body', label: 'Body' },
            { id: 'auth', icon: KeyRound, label: 'Auth' },
            { id: 'options', label: 'Opzioni' },
          ]}
        />
        <div className="space-y-3 p-3">
          {section === 'params' && (
            <>
              {pathNames.length > 0 && (
                <div className="space-y-2" role="group" aria-label="Variabili di percorso">
                  <p className="font-medium text-slate-400 text-xs">Variabili di percorso</p>
                  {pathNames.map((name) => (
                    <div key={name} className="flex items-center gap-2">
                      <span className="w-28 shrink-0 truncate font-mono text-sm text-slate-300">:{name}</span>
                      <input
                        aria-label={`Valore di :${name}`}
                        className={`${fieldFixed} min-w-0 flex-1`}
                        placeholder="Valore"
                        value={local.pathVars.find((v) => v.key === name)?.value ?? ''}
                        onChange={(e) => setPathVar(name, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              )}
              <p className="font-medium text-slate-400 text-xs">Query string</p>
              <KeyValueEditor
                label="Parametri"
                items={local.params}
                onChange={(params) => update({ params })}
                keyPlaceholder="Parametro"
              />
              <p className="text-slate-500 text-xs">
                Si aggiungono all'URL come query string (anche a quella già scritta nell'URL). Nell'URL scrivi
                `/posts/:id` per usare una variabile di percorso.
              </p>
            </>
          )}
          {section === 'headers' && (
            <>
              <datalist id="header-names">
                {HEADER_NAMES.map((h) => (
                  <option key={h} value={h} />
                ))}
              </datalist>
              <KeyValueEditor
                label="Header"
                items={local.headers}
                onChange={(headers) => update({ headers })}
                keyPlaceholder="Header"
                keyList="header-names"
              />
              <p className="text-slate-500 text-xs">
                Content-Type e Authorization si impostano da soli da Body e Auth, se non li scrivi tu.
              </p>
            </>
          )}
          {section === 'body' && (
            <>
              <div role="group" aria-label="Tipo di body" className="flex flex-wrap gap-2">
                {BODY_TYPES.map((b) => (
                  <label key={b.id} className="flex items-center gap-1.5 text-sm">
                    <input
                      type="radio"
                      name="bodyType"
                      className="accent-emerald-600"
                      checked={local.bodyType === b.id}
                      onChange={() => update({ bodyType: b.id as BodyType })}
                    />
                    {b.label}
                  </label>
                ))}
              </div>
              {!canHaveBody(local.method) && local.bodyType !== 'none' && (
                <p className="text-amber-300 text-xs">
                  {local.method} non invia il body: scegli un altro metodo.
                </p>
              )}
              {local.bodyType === 'form' ? (
                <KeyValueEditor label="Campi form" items={local.form} onChange={(form) => update({ form })} />
              ) : local.bodyType !== 'none' ? (
                <>
                  <textarea
                    aria-label="Body"
                    spellCheck={false}
                    className={`${field} h-40 resize-y font-mono`}
                    placeholder={local.bodyType === 'json' ? '{\n  "nome": "valore"\n}' : 'Testo del body'}
                    value={local.body}
                    onChange={(e) => update({ body: e.target.value })}
                  />
                  {local.bodyType === 'json' && (
                    <div className="flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        className="text-emerald-400 hover:underline disabled:opacity-40"
                        disabled={!local.body.trim() || !!jsonError}
                        onClick={() =>
                          update({
                            body: JSON.stringify(JSON.parse(local.body), null, 2),
                          })
                        }
                      >
                        Formatta JSON
                      </button>
                      <span className={jsonError ? 'text-red-300' : 'text-slate-500'}>
                        {jsonError ? `JSON non valido: ${jsonError}` : local.body.trim() ? 'JSON valido' : ''}
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-slate-500 text-sm">Questa richiesta non ha un body.</p>
              )}
            </>
          )}
          {section === 'auth' && (
            <div className="space-y-3">
              <Label text="Tipo">
                <select
                  aria-label="Tipo di autenticazione"
                  className={field}
                  value={local.auth.type}
                  onChange={(e) =>
                    update({
                      auth: { ...local.auth, type: e.target.value as AuthType },
                    })
                  }
                >
                  {AUTH_TYPES.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </Label>
              {local.auth.type === 'bearer' && (
                <Label text="Token">
                  <input
                    aria-label="Token"
                    className={`${field} font-mono`}
                    spellCheck={false}
                    value={local.auth.token}
                    onChange={(e) => update({ auth: { ...local.auth, token: e.target.value } })}
                  />
                </Label>
              )}
              {local.auth.type === 'basic' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Label text="Utente">
                    <input
                      aria-label="Utente"
                      className={field}
                      value={local.auth.username}
                      onChange={(e) =>
                        update({
                          auth: { ...local.auth, username: e.target.value },
                        })
                      }
                    />
                  </Label>
                  <Label text="Password">
                    <input
                      aria-label="Password"
                      type="password"
                      className={field}
                      value={local.auth.password}
                      onChange={(e) =>
                        update({
                          auth: { ...local.auth, password: e.target.value },
                        })
                      }
                    />
                  </Label>
                </div>
              )}
              {local.auth.type !== 'none' && (
                <p className="text-slate-500 text-xs">
                  Le credenziali sono salvate in chiaro nella cartella dei dati insieme alla richiesta (e nel
                  backup). Non vengono mai inviate all'Assistente AI.
                </p>
              )}
            </div>
          )}
          {section === 'options' && (
            <div className="space-y-3">
              <Label text={`Tempo massimo (secondi, ${MIN_TIMEOUT_SEC}-${MAX_TIMEOUT_SEC})`}>
                <input
                  aria-label="Tempo massimo"
                  type="number"
                  min={MIN_TIMEOUT_SEC}
                  max={MAX_TIMEOUT_SEC}
                  className={`${fieldFixed} w-28`}
                  value={local.timeoutSec}
                  onChange={(e) =>
                    update({
                      timeoutSec: Math.min(
                        MAX_TIMEOUT_SEC,
                        Math.max(MIN_TIMEOUT_SEC, Math.round(Number(e.target.value) || MIN_TIMEOUT_SEC)),
                      ),
                    })
                  }
                />
              </Label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={local.followRedirects} onChange={(v) => update({ followRedirects: v })} />
                Segui i redirect
              </label>
            </div>
          )}
        </div>
      </div>

      <section aria-label="Risposta" className="flex min-h-0 flex-1 flex-col">
        <ResponsePanel outcome={outcome} loading={loading} />
      </section>
      {codeOpen && (
        <CodeSnippetModal
          request={local}
          collection={collection}
          environment={environment}
          onClose={() => setCodeOpen(false)}
        />
      )}
    </>
  )
}

/** Sezione API: richieste HTTP salvate (metodo, URL, parametri, header, body, auth) con la risposta, come Postman. */
export function ApiView() {
  const { requests, save, trash } = useRequests()
  const toast = useToast()
  const [collections, setCollections] = useState<ApiCollection[]>([])
  const [environments, setEnvironments] = useState<ApiEnvironment[]>([])
  const [envId, setEnvId] = useState<string | null>(() => localStorage.getItem(ENV_KEY))
  const [managing, setManaging] = useState(false)
  const [docsOpen, setDocsOpen] = useState(false)
  const [mocksOpen, setMocksOpen] = useState(false)
  const environment = environments.find((e) => e.id === envId) ?? null

  const reloadLists = useCallback(async () => {
    const [c, e] = await Promise.all([
      window.desktop.apiCollections.list(),
      window.desktop.apiEnvironments.list(),
    ])
    setCollections(Array.isArray(c) ? c : [])
    setEnvironments(Array.isArray(e) ? e : [])
  }, [])
  useEffect(() => {
    reloadLists().catch(() => undefined)
  }, [reloadLists])

  const chooseEnv = (id: string) => {
    const value = id || null
    setEnvId(value)
    if (value) localStorage.setItem(ENV_KEY, value)
    else localStorage.removeItem(ENV_KEY)
  }

  const [focus, setFocus] = useAtom(focusRequestAtom)
  const [selected, setSelected] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (focus) {
      setSelected(focus)
      setFocus(null)
    }
  }, [focus, setFocus])

  const tagFilter = useTagFilter(requests)
  const visible = useMemo(
    () =>
      requests.filter(
        (r) =>
          (!tagFilter.active || hasTag(r.tags, tagFilter.active)) &&
          matchesSearch(query, [r.title, r.url], r.tags),
      ),
    [requests, query, tagFilter.active],
  )
  const current = requests.find((r) => r.id === selected) ?? visible[0]

  // Richieste raggruppate per collezione; le altre (o quelle di una collezione eliminata) in fondo.
  const groups = useMemo(() => {
    const known = new Set(collections.map((c) => c.id))
    return [
      ...collections.map((c) => ({
        key: c.id,
        name: c.name || 'Senza nome',
        items: visible.filter((r) => r.collectionId === c.id),
      })),
      {
        key: 'none',
        name: 'Non assegnate',
        items: visible.filter((r) => !r.collectionId || !known.has(r.collectionId)),
      },
    ].filter((g) => g.items.length > 0)
  }, [collections, visible])

  const create = async () => {
    try {
      const created = await save(newApiRequest())
      setSelected(created.id)
      setQuery('')
      tagFilter.clear()
    } catch {
      toast('error', 'Impossibile creare la richiesta.')
    }
  }

  const remove = async (r: ApiRequest) => {
    try {
      await trash(r)
      setSelected(null)
      toast('success', 'Richiesta spostata nel cestino.')
    } catch {
      toast('error', 'Impossibile eliminare la richiesta.')
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <PageHeader
        title="API"
        text="Prepara richieste HTTP (metodo, URL, parametri, header, body, autenticazione), inviale e guarda la risposta. Le richieste partono dal tuo computer."
      >
        <button type="button" className={btnSecondary} onClick={() => setDocsOpen(true)}>
          <FileText size={14} /> Documentazione OpenAPI
        </button>
        <button type="button" className={btnSecondary} onClick={() => setMocksOpen(true)}>
          <Server size={14} /> Mock server
        </button>
        <button type="button" className={btnPrimary} onClick={() => void create()}>
          <Plus size={14} /> Nuova richiesta
        </button>
      </PageHeader>

      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[16rem_1fr]">
        <div className="flex min-h-0 flex-col gap-2">
          <input
            aria-label="Cerca nelle richieste"
            placeholder="Cerca per testo o #tag…"
            className={field}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="flex gap-1">
            <select
              aria-label="Environment"
              className={`${fieldFixed} min-w-0 flex-1`}
              value={environment?.id ?? ''}
              onChange={(e) => chooseEnv(e.target.value)}
            >
              <option value="">Nessun environment</option>
              {environments.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name || 'Senza nome'}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={iconBtn}
              aria-label="Gestisci collezioni ed environment"
              title="Gestisci collezioni ed environment"
              onClick={() => setManaging(true)}
            >
              <Settings2 size={14} />
            </button>
          </div>
          <TagFilter filter={tagFilter} />
          <nav aria-label="Elenco richieste" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {groups.map((g) => (
              <div key={g.key} className="space-y-1">
                {(collections.length > 0 || g.key !== 'none') && (
                  <p className="flex items-center gap-1.5 px-1 pt-2 font-medium text-slate-500 text-xs">
                    <Folder size={12} /> {g.name}
                  </p>
                )}
                <ul className={listBox}>
                  {g.items.map((r) => (
                    <ListRow
                      key={r.id}
                      active={r.id === current?.id}
                      title={
                        <>
                          <span className={`mr-1.5 font-semibold text-xs ${METHOD_COLOR[r.method]}`}>
                            {r.method}
                          </span>
                          {requestTitle({ ...r, title: r.title || r.url })}
                        </>
                      }
                      subtitle={`${fmtDate(r.updatedAt)}${r.tags?.length ? ` · ${r.tags.join(', ')}` : ''}`}
                      onSelect={() => setSelected(r.id)}
                      onDelete={() =>
                        confirmTrash(
                          'la richiesta',
                          requestTitle({ ...r, title: r.title || r.url }),
                          () => void remove(r),
                        )
                      }
                    />
                  ))}
                </ul>
              </div>
            ))}
            {requests.length > 0 && visible.length === 0 && (
              <p className="text-slate-500 text-sm">Nessun risultato.</p>
            )}
          </nav>
        </div>

        <article
          className="flex min-h-0 min-w-0 flex-col border border-slate-800"
          // Lavorando nell’editor l’elemento resta selezionato, anche se esce dal filtro (es. cambiando i tag).
          onFocusCapture={() => current && setSelected(current.id)}
        >
          {current ? (
            <RequestEditor
              key={current.id}
              request={current}
              onSave={save}
              onDelete={() => void remove(current)}
              collections={collections}
              environment={environment}
            />
          ) : (
            <div className="p-5">
              <Empty>Nessuna richiesta: creane una con «Nuova richiesta».</Empty>
            </div>
          )}
        </article>
      </div>
      {mocksOpen && (
        <ApiMockModal collections={collections} requests={requests} onClose={() => setMocksOpen(false)} />
      )}
      {docsOpen && (
        <ApiDocsModal requests={requests} collections={collections} onClose={() => setDocsOpen(false)} />
      )}
      {managing && (
        <ApiManageModal
          collections={collections}
          environments={environments}
          onReload={reloadLists}
          onClose={() => setManaging(false)}
        />
      )}
    </div>
  )
}
