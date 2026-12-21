import {
  AWS_CRON_FIELDS,
  base64Decode,
  base64Encode,
  CASES,
  convertCase,
  dateToTimestamp,
  decodeJwt,
  describeAwsSchedule,
  digestHex,
  generatePassword,
  jsonTransform,
  lineDiff,
  nextAwsRuns,
  parseAwsSchedule,
  parseColor,
  parseQuery,
  regexMatches,
  timestampToDate,
  urlDecode,
} from '@shared/devtools'
import { countWords, generateText, LOREM_LIMITS, type LoremLanguage, type LoremUnit } from '@shared/lorem'
import { AWS_FIELD_HELP, AWS_GUIDE, REGEX_FLAGS, REGEX_GUIDE } from '@shared/tools-ai'
import {
  type Issue,
  SQL_DIALECTS,
  type SqlDialect,
  type Validation,
  validateHtml,
  validateSql,
  validateXml,
  validateYaml,
} from '@shared/validators'
import { useAtom } from 'jotai'
import {
  ArrowLeftRight,
  Binary,
  Braces,
  CalendarClock,
  ClipboardList,
  Clock,
  Container,
  Copy,
  Database,
  Diff,
  Download,
  Fingerprint,
  Globe,
  Hash,
  Hexagon,
  KeyRound,
  Link2,
  Music,
  Network,
  Palette,
  Pilcrow,
  Pipette,
  Presentation,
  QrCode,
  Regex,
  ShieldCheck,
  Smartphone,
  Sparkles,
  SquareTerminal,
  Type,
} from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { JsonTree } from '../../components/JsonTree'
import {
  btnSecondary,
  chip,
  diffTone,
  field,
  navItem,
  PageHeader,
  SectionTitle,
  useToast,
} from '../../components/ui'
import { pendingToolAtom } from '../../store/atoms'
import { ApiView } from '../api/ApiView'
import { CodeView } from '../code/CodeView'
import { PresentationsView } from '../presentations/PresentationsView'
import { PromptsView } from '../prompts/PromptsView'
import { SqlView } from '../sql/SqlView'
import { Base64FileTool } from './Base64FileTool'
import { ClipboardHistoryTool } from './ClipboardHistoryTool'
import { DockerTool } from './DockerTool'
import { FormatConvertTool } from './FormatConvertTool'
import { JsonInput } from './JsonInput'
import { JsonSearch, JsonSql } from './JsonQueryTool'
import { MusicTool } from './MusicTool'
import { NodeTool } from './NodeTool'
import { PortsTool } from './PortsTool'
import { QrTool } from './QrTool'
import { RemoteTool } from './RemoteTool'
import { AiAssist, GuideBox } from './ToolHelp'

const mono = `${field} font-mono`

function CopyButton({ text, label = 'Copia' }: { text: string; label?: string }) {
  const toast = useToast()
  return (
    <button
      type="button"
      className={btnSecondary}
      disabled={!text}
      onClick={() =>
        void navigator.clipboard
          .writeText(text)
          .then(() => toast('success', 'Copiato negli appunti.'))
          .catch(() => toast('error', 'Copia non riuscita.'))
      }
    >
      <Copy size={14} /> {label}
    </button>
  )
}

function Area({
  label,
  value,
  onChange,
  readOnly = false,
  rows = 9,
  placeholder,
}: {
  label: string
  value: string
  onChange?: (v: string) => void
  readOnly?: boolean
  rows?: number
  placeholder?: string
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="font-medium text-slate-400 text-xs">{label}</span>
        {readOnly && <CopyButton text={value} />}
      </div>
      <textarea
        aria-label={label}
        className={`${mono} resize-y`}
        rows={rows}
        value={value}
        readOnly={readOnly}
        placeholder={placeholder}
        onChange={(e) => onChange?.(e.target.value)}
        spellCheck={false}
      />
    </div>
  )
}

const ErrorBox = ({ message }: { message: string }) => (
  <p role="alert" className="border-red-500 border-l-2 bg-red-950/30 px-3 py-2 text-red-200 text-sm">
    {message}
  </p>
)

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { id: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={chip(value === o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ───────────── Strumenti ───────────── */

/** Oltre questa lunghezza il risultato non va in una casella di testo: blocca l'interfaccia. */
const JSON_SHOW_MAX = 1_000_000

function downloadJson(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'risultato.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function JsonTool() {
  // Il testo arriva dalla casella già «assestato»: subito se piccolo, dopo una pausa se grande.
  const [source, setSource] = useState('')
  const [pending, setPending] = useState(false)
  const [mode, setMode] = useState<'tree' | 'format' | 'minify' | 'sort' | 'search' | 'sql'>('tree')
  const viewOnly = mode === 'tree' || mode === 'search' || mode === 'sql'
  const out = useMemo(
    () => (!viewOnly && source.trim() ? jsonTransform(source, mode) : null),
    [source, mode, viewOnly],
  )
  // un solo JSON.parse per albero, ricerca e SQL
  const parsed = useMemo((): { value: unknown } | { error: string } | undefined => {
    if (!viewOnly || !source.trim()) return undefined
    try {
      return { value: JSON.parse(source) as unknown }
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) }
    }
  }, [viewOnly, source])
  const error = out && !out.ok ? out.error : parsed && 'error' in parsed ? parsed.error : null
  const value = parsed && 'value' in parsed ? parsed : null
  return (
    <div className="space-y-3">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { id: 'tree', label: 'Albero' },
          { id: 'format', label: 'Formatta' },
          { id: 'minify', label: 'Minifica' },
          { id: 'sort', label: 'Ordina chiavi' },
          { id: 'search', label: 'Cerca' },
          { id: 'sql', label: 'Query SQL' },
        ]}
      />
      <JsonInput onText={setSource} onPending={setPending} />
      {pending && <p className="text-slate-500 text-xs">Analisi del JSON…</p>}
      {!pending && error && <ErrorBox message={`JSON non valido: ${error}`} />}
      {!pending && value && mode === 'tree' && <JsonTree value={value.value} />}
      {!pending && value && mode === 'search' && <JsonSearch value={value.value} />}
      {!pending && value && mode === 'sql' && <JsonSql text={source} value={value.value} />}
      {!pending && out?.ok && out.value.length <= JSON_SHOW_MAX && (
        <Area label="Risultato" value={out.value} readOnly />
      )}
      {!pending && out?.ok && out.value.length > JSON_SHOW_MAX && (
        <div className="space-y-2 border border-slate-800 bg-panel p-3">
          <p className="text-slate-300 text-sm">
            Risultato di {(out.value.length / 1_000_000).toFixed(1)} milioni di caratteri: troppo grande da
            mostrare senza rallentare l'app. Copialo o scaricalo.
          </p>
          <div className="flex gap-2">
            <CopyButton text={out.value} />
            <button type="button" className={btnSecondary} onClick={() => downloadJson(out.value)}>
              <Download size={14} /> Scarica
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Base64Tool() {
  const [text, setText] = useState('')
  const [mode, setMode] = useState<'encode' | 'decode' | 'file'>('encode')
  const [urlSafe, setUrlSafe] = useState(false)
  const out = useMemo(() => {
    if (!text || mode === 'file') return null
    return mode === 'encode'
      ? ({ ok: true, value: base64Encode(text, urlSafe) } as const)
      : base64Decode(text)
  }, [text, mode, urlSafe])
  return (
    <div className="space-y-3">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { id: 'encode', label: 'Codifica' },
          { id: 'decode', label: 'Decodifica' },
          { id: 'file', label: 'File' },
        ]}
      />
      {mode === 'file' && <Base64FileTool />}
      {mode === 'encode' && (
        <label className="flex items-center gap-2 text-slate-300 text-sm">
          <Checkbox checked={urlSafe} onChange={(v) => setUrlSafe(v)} />
          Variante URL-safe (senza padding)
        </label>
      )}
      {mode !== 'file' && (
        <Area label="Testo" value={text} onChange={setText} placeholder="Scrivi o incolla qui…" />
      )}
      {out && !out.ok && <ErrorBox message={out.error} />}
      {out?.ok && <Area label="Risultato" value={out.value} readOnly />}
    </div>
  )
}

function UrlTool() {
  const [text, setText] = useState('')
  const [mode, setMode] = useState<'encode' | 'decode' | 'query'>('encode')
  const out = useMemo(() => {
    if (!text) return null
    if (mode === 'encode') return { ok: true, value: encodeURIComponent(text) } as const
    if (mode === 'decode') return urlDecode(text)
    return null
  }, [text, mode])
  const query = useMemo(() => (mode === 'query' && text ? parseQuery(text) : null), [mode, text])
  return (
    <div className="space-y-3">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { id: 'encode', label: 'Codifica' },
          { id: 'decode', label: 'Decodifica' },
          { id: 'query', label: 'Parametri query' },
        ]}
      />
      <Area
        label={mode === 'query' ? 'URL' : 'Testo'}
        value={text}
        onChange={setText}
        rows={5}
        placeholder={
          mode === 'query' ? 'https://esempio.it/api?id=42&filtro=attivi' : 'Scrivi o incolla qui…'
        }
      />
      {out && !out.ok && <ErrorBox message={out.error} />}
      {out?.ok && <Area label="Risultato" value={out.value} readOnly rows={5} />}
      {query && !query.ok && <ErrorBox message="URL non valido." />}
      {query?.ok && (
        <table className="w-full border border-slate-800 text-sm">
          <tbody>
            {query.value.length === 0 && (
              <tr>
                <td className="p-2 text-slate-500">Nessun parametro.</td>
              </tr>
            )}
            {query.value.map((p, i) => (
              <tr key={`${p.key}-${i}`} className="border-slate-800 border-t">
                <td className="p-2 font-mono text-emerald-300">{p.key}</td>
                <td className="p-2 font-mono">{p.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function JwtTool() {
  const [token, setToken] = useState('')
  const out = useMemo(() => (token.trim() ? decodeJwt(token) : null), [token])
  return (
    <div className="space-y-3">
      <Area
        label="Token JWT"
        value={token}
        onChange={setToken}
        rows={5}
        placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9…"
      />
      <p className="text-slate-500 text-xs">Decodifica locale: la firma non viene verificata.</p>
      {out && !out.ok && <ErrorBox message={out.error} />}
      {out?.ok && (
        <>
          <Area label="Header" value={JSON.stringify(out.value.header, null, 2)} readOnly rows={4} />
          <Area label="Payload" value={JSON.stringify(out.value.payload, null, 2)} readOnly rows={8} />
          {out.value.dates.length > 0 && (
            <ul className="space-y-1 text-sm">
              {out.value.dates.map((d) => (
                <li key={d.claim}>
                  <span className="font-mono text-emerald-300">{d.claim}</span> · {d.iso}
                  {d.expired !== undefined && (
                    <span className={d.expired ? 'ml-2 text-red-300' : 'ml-2 text-emerald-300'}>
                      {d.expired ? 'scaduto' : 'valido'}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

function TimestampTool() {
  const [epoch, setEpoch] = useState(() => String(Math.floor(Date.now() / 1000)))
  const [date, setDate] = useState(() => new Date().toISOString())
  const fromEpoch = useMemo(() => timestampToDate(epoch), [epoch])
  const fromDate = useMemo(() => dateToTimestamp(date), [date])
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        <h3 className="font-medium text-sm">Timestamp → data</h3>
        <input
          className={mono}
          aria-label="Timestamp"
          value={epoch}
          onChange={(e) => setEpoch(e.target.value)}
          placeholder="es. 1796254933 (secondi) o 1796254933000 (millisecondi)"
        />
        <button
          type="button"
          className={btnSecondary}
          onClick={() => setEpoch(String(Math.floor(Date.now() / 1000)))}
        >
          <Clock size={14} /> Adesso
        </button>
        {fromEpoch.ok ? (
          <ul className="space-y-1 text-sm">
            <li>
              ISO (UTC): <span className="font-mono">{fromEpoch.value.iso}</span>
            </li>
            <li>
              Locale: <span className="font-mono">{fromEpoch.value.local}</span>
            </li>
            <li className="text-slate-500 text-xs">
              Interpretato come {fromEpoch.value.unit === 's' ? 'secondi' : 'millisecondi'}.
            </li>
          </ul>
        ) : (
          epoch.trim() && <ErrorBox message={fromEpoch.error} />
        )}
      </div>
      <div className="space-y-3">
        <h3 className="font-medium text-sm">Data → timestamp</h3>
        <input
          className={mono}
          aria-label="Data"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          placeholder="es. 2026-12-03T10:30:00Z oppure 2026-12-03 10:30"
        />
        {fromDate.ok ? (
          <ul className="space-y-1 text-sm">
            <li>
              Secondi: <span className="font-mono">{fromDate.value.seconds}</span>
            </li>
            <li>
              Millisecondi: <span className="font-mono">{fromDate.value.milliseconds}</span>
            </li>
          </ul>
        ) : (
          date.trim() && <ErrorBox message={fromDate.error} />
        )}
      </div>
    </div>
  )
}

function UuidTool() {
  const [count, setCount] = useState(5)
  const [uuids, setUuids] = useState<string[]>(() => [crypto.randomUUID()])
  const [length, setLength] = useState(20)
  const [sets, setSets] = useState({
    lower: true,
    upper: true,
    digits: true,
    symbols: false,
  })
  const [password, setPassword] = useState('')
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        <h3 className="font-medium text-sm">UUID v4</h3>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={50}
            className={`${field} max-w-24`}
            aria-label="Quanti UUID"
            placeholder="es. 5"
            value={count}
            onChange={(e) => setCount(Math.min(50, Math.max(1, Number(e.target.value) || 1)))}
          />
          <button
            type="button"
            className={btnSecondary}
            onClick={() => setUuids(Array.from({ length: count }, () => crypto.randomUUID()))}
          >
            Genera
          </button>
        </div>
        <Area label="UUID" value={uuids.join('\n')} readOnly rows={Math.min(10, uuids.length + 1)} />
      </div>
      <div className="space-y-3">
        <h3 className="font-medium text-sm">Password casuale</h3>
        <input
          type="number"
          min={4}
          max={128}
          className={`${field} max-w-24`}
          aria-label="Lunghezza password"
          placeholder="es. 20"
          value={length}
          onChange={(e) => setLength(Math.min(128, Math.max(4, Number(e.target.value) || 4)))}
        />
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-300 text-sm">
          {(
            [
              ['lower', 'minuscole'],
              ['upper', 'MAIUSCOLE'],
              ['digits', 'numeri'],
              ['symbols', 'simboli'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-1.5">
              <Checkbox checked={sets[key]} onChange={(v) => setSets({ ...sets, [key]: v })} />
              {label}
            </label>
          ))}
        </div>
        <button
          type="button"
          className={btnSecondary}
          onClick={() => setPassword(generatePassword(length, sets))}
        >
          <KeyRound size={14} /> Genera password
        </button>
        <Area label="Password" value={password} readOnly rows={2} />
      </div>
    </div>
  )
}

const HASHES = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const

function HashTool() {
  const [text, setText] = useState('')
  const [hashes, setHashes] = useState<Record<string, string>>({})
  useEffect(() => {
    let cancelled = false
    void Promise.all(HASHES.map(async (a) => [a, await digestHex(text, a)] as const)).then((pairs) => {
      if (!cancelled) setHashes(Object.fromEntries(pairs))
    })
    return () => {
      cancelled = true
    }
  }, [text])
  return (
    <div className="space-y-3">
      <Area label="Testo" value={text} onChange={setText} rows={5} placeholder="Scrivi o incolla qui…" />
      <div className="space-y-2">
        {HASHES.map((a) => (
          <div key={a}>
            <div className="mb-1 flex items-center justify-between">
              <span className="font-medium text-slate-400 text-xs">{a}</span>
              <CopyButton text={hashes[a] ?? ''} />
            </div>
            <p className="break-all border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs">
              {hashes[a] ?? '…'}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

function RegexTool() {
  const [pattern, setPattern] = useState('')
  const [flags, setFlags] = useState('g')
  const [text, setText] = useState('')
  const out = useMemo(() => regexMatches(pattern, flags, text), [pattern, flags, text])
  return (
    <div className="space-y-3">
      <AiAssist
        kind="regex"
        placeholder="es. email aziendali che finiscono con .it"
        onResult={(r) => {
          setPattern(r.value)
          setFlags(r.flags)
        }}
      />
      <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
        <input
          className={mono}
          aria-label="Espressione regolare"
          placeholder="es. (\d{4})-(\d{2})-(\d{2})"
          value={pattern}
          onChange={(e) => setPattern(e.target.value)}
        />
        <input
          className={mono}
          aria-label="Flag"
          placeholder="es. gi"
          value={flags}
          onChange={(e) => setFlags(e.target.value.replace(/[^dgimsuvy]/g, ''))}
        />
      </div>
      <GuideBox title="Guida: cosa si può scrivere nell'espressione" rows={REGEX_GUIDE} />
      <GuideBox title="Guida: i flag (g, i, m…)" rows={REGEX_FLAGS} />
      <Area
        label="Testo da analizzare"
        value={text}
        onChange={setText}
        rows={7}
        placeholder="Incolla il testo…"
      />
      {!out.ok && <ErrorBox message={out.error} />}
      {out.ok && pattern && (
        <div className="space-y-2">
          <p className="text-slate-400 text-sm">
            {out.value.length} {out.value.length === 1 ? 'corrispondenza' : 'corrispondenze'}
          </p>
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {out.value.map((m, i) => (
              <li key={`${m.index}-${i}`} className="border border-slate-800 px-3 py-1.5 font-mono text-xs">
                <span className="text-slate-500">@{m.index}</span>{' '}
                <span className="text-emerald-300">{m.text}</span>
                {m.groups.length > 0 && (
                  <span className="ml-2 text-slate-400">
                    {m.groups.map((g, gi) => `$${gi + 1}=${g}`).join(' · ')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function ColorTool() {
  const toast = useToast()
  const [input, setInput] = useState('#10b981')
  const [recent, setRecent] = useState<string[]>([])
  const [pickError, setPickError] = useState('')
  const color = useMemo(() => parseColor(input), [input])
  /** Contagocce a tutto schermo: il HEX scelto va nel campo e negli appunti. Esc o clic destro annullano. */
  const pickFromScreen = async () => {
    setPickError('')
    try {
      const hex = await window.desktop.colorPicker.pick()
      if (!hex) return // annullato
      setInput(hex)
      setRecent((list) => [hex, ...list.filter((c) => c !== hex)].slice(0, 12))
      await navigator.clipboard.writeText(hex).catch(() => undefined)
      toast('success', `Colore ${hex} prelevato e copiato negli appunti.`)
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e)
      // Il preload non aggiornato (app non riavviata dopo l'aggiornamento) e gli errori del main hanno cause diverse.
      const detail = /reading 'pick'|colorPicker/.test(raw)
        ? "riavvia l'app per attivare il nuovo contagocce."
        : raw.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
      setPickError(`Prelievo del colore non riuscito: ${detail}`)
    }
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btnSecondary} onClick={() => void pickFromScreen()}>
          <Pipette size={14} /> Preleva dallo schermo
        </button>
        {recent.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Colori prelevati">
            {recent.map((c) => (
              <button
                key={c}
                type="button"
                title={c}
                aria-label={`Usa ${c}`}
                onClick={() => setInput(c)}
                className="h-6 w-6 border border-slate-600"
                style={{ background: c }}
              />
            ))}
          </div>
        )}
      </div>
      {pickError && <ErrorBox message={pickError} />}
      <div className="flex items-center gap-3">
        <input
          className={`${mono} max-w-sm`}
          aria-label="Colore"
          placeholder="es. #10b981, rgb(16, 185, 129) o hsl(160, 84%, 39%)"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <input
          type="color"
          aria-label="Selettore colore"
          className="h-10 w-12 border border-slate-700 bg-transparent"
          value={color.ok ? color.value.hex : '#000000'}
          onChange={(e) => setInput(e.target.value)}
        />
      </div>
      {!color.ok && input.trim() && <ErrorBox message={color.error} />}
      {color.ok && (
        <div className="flex flex-wrap items-center gap-4">
          <div className="h-20 w-32 border border-slate-700" style={{ background: color.value.hex }} />
          <ul className="space-y-1.5">
            {[color.value.hex, color.value.rgb, color.value.hsl].map((v) => (
              <li key={v} className="flex items-center gap-2">
                <span className="w-52 font-mono text-sm">{v}</span>
                <CopyButton text={v} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function CaseTool() {
  const [text, setText] = useState('')
  const [style, setStyle] = useState<keyof typeof CASES>('camelCase')
  const out = useMemo(() => convertCase(text, style), [text, style])
  return (
    <div className="space-y-3">
      <Segmented
        value={style}
        onChange={setStyle}
        options={(Object.keys(CASES) as (keyof typeof CASES)[]).map((id) => ({
          id,
          label: id,
        }))}
      />
      <Area label="Testo" value={text} onChange={setText} rows={5} placeholder="es. nome utente completo" />
      <Area label="Risultato" value={out} readOnly rows={5} />
    </div>
  )
}

function DiffTool() {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const lines = useMemo(() => (a || b ? lineDiff(a, b) : []), [a, b])
  const changes = lines.filter((l) => l.type !== 'same').length
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-2">
        <Area label="Testo originale" value={a} onChange={setA} rows={8} placeholder="Versione precedente…" />
        <Area label="Testo modificato" value={b} onChange={setB} rows={8} placeholder="Versione nuova…" />
      </div>
      {lines.length > 0 && (
        <>
          <p className="text-slate-400 text-sm">
            {changes === 0 ? 'I due testi sono identici.' : `${changes} righe diverse.`}
          </p>
          <pre className="max-h-96 overflow-auto border border-slate-800 bg-slate-950 p-3 font-mono text-xs">
            {lines.map((l, i) => (
              <div
                key={`${i}-${l.type}`}
                className={
                  l.type === 'add' ? diffTone.add : l.type === 'del' ? diffTone.del : 'text-slate-400'
                }
              >
                {l.type === 'add' ? '+ ' : l.type === 'del' ? '− ' : '  '}
                {l.text}
              </div>
            ))}
          </pre>
        </>
      )}
    </div>
  )
}

const AWS_PRESETS = [
  ['Ogni 5 minuti', 'rate(5 minutes)'],
  ['Ogni ora', 'rate(1 hour)'],
  ['Ogni giorno alle 08:00 UTC', 'cron(0 8 * * ? *)'],
  ['Lun-Ven alle 07:30 UTC', 'cron(30 7 ? * MON-FRI *)'],
  ['Primo del mese alle 00:00', 'cron(0 0 1 * ? *)'],
  ['Ultimo giorno del mese', 'cron(0 12 L * ? *)'],
  ['Primo lunedì del mese', 'cron(0 9 ? * 2#1 *)'],
  ['Ogni 15 minuti in orario di lavoro', 'cron(0/15 8-17 ? * MON-FRI *)'],
] as const

function AwsScheduleTool() {
  const [expr, setExpr] = useState('cron(0 8 * * ? *)')
  const schedule = useMemo(() => parseAwsSchedule(expr), [expr])
  const info = useMemo(() => (schedule.ok ? describeAwsSchedule(schedule.value) : null), [schedule])
  const runs = useMemo(() => (schedule.ok ? nextAwsRuns(schedule.value, new Date(), 10) : []), [schedule])
  const fields = schedule.ok && schedule.value.kind === 'cron' ? schedule.value.fields : null
  const setField = (index: number, value: string) => {
    const next = [...(fields ?? ['0', '8', '*', '*', '?', '*'])]
    next[index] = value.trim() || '*'
    setExpr(`cron(${next.join(' ')})`)
  }
  return (
    <div className="space-y-4">
      <AiAssist
        kind="aws"
        placeholder="es. ogni giorno feriale alle 9 ora italiana"
        onResult={(r) => setExpr(r.value)}
      />
      <div className="flex flex-wrap gap-1.5">
        {AWS_PRESETS.map(([label, value]) => (
          <button key={value} type="button" className={chip(false, true)} onClick={() => setExpr(value)}>
            {label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input
          className={mono}
          aria-label="Espressione AWS"
          placeholder="es. cron(0 8 * * ? *), rate(5 minutes) o at(2026-12-31T23:00:00)"
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          spellCheck={false}
        />
        <CopyButton text={expr} />
      </div>
      {fields && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
          {AWS_CRON_FIELDS.map((label, i) => (
            <label key={label} className="block font-medium text-slate-400 text-xs">
              {label}
              <input
                className={`${mono} mt-1`}
                aria-label={label}
                placeholder={['0', '8', '*', '*', '?', '*'][i]}
                value={fields[i]}
                onChange={(e) => setField(i, e.target.value)}
                spellCheck={false}
              />
              <span className="mt-1 block font-mono font-normal text-[11px] text-slate-500">
                {AWS_FIELD_HELP[i]}
              </span>
            </label>
          ))}
        </div>
      )}
      <GuideBox title="Guida: simboli e formati di AWS" rows={AWS_GUIDE} />
      {!schedule.ok && expr.trim() && <ErrorBox message={schedule.error} />}
      {info && (
        <div className="space-y-2">
          <p className="border-emerald-400 border-l-2 bg-emerald-950/20 px-3 py-2 text-sm">{info.summary}</p>
          {info.details.length > 0 && (
            <ul className="space-y-0.5 text-slate-400 text-xs">
              {info.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
          <p className="text-slate-500 text-xs">
            AWS interpreta sempre gli orari in UTC: sotto trovi anche l'ora locale del tuo computer.
            {schedule.ok &&
              schedule.value.kind === 'rate' &&
              ' Per rate() le prossime esecuzioni partono da adesso: in AWS contano dalla creazione della regola.'}
          </p>
        </div>
      )}
      {runs.length > 0 && (
        <table aria-label="Prossime esecuzioni" className="w-full border border-slate-800 text-sm">
          <thead className="text-left text-slate-400 text-xs">
            <tr>
              <th className="p-2">#</th>
              <th className="p-2">UTC</th>
              <th className="p-2">Ora locale</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((run, i) => (
              <tr key={run.toISOString()} className="border-slate-800 border-t font-mono text-xs">
                <td className="p-2 text-slate-500">{i + 1}</td>
                <td className="p-2">{run.toISOString().replace('T', ' ').slice(0, 16)}</td>
                <td className="p-2">
                  {run.toLocaleString('it-IT', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {info && runs.length === 0 && schedule.ok && (
        <p className="text-slate-500 text-sm">Nessuna esecuzione futura per questa schedulazione.</p>
      )}
    </div>
  )
}

type ValidatorKind = 'yaml' | 'xml' | 'html' | 'sql'

const VALIDATOR_SAMPLE: Record<ValidatorKind, string> = {
  yaml: 'nome: Dev Hub\nversione: 1\nlista:\n  - uno\n  - due',
  xml: '<?xml version="1.0"?>\n<radice>\n  <voce id="1">testo</voce>\n</radice>',
  html: '<!DOCTYPE html>\n<html>\n<head><title>Prova</title></head>\n<body><p>Ciao</p></body>\n</html>',
  sql: 'SELECT id, nome FROM utenti WHERE attivo = 1 ORDER BY nome;',
}

function IssueList({ issues }: { issues: Issue[] }) {
  return (
    <ul aria-label="Problemi trovati" className="space-y-1.5">
      {issues.map((i, n) => (
        <li
          key={n}
          role={i.severity === 'error' ? 'alert' : undefined}
          className={`border-l-2 px-3 py-1.5 text-sm ${
            i.severity === 'error'
              ? 'border-red-500 bg-red-950/30 text-red-200'
              : 'border-amber-500 bg-amber-950/20 text-amber-200'
          }`}
        >
          <span className="mr-2 font-mono text-xs opacity-80">
            {i.line ? `riga ${i.line}${i.column ? `:${i.column}` : ''}` : '—'}
          </span>
          {i.severity === 'warning' && <span className="mr-1 font-medium">Avviso:</span>}
          {i.message}
        </li>
      ))}
    </ul>
  )
}

function ValidatorTool() {
  const [kind, setKind] = useState<ValidatorKind>('yaml')
  const [dialect, setDialect] = useState<SqlDialect>('mysql')
  const [text, setText] = useState('')
  const [asyncResult, setAsyncResult] = useState<{
    key: string
    v: Validation
  } | null>(null)

  const key = `${kind}|${dialect}|${text}`
  const sync = useMemo<Validation | null>(() => {
    if (!text.trim()) return null
    if (kind === 'yaml') return validateYaml(text)
    if (kind === 'xml') return validateXml(text)
    if (kind === 'html') return validateHtml(text)
    return null
  }, [kind, text])

  useEffect(() => {
    if (kind !== 'sql' || !text.trim()) return
    let alive = true
    const t = setTimeout(() => {
      void validateSql(text, dialect).then((v) => alive && setAsyncResult({ key, v }))
    }, 250)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [kind, dialect, text, key])

  const out = kind === 'sql' ? (asyncResult?.key === key ? asyncResult.v : null) : sync
  const checking = kind === 'sql' && !!text.trim() && !out

  return (
    <div className="space-y-3">
      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { id: 'yaml', label: 'YAML' },
          { id: 'xml', label: 'XML' },
          { id: 'html', label: 'HTML' },
          { id: 'sql', label: 'SQL' },
        ]}
      />
      {kind === 'sql' && (
        <Segmented
          value={dialect}
          onChange={setDialect}
          options={SQL_DIALECTS.map((d) => ({ id: d.id, label: d.label }))}
        />
      )}
      <div>
        <Area
          label={kind.toUpperCase()}
          value={text}
          onChange={setText}
          rows={12}
          placeholder={VALIDATOR_SAMPLE[kind]}
        />
        <button
          type="button"
          className="mt-1 text-emerald-400 text-xs hover:underline"
          onClick={() => setText(VALIDATOR_SAMPLE[kind])}
        >
          Inserisci un esempio
        </button>
      </div>
      {checking && (
        <p role="status" className="text-slate-400 text-sm">
          Controllo in corso…
        </p>
      )}
      {out && (
        <p
          role="status"
          className={`border-l-2 px-3 py-2 text-sm ${
            out.valid
              ? 'border-emerald-500 bg-emerald-950/30 text-emerald-200'
              : 'border-red-500 bg-red-950/30 text-red-200'
          }`}
        >
          {out.valid ? `${kind.toUpperCase()} valido` : `${kind.toUpperCase()} non valido`}
          {out.info ? ` · ${out.info}` : ''}
        </p>
      )}
      {out && out.issues.length > 0 && <IssueList issues={out.issues} />}
      {out?.formatted !== undefined && (
        <Area label="Versione formattata" value={out.formatted} readOnly rows={10} />
      )}
    </div>
  )
}

function LoremTool() {
  const [unit, setUnit] = useState<LoremUnit>('paragraphs')
  const [count, setCount] = useState(3)
  const [language, setLanguage] = useState<LoremLanguage>('latin')
  const [classic, setClassic] = useState(true)
  const [format, setFormat] = useState<'text' | 'html'>('text')
  const [version, setVersion] = useState(0)
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` forza una nuova generazione con gli stessi parametri
  const text = useMemo(
    () =>
      generateText({
        unit,
        count,
        language,
        classicStart: classic,
        format: unit === 'paragraphs' ? format : 'text',
      }),
    [unit, count, language, classic, format, version],
  )
  const max = LOREM_LIMITS[unit]
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <p className="mb-1.5 font-medium text-slate-400 text-xs">Cosa generare</p>
          <Segmented
            value={unit}
            onChange={(u) => {
              setUnit(u)
              setCount((c) => Math.min(c, LOREM_LIMITS[u]))
            }}
            options={[
              { id: 'words', label: 'Parole' },
              { id: 'sentences', label: 'Frasi' },
              { id: 'paragraphs', label: 'Paragrafi' },
            ]}
          />
        </div>
        <label className="block font-medium text-slate-400 text-xs">
          Quantità (1-{max})
          <input
            type="number"
            min={1}
            max={max}
            aria-label="Quantità"
            className={`${field} mt-1.5 block w-28 font-normal`}
            value={count}
            onChange={(e) => setCount(Math.min(max, Math.max(1, Math.floor(Number(e.target.value)) || 1)))}
          />
        </label>
        <div>
          <p className="mb-1.5 font-medium text-slate-400 text-xs">Lingua</p>
          <Segmented
            value={language}
            onChange={setLanguage}
            options={[
              { id: 'latin', label: 'Latino (Lorem ipsum)' },
              { id: 'italian', label: 'Italiano' },
            ]}
          />
        </div>
        {unit === 'paragraphs' && (
          <div>
            <p className="mb-1.5 font-medium text-slate-400 text-xs">Formato</p>
            <Segmented
              value={format}
              onChange={setFormat}
              options={[
                { id: 'text', label: 'Testo' },
                { id: 'html', label: 'HTML <p>' },
              ]}
            />
          </div>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={classic} onChange={(v) => setClassic(v)} />
        {language === 'latin' ? 'Comincia con «Lorem ipsum dolor sit amet…»' : "Comincia con l'incipit fisso"}
      </label>
      <div className="flex items-center gap-3">
        <button type="button" className={btnSecondary} onClick={() => setVersion((v) => v + 1)}>
          Genera di nuovo
        </button>
        <span className="text-slate-500 text-sm" role="status">
          {countWords(text)} parole · {text.length} caratteri
        </span>
      </div>
      <Area label="Testo generato" value={text} readOnly rows={14} />
    </div>
  )
}

interface ToolItem {
  id: string
  label: string
  icon: typeof Braces
  text: string
  /** Occupa tutto lo spazio disponibile e non promette l'elaborazione locale. */
  fill?: boolean
  /** La sezione ha già il proprio titolo: ToolsView non lo ripete. */
  ownHeader?: boolean
  render: () => ReactNode
}

const TOOLS: ToolItem[] = [
  {
    id: 'json',
    label: 'JSON',
    icon: Braces,
    text: 'Formatta, minifica, ordina le chiavi, valida, cerca un testo e interroga con SQL (risultato in CSV).',
    render: () => <JsonTool />,
  },
  {
    id: 'format-convert',
    label: 'Conversione formati',
    icon: ArrowLeftRight,
    text: 'Converte tra JSON, CSV, YAML e XML, in tutte le combinazioni.',
    render: () => <FormatConvertTool />,
  },
  {
    id: 'base64',
    label: 'Base64',
    icon: Binary,
    text: 'Codifica e decodifica testo UTF-8 e file (immagini, PDF…), in entrambi i sensi.',
    render: () => <Base64Tool />,
  },
  {
    id: 'url',
    label: 'URL',
    icon: Link2,
    text: 'Codifica, decodifica ed elenca i parametri di una query.',
    render: () => <UrlTool />,
  },
  {
    id: 'jwt',
    label: 'JWT',
    icon: Fingerprint,
    text: 'Legge header, payload e scadenza di un token.',
    render: () => <JwtTool />,
  },
  {
    id: 'time',
    label: 'Timestamp',
    icon: Clock,
    text: 'Converte tra timestamp Unix e date.',
    render: () => <TimestampTool />,
  },
  {
    id: 'uuid',
    label: 'UUID e password',
    icon: KeyRound,
    text: 'Genera UUID v4 e password casuali.',
    render: () => <UuidTool />,
  },
  {
    id: 'hash',
    label: 'Hash',
    icon: Hash,
    text: 'SHA-1, SHA-256, SHA-384 e SHA-512 di un testo.',
    render: () => <HashTool />,
  },
  {
    id: 'aws',
    label: 'Schedulazione AWS',
    icon: CalendarClock,
    text: 'Prova le espressioni cron, rate e at di EventBridge: spiegazione e prossime esecuzioni.',
    render: () => <AwsScheduleTool />,
  },
  {
    id: 'regex',
    label: 'Regex',
    icon: Regex,
    text: 'Prova un’espressione regolare con gruppi e posizioni.',
    render: () => <RegexTool />,
  },
  {
    id: 'color',
    label: 'Colori',
    icon: Palette,
    text: 'Converte tra HEX, RGB e HSL.',
    render: () => <ColorTool />,
  },
  {
    id: 'case',
    label: 'Maiuscole/stili',
    icon: Type,
    text: 'camelCase, snake_case, kebab-case e altri.',
    render: () => <CaseTool />,
  },
  {
    id: 'diff',
    label: 'Confronto testi',
    icon: Diff,
    text: 'Differenze riga per riga tra due testi.',
    render: () => <DiffTool />,
  },
  {
    id: 'validate',
    label: 'Validatori',
    icon: ShieldCheck,
    text: 'Controlla la sintassi di YAML, XML, HTML e SQL (MySQL, MariaDB, PostgreSQL, SQLite, SQL Server) con riga e colonna degli errori.',
    render: () => <ValidatorTool />,
  },
  {
    id: 'lorem',
    label: 'Generatore di testo',
    icon: Pilcrow,
    text: 'Testo segnaposto: scegli quante parole, frasi o paragrafi.',
    render: () => <LoremTool />,
  },
  {
    id: 'clipboard',
    label: 'Cronologia appunti',
    icon: ClipboardList,
    text: 'Gli appunti copiati su questo computer, cercabili, fissabili e rimettibili con un clic. Resta in locale, senza backup né sincronizzazione.',
    fill: true,
    render: () => <ClipboardHistoryTool />,
  },
  {
    id: 'qr',
    label: 'QR code',
    icon: QrCode,
    text: 'Genera un QR code da un testo, da copiare o scaricare.',
    render: () => <QrTool />,
  },
  {
    id: 'music',
    label: 'Musica',
    icon: Music,
    text: 'Ascolta gli MP3 di una cartella mentre lavori: un brano in loop o l’intera playlist, anche con la finestra chiusa in secondo piano.',
    render: () => <MusicTool />,
  },
  {
    id: 'remote',
    label: 'Accesso remoto',
    icon: Smartphone,
    text: 'Server sulla rete locale per usare Dev Hub e scambiare file dal telefono o da un altro dispositivo.',
    fill: true,
    render: () => <RemoteTool />,
  },
  {
    id: 'node',
    label: 'Node.js',
    icon: Hexagon,
    text: 'Versioni di Node con nvm o fnm (installa, rimuovi, cambia) e installazione di pacchetti npm globali.',
    render: () => <NodeTool />,
  },
  {
    id: 'ports',
    label: 'Porte locali',
    icon: Network,
    text: 'Processi in ascolto su localhost: termina un dev server rimasto appeso.',
    render: () => <PortsTool />,
  },
  {
    id: 'docker',
    label: 'Docker',
    icon: Container,
    text: 'Container, volumi, reti e compose con il solo comando docker.',
    render: () => <DockerTool />,
  },
  {
    id: 'code',
    label: 'Snippets',
    icon: SquareTerminal,
    text: 'Snippet JavaScript eseguibili, con output in diretta e limite di tempo.',
    fill: true,
    ownHeader: true,
    render: () => <CodeView />,
  },
  {
    id: 'prompts',
    label: 'Prompt',
    icon: Sparkles,
    text: 'Libreria di prompt con variabili, controllo e miglioramento AI.',
    fill: true,
    ownHeader: true,
    render: () => <PromptsView />,
  },
  {
    id: 'api',
    label: 'API',
    icon: Globe,
    text: 'Richieste HTTP salvate, collezioni, environment, documentazione e mock server.',
    fill: true,
    ownHeader: true,
    render: () => <ApiView />,
  },
  {
    id: 'sql',
    label: 'SQL',
    icon: Database,
    text: 'Query su SQLite, CSV, PostgreSQL, MySQL e SQL Server.',
    fill: true,
    ownHeader: true,
    render: () => <SqlView />,
  },
  {
    id: 'presentations',
    label: 'Presentazioni',
    icon: Presentation,
    text: 'Presentazioni dai file Markdown della cartella di lavoro: slide, note del relatore, presentatore e commenti del team.',
    fill: true,
    ownHeader: true,
    render: () => <PresentationsView />,
  },
]

/** Strumenti per sviluppatori: tutto avviene in locale, nessun dato lascia il computer. */
export function ToolsView() {
  const [wanted, setWanted] = useAtom(pendingToolAtom)
  const [active, setActive] = useState(wanted ?? TOOLS[0]?.id ?? 'json')
  useEffect(() => {
    if (wanted === null) return
    setActive(wanted)
    setWanted(null)
  }, [wanted, setWanted])
  const tool = TOOLS.find((t) => t.id === active) ?? TOOLS[0]
  return (
    <div className="flex h-full min-h-0 flex-col px-6 py-5">
      <PageHeader title="Strumenti" />
      <div className="grid min-h-0 flex-1 gap-6 pt-4 md:grid-cols-[13rem_1fr]">
        <nav aria-label="Strumenti" className="space-y-1 md:overflow-y-auto overflow-x-hidden">
          {TOOLS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={active === id ? 'page' : undefined}
              onClick={() => setActive(id)}
              className={navItem(active === id)}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </nav>
        {tool && (
          <div
            className={`min-h-0 min-w-0 ${tool.fill ? 'flex flex-col gap-4' : 'space-y-5 overflow-y-auto pr-2'}`}
            key={tool.id}
          >
            {!tool.ownHeader && (
              <div>
                <SectionTitle>{tool.label}</SectionTitle>
                <p className="mt-1 text-slate-400 text-sm">
                  {tool.fill ? tool.text : `${tool.text} Elaborazione locale: nessun dato viene inviato.`}
                </p>
              </div>
            )}
            {tool.render()}
          </div>
        )}
      </div>
    </div>
  )
}
