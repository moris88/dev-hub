import {
  emptyServer,
  MCP_PRESETS,
  type McpAiResult,
  type McpServer,
  mcpSecrets,
  mcpToJson,
  parseMcp,
  uniqueServerName,
  validateServers,
} from '@shared/claude-mcp'
import { Plus, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import { btnPrimary, btnSecondary, field, useToast } from '../../components/ui'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'
import { cleanError } from './HistoryTab'
import { McpServerCard } from './McpServerCard'
import { CLAUDE_ENGINE_KEY } from './PermissionsAi'
import { Block } from './SettingsForm'

/** Modulo per .mcp.json: ogni modifica riscrive il JSON, che resta modificabile nella vista JSON. */
export function McpForm({
  text,
  onText,
  repoId,
}: {
  text: string
  onText: (text: string) => void
  repoId: string
}) {
  const parsed = useMemo(() => {
    try {
      return { servers: parseMcp(text), error: '' }
    } catch (e) {
      return {
        servers: null,
        error: e instanceof Error ? e.message : String(e),
      }
    }
  }, [text])
  // i campi a righe si rigenerano quando i server cambiano da fuori (aggiunta, AI)
  const [rev, setRev] = useState(0)

  if (!parsed.servers)
    return (
      <p role="alert" className="text-amber-200 text-sm">
        Il modulo funziona solo con un file valido. {parsed.error} Correggilo nella vista JSON.
      </p>
    )
  const servers = parsed.servers
  const write = (next: McpServer[], regenerate = false) => {
    onText(mcpToJson(next, text))
    if (regenerate) setRev((r) => r + 1)
  }
  const add = (s: McpServer) =>
    write([...servers, { ...s, name: uniqueServerName(s.name || 'server', servers) }], true)
  const problem = validateServers(servers)
  const secrets = mcpSecrets(servers)

  return (
    <div className="flex flex-col gap-4">
      <McpAi
        repoId={repoId}
        current={text}
        onApply={(list) => {
          let next = servers
          for (const s of list) next = [...next.filter((x) => x.name !== s.name), s]
          write(next, true)
        }}
      />
      <Block
        title="Server MCP"
        help="Ogni server aggiunge a Claude degli strumenti (es. leggere le issue, aprire un browser, interrogare un database). Token e password scrivili come ${VARIABILE}: Claude legge il valore dalle variabili del tuo sistema e il file si può committare."
      >
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Aggiungi un server pronto"
            className={`${field} w-auto`}
            value=""
            onChange={(e) => {
              const preset = MCP_PRESETS.find((p) => p.id === e.target.value)
              if (preset) add(structuredClone(preset.server))
            }}
          >
            <option value="">Aggiungi un server pronto…</option>
            {MCP_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} — {p.help}
              </option>
            ))}
          </select>
          <button type="button" className={btnSecondary} onClick={() => add(emptyServer('server'))}>
            <Plus size={14} /> Server vuoto
          </button>
        </div>
        {servers.length === 0 && <p className="text-slate-500 text-xs">Nessun server: aggiungine uno.</p>}
        <ul key={rev} className="flex flex-col gap-3">
          {servers.map((s, i) => (
            <McpServerCard
              key={i}
              server={s}
              onChange={(patch) => write(servers.map((x, j) => (j === i ? { ...x, ...patch } : x)))}
              onRemove={() =>
                write(
                  servers.filter((_, j) => j !== i),
                  true,
                )
              }
            />
          ))}
        </ul>
        {problem && (
          <p role="alert" className="text-amber-200 text-xs">
            {problem}
          </p>
        )}
        {secrets.length > 0 && (
          <p role="alert" className="text-red-300 text-xs">
            {secrets.join(', ')}: sembra un segreto in chiaro e questo file va nel repository. Usa ${'{'}NOME
            {'}'} e imposta la variabile nel sistema.
          </p>
        )}
      </Block>
    </div>
  )
}

/** L'AI propone i server; si aggiungono al modulo solo con «Applica». */
function McpAi({
  repoId,
  current,
  onApply,
}: {
  repoId: string
  current: string
  onApply: (servers: McpServer[]) => void
}) {
  const toast = useToast()
  const [engine, setEngine] = useAiEngineChoice(CLAUDE_ENGINE_KEY)
  const [request, setRequest] = useState('')
  const [busy, setBusy] = useState(false)
  const [out, setOut] = useState<McpAiResult | null>(null)
  const run = async () => {
    setBusy(true)
    try {
      setOut(
        await window.desktop.git.claude.mcpAi(repoId, {
          request,
          current,
          engine,
        }),
      )
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="border border-emerald-500/40 bg-emerald-500/5 p-3">
      <summary className="flex cursor-pointer items-center gap-1.5 font-semibold text-sm">
        <Sparkles size={14} /> Fatti proporre i server dall’AI
      </summary>
      <div className="mt-3 flex flex-col gap-2">
        <p className="text-slate-400 text-xs">
          Partono il tuo testo, i nomi dei server già presenti e nomi di script e dipendenze di package.json.
        </p>
        <textarea
          aria-label="Cosa ti serve"
          className={`${field} min-h-16`}
          placeholder="Es. leggere le issue di GitHub e provare le pagine nel browser."
          value={request}
          onChange={(e) => setRequest(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={btnSecondary}
            disabled={busy || !request.trim()}
            onClick={() => void run()}
          >
            {busy ? 'Propongo…' : 'Proponi'}
          </button>
          <AiEngineSwitch engine={engine} onChange={setEngine} />
        </div>
        {out && (
          <div className="flex flex-col gap-2">
            {out.notes && <p className="text-slate-300 text-xs">{out.notes}</p>}
            <pre className="max-h-60 overflow-auto bg-slate-950 p-2 font-mono text-xs">
              {mcpToJson(out.servers, '')}
            </pre>
            {out.rejected.length > 0 && (
              <p className="text-amber-200 text-xs">Scartati perché non validi: {out.rejected.join(', ')}</p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                className={btnPrimary}
                onClick={() => {
                  onApply(out.servers)
                  setOut(null)
                }}
              >
                Applica al modulo
              </button>
              <button type="button" className={btnSecondary} onClick={() => setOut(null)}>
                Scarta
              </button>
            </div>
            <p className="text-slate-500 text-xs">
              Verifica pacchetti e indirizzi prima di salvare: un server con lo stesso nome viene sostituito.
            </p>
          </div>
        )}
      </div>
    </details>
  )
}
