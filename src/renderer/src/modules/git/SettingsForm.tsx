import {
  DEFAULT_MODES,
  envToLines,
  type SettingsForm as Form,
  formToSettings,
  looksSecret,
  PERMISSION_PRESETS,
  type PermissionList,
  parseEnvLines,
  settingsToForm,
  validateForm,
} from '@shared/claude-settings'
import { useMemo, useState } from 'react'
import { field } from '../../components/ui'

const LISTS: { id: PermissionList; title: string }[] = [
  { id: 'allow', title: 'Consentiti senza chiedere' },
  { id: 'ask', title: 'Da confermare ogni volta' },
  { id: 'deny', title: 'Vietati' },
]

/** Un campo di testo a righe: tiene il testo grezzo mentre scrivi e passa all'esterno solo le righe non vuote. */
function LinesField({
  label,
  lines,
  onLines,
  placeholder,
}: {
  label: string
  lines: string[]
  onLines: (lines: string[]) => void
  placeholder?: string
}) {
  const [raw, setRaw] = useState(lines.join('\n'))
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <textarea
        className={`${field} min-h-16 font-mono text-xs`}
        spellCheck={false}
        placeholder={placeholder}
        value={raw}
        onChange={(e) => {
          setRaw(e.target.value)
          onLines(e.target.value.split('\n'))
        }}
      />
    </label>
  )
}

/** Modulo guidato per settings.json / settings.local.json: ogni modifica riscrive il JSON, che resta modificabile nella vista JSON. */
export function SettingsFormPanel({
  text,
  onText,
  shared,
}: {
  text: string
  onText: (text: string) => void
  /** Vero per settings.json (va nel repository): avvisa sui segreti. */
  shared: boolean
}) {
  const parsed = useMemo(() => {
    try {
      return { form: settingsToForm(text), error: '' }
    } catch (e) {
      return { form: null, error: e instanceof Error ? e.message : String(e) }
    }
  }, [text])

  if (!parsed.form)
    return (
      <p role="alert" className="text-amber-200 text-sm">
        Il modulo funziona solo con un JSON valido. {parsed.error} Correggilo nella vista JSON.
      </p>
    )
  const form = parsed.form
  const set = (patch: Partial<Form>) => onText(formToSettings({ ...form, ...patch }, text))
  const problem = validateForm(form)
  const secrets = shared ? form.env.filter(looksSecret) : []

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Modalità predefinita
        <select
          className={field}
          value={form.defaultMode}
          onChange={(e) => set({ defaultMode: e.target.value })}
        >
          {DEFAULT_MODES.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </label>

      {LISTS.map((l) => (
        <fieldset key={l.id} className="flex flex-col gap-1.5 border border-slate-800 p-3">
          <legend className="px-1 font-semibold text-sm">{l.title}</legend>
          {PERMISSION_PRESETS.filter((p) => p.list === l.id).map((p) => (
            <label key={p.id} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.presets.includes(p.id)}
                onChange={(e) =>
                  set({
                    presets: e.target.checked
                      ? [...form.presets, p.id]
                      : form.presets.filter((x) => x !== p.id),
                  })
                }
              />
              <span>
                {p.label} <span className="font-mono text-slate-500 text-xs">{p.rule}</span>
              </span>
            </label>
          ))}
          <LinesField
            label="Altre regole (una per riga)"
            lines={form[l.id]}
            onLines={(lines) => set({ [l.id]: lines } as Partial<Form>)}
            placeholder={l.id === 'deny' ? 'Read(./config/prod.json)' : 'Bash(npm run typecheck *)'}
          />
        </fieldset>
      ))}

      <fieldset className="flex flex-col gap-2 border border-slate-800 p-3">
        <legend className="px-1 font-semibold text-sm">Dopo ogni modifica di file</legend>
        <label className="flex flex-col gap-1 text-sm">
          Comando da eseguire (formattatore o lint; vuoto = nessuno)
          <input
            className={`${field} font-mono text-xs`}
            placeholder="npx biome check --write"
            value={form.formatHook}
            onChange={(e) => set({ formatHook: e.target.value })}
          />
        </label>
        <p className="text-slate-500 text-xs">
          Diventa un hook PostToolUse su Edit e Write. Gira sul tuo computer a ogni modifica: usa solo comandi
          di cui ti fidi. Gli altri hook del file restano come sono.
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-2 border border-slate-800 p-3">
        <legend className="px-1 font-semibold text-sm">Variabili d’ambiente</legend>
        <LinesField
          label="NOME=valore (una per riga)"
          lines={envToLines(form.env)}
          onLines={(lines) => set({ env: parseEnvLines(lines) })}
          placeholder="NODE_ENV=development"
        />
        {problem && (
          <p role="alert" className="text-amber-200 text-xs">
            {problem}
          </p>
        )}
        {secrets.length > 0 && (
          <p role="alert" className="text-red-300 text-xs">
            {secrets.map((s) => s.key).join(', ')}: sembra un segreto e questo file va nel repository. Mettilo
            in settings.local.json (non committato) o in una variabile del sistema.
          </p>
        )}
      </fieldset>

      <label className="flex flex-col gap-1 text-sm">
        Memoria automatica di Claude
        <select
          className={field}
          value={form.autoMemory}
          onChange={(e) => set({ autoMemory: e.target.value as Form['autoMemory'] })}
        >
          <option value="">Non impostata (predefinito)</option>
          <option value="on">Attiva</option>
          <option value="off">Disattivata per questa repo</option>
        </select>
      </label>
    </div>
  )
}
