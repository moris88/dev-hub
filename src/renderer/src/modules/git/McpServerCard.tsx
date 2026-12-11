import {
  MCP_TRANSPORTS,
  type McpServer,
  type McpTransport,
  pairsToLines,
  parsePairs,
} from '@shared/claude-mcp'
import { Trash2 } from 'lucide-react'
import { field, iconBtnDanger } from '../../components/ui'
import { LinesField } from './SettingsForm'

/** Un server MCP: nome, tipo e, secondo il tipo, comando/argomenti/variabili oppure URL/header. */
export function McpServerCard({
  server,
  onChange,
  onRemove,
}: {
  server: McpServer
  onChange: (patch: Partial<McpServer>) => void
  onRemove: () => void
}) {
  const transport = MCP_TRANSPORTS.find((t) => t.id === server.type)
  return (
    <li className="flex flex-col gap-3 border border-slate-800 p-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-40 flex-1 flex-col gap-1 text-xs">
          Nome (come compare in Claude)
          <input
            className={`${field} font-mono text-xs`}
            value={server.name}
            placeholder="github"
            onChange={(e) => onChange({ name: e.target.value })}
          />
        </label>
        <label className="flex min-w-44 flex-1 flex-col gap-1 text-xs">
          Tipo
          <select
            className={field}
            value={server.type}
            onChange={(e) => onChange({ type: e.target.value as McpTransport })}
          >
            {MCP_TRANSPORTS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={iconBtnDanger}
          aria-label={`Togli il server ${server.name}`}
          title="Togli il server"
          onClick={onRemove}
        >
          <Trash2 size={14} />
        </button>
      </div>
      {transport && <p className="text-slate-500 text-xs">{transport.help}</p>}
      {server.type === 'stdio' ? (
        <div className="grid gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs md:col-span-2">
            Comando (il programma da lanciare)
            <input
              className={`${field} font-mono text-xs`}
              value={server.command}
              placeholder="npx"
              onChange={(e) => onChange({ command: e.target.value })}
            />
          </label>
          <LinesField
            label="Argomenti (uno per riga)"
            lines={server.args}
            onLines={(args) => onChange({ args })}
            placeholder={'-y\n@playwright/mcp@latest'}
          />
          <LinesField
            label="Variabili d’ambiente (NOME=valore)"
            lines={pairsToLines(server.env, '=')}
            onLines={(lines) => onChange({ env: parsePairs(lines, '=') })}
            placeholder="API_KEY=${API_KEY}"
          />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs md:col-span-2">
            Indirizzo (URL)
            <input
              className={`${field} font-mono text-xs`}
              value={server.url}
              placeholder="https://mcp.example.com/mcp"
              onChange={(e) => onChange({ url: e.target.value })}
            />
          </label>
          <LinesField
            label="Header (Nome: valore)"
            lines={pairsToLines(server.headers, ':')}
            onLines={(lines) => onChange({ headers: parsePairs(lines, ':') })}
            placeholder="Authorization: Bearer ${TOKEN}"
          />
        </div>
      )}
    </li>
  )
}
