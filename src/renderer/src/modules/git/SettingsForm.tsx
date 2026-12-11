import { PERMISSION_PRESETS } from '@shared/claude-presets'
import {
  DEFAULT_MODES,
  envToLines,
  type SettingsForm as Form,
  formToSettings,
  looksSecret,
  type PermissionList,
  parseEnvLines,
  settingsToForm,
  validateForm,
} from '@shared/claude-settings'
import { type ReactNode, useMemo, useState } from 'react'
import { field } from '../../components/ui'
import { HooksEditor } from './HooksEditor'
import { PermissionPicker } from './PermissionPicker'
import { type PermissionProposal, PermissionsAi } from './PermissionsAi'

const LISTS: { id: PermissionList; title: string; placeholder: string }[] = [
  { id: 'allow', title: 'Consentiti', placeholder: 'Bash(npm run e2e *)' },
  {
    id: 'ask',
    title: 'Da confermare',
    placeholder: 'Bash(./scripts/deploy.sh *)',
  },
  { id: 'deny', title: 'Vietati', placeholder: 'Read(./config/prod.json)' },
]

/** Un campo di testo a righe: tiene il testo grezzo mentre scrivi e passa all'esterno solo le righe non vuote. */
export function LinesField({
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
        className={`${field} min-h-48 resize-y font-mono text-xs`}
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

/** Riquadro con titolo e spiegazione. */
export function Block({ title, help, children }: { title: string; help: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2 border border-slate-800 p-3">
      <legend className="px-1 font-semibold text-sm">{title}</legend>
      <p className="text-slate-400 text-xs">{help}</p>
      {children}
    </fieldset>
  )
}

/** Modulo guidato per settings.json / settings.local.json: ogni modifica riscrive il JSON, che resta modificabile nella vista JSON. */
export function SettingsFormPanel({
  text,
  onText,
  shared,
  scopeId,
}: {
  text: string
  onText: (text: string) => void
  /** Vero per settings.json (va nel repository): avvisa sui segreti. */
  shared: boolean
  /** Id della repo o «user»: per la proposta dei permessi con l'AI. */
  scopeId: string
}) {
  const parsed = useMemo(() => {
    try {
      return { form: settingsToForm(text), error: '' }
    } catch (e) {
      return { form: null, error: e instanceof Error ? e.message : String(e) }
    }
  }, [text])
  // i campi a righe si rigenerano quando le regole cambiano da fuori (proposta dell'AI)
  const [rev, setRev] = useState(0)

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

  const applyProposal = (p: PermissionProposal) => {
    const presets = { ...form.presets }
    const rest: Record<PermissionList, string[]> = {
      allow: [...form.allow],
      ask: [...form.ask],
      deny: [...form.deny],
    }
    for (const list of ['allow', 'ask', 'deny'] as const)
      for (const rule of p[list]) {
        const preset = PERMISSION_PRESETS.find((x) => x.rule === rule)
        if (preset) presets[preset.id] = list
        else {
          for (const l of ['allow', 'ask', 'deny'] as const) rest[l] = rest[l].filter((r) => r !== rule)
          rest[list].push(rule)
        }
      }
    set({ presets, ...rest })
    setRev((r) => r + 1)
  }

  return (
    <div className="flex flex-col gap-4">
      <PermissionsAi scopeId={scopeId} current={text} onApply={applyProposal} />

      <Block
        title="Modalità predefinita"
        help="Come si comporta Claude all'avvio della sessione. «Accetta le modifiche» salta la conferma per le modifiche ai file; «Solo piano» analizza e propone senza toccare nulla."
      >
        <select
          aria-label="Modalità predefinita"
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
      </Block>

      <Block
        title="Permessi"
        help={
          <>
            Scegli per ogni regola se Claude può usarla senza chiedere (Consenti), solo dopo una tua conferma
            (Chiedi) o mai (Vieta). Vieta vince sempre su Chiedi e Consenti.{' '}
            <span className="font-mono">*</span> vale «qualsiasi cosa»:{' '}
            <span className="font-mono">Bash(git push *)</span> copre ogni push.
          </>
        }
      >
        <PermissionPicker value={form.presets} onChange={(presets) => set({ presets })} />
      </Block>

      <Block
        title="Regole personalizzate"
        help={
          <>
            Una per riga, nella forma <span className="font-mono">Strumento(argomento)</span>: Bash per i
            comandi, Read/Edit per i file (<span className="font-mono">./</span> = cartella del progetto,{' '}
            <span className="font-mono">**</span> = sottocartelle), WebFetch(domain:sito) per le pagine.
          </>
        }
      >
        <div key={rev} className="grid gap-3 md:grid-cols-3">
          {LISTS.map((l) => (
            <LinesField
              key={l.id}
              label={l.title}
              lines={form[l.id]}
              onLines={(lines) => set({ [l.id]: lines } as Partial<Form>)}
              placeholder={l.placeholder}
            />
          ))}
        </div>
      </Block>

      <Block
        title="Hook"
        help="Comandi che Claude Code lancia sul tuo computer in certi momenti, per esempio uno script che formatta il file dopo ogni modifica o che blocca la scrittura di file protetti. Usa solo script di cui ti fidi. Gli hook con opzioni particolari (timeout, tipo prompt) non compaiono qui ma restano nel file: li vedi nella vista JSON."
      >
        <HooksEditor scopeId={scopeId} hooks={form.hooks} onChange={(hooks) => set({ hooks })} />
      </Block>

      <Block
        title="Variabili d’ambiente"
        help="Valori passati a Claude e ai comandi che lancia, una per riga come NOME=valore."
      >
        <LinesField
          label="NOME=valore"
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
      </Block>

      <Block
        title="Memoria automatica"
        help="Se attiva, Claude annota da solo ciò che impara sul progetto e lo riusa nelle sessioni successive."
      >
        <select
          aria-label="Memoria automatica"
          className={field}
          value={form.autoMemory}
          onChange={(e) => set({ autoMemory: e.target.value as Form['autoMemory'] })}
        >
          <option value="">Non impostata (predefinito)</option>
          <option value="on">Attiva</option>
          <option value="off">Disattivata</option>
        </select>
      </Block>
    </div>
  )
}
