import { HOOK_EVENTS, HOOK_MATCHERS, type HookEntry } from '@shared/claude-settings'
import type { HookScript } from '@shared/git-claude'
import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { btnSecondary, field, iconBtnDanger } from '../../components/ui'

const TOOL_EVENTS = new Set(['PreToolUse', 'PostToolUse', 'SessionStart', 'PreCompact', 'Notification'])

/** Elenco degli hook (evento, matcher, comando) con scelta rapida degli script delle cartelle hooks. */
export function HooksEditor({
  scopeId,
  hooks,
  onChange,
}: {
  scopeId: string
  hooks: HookEntry[]
  onChange: (hooks: HookEntry[]) => void
}) {
  const [scripts, setScripts] = useState<HookScript[]>([])
  useEffect(() => {
    window.desktop.git.claude
      .hookScripts(scopeId)
      .then(setScripts)
      .catch(() => setScripts([]))
  }, [scopeId])
  const edit = (i: number, patch: Partial<HookEntry>) =>
    onChange(hooks.map((h, j) => (j === i ? { ...h, ...patch } : h)))

  return (
    <div className="flex flex-col gap-2">
      <datalist id="claude-hook-matchers">
        {HOOK_MATCHERS.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      {hooks.length === 0 && <p className="text-slate-500 text-xs">Nessun hook semplice in questo file.</p>}
      <ul className="flex flex-col gap-2">
        {hooks.map((h, i) => {
          const info = HOOK_EVENTS.find((e) => e.id === h.event)
          return (
            <li key={i} className="flex flex-col gap-2 border border-slate-800 p-2">
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex min-w-44 flex-1 flex-col gap-1 text-xs">
                  Quando
                  <select
                    className={field}
                    value={h.event}
                    onChange={(e) => edit(i, { event: e.target.value })}
                  >
                    {!info && <option value={h.event}>{h.event}</option>}
                    {HOOK_EVENTS.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.label} ({e.id})
                      </option>
                    ))}
                  </select>
                </label>
                {TOOL_EVENTS.has(h.event) && (
                  <label className="flex w-48 flex-col gap-1 text-xs">
                    Su (matcher, vuoto = tutti)
                    <input
                      className={`${field} font-mono text-xs`}
                      list="claude-hook-matchers"
                      value={h.matcher}
                      placeholder="Edit|Write|MultiEdit"
                      onChange={(e) => edit(i, { matcher: e.target.value })}
                    />
                  </label>
                )}
                <button
                  type="button"
                  className={iconBtnDanger}
                  aria-label="Togli l'hook"
                  title="Togli l'hook"
                  onClick={() => onChange(hooks.filter((_, j) => j !== i))}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex min-w-60 flex-[3] flex-col gap-1 text-xs">
                  Comando
                  <input
                    className={`${field} font-mono text-xs`}
                    value={h.command}
                    placeholder='node "C:/Users/me/.claude/hooks/formatFile.mjs"'
                    onChange={(e) => edit(i, { command: e.target.value })}
                  />
                </label>
                {scripts.length > 0 && (
                  <label className="flex min-w-44 flex-1 flex-col gap-1 text-xs">
                    Usa uno script
                    <select
                      className={field}
                      value=""
                      onChange={(e) => e.target.value && edit(i, { command: e.target.value })}
                    >
                      <option value="">Scegli…</option>
                      {scripts.map((s) => (
                        <option key={`${s.place}-${s.name}`} value={s.command}>
                          {s.place === 'user' ? '~/.claude/hooks/' : '.claude/hooks/'}
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {info?.help && <p className="text-slate-500 text-xs">{info.help}</p>}
            </li>
          )
        })}
      </ul>
      <div>
        <button
          type="button"
          className={btnSecondary}
          onClick={() =>
            onChange([
              ...hooks,
              {
                event: 'PostToolUse',
                matcher: 'Edit|Write|MultiEdit',
                command: scripts[0]?.command ?? '',
              },
            ])
          }
        >
          <Plus size={14} /> Aggiungi hook
        </button>
      </div>
    </div>
  )
}
