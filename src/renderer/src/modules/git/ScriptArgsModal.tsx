import { MAX_SCRIPT_ARGS_LENGTH, parseScriptArgs } from '@shared/git-packages'
import { useState } from 'react'
import { btnPrimary, btnSecondary, field, Label, Modal } from '../../components/ui'

/** Popup per scrivere gli argomenti extra di uno script prima di eseguirlo; vuoto = solo lo script. */
export function ScriptArgsModal({
  command,
  onCancel,
  onRun,
}: {
  /** Comando base mostrato all'utente, es. `pnpm run dev`. */
  command: string
  onCancel: () => void
  onRun: (args: string) => void
}) {
  const [args, setArgs] = useState('')
  const [error, setError] = useState<string | null>(null)

  const run = () => {
    try {
      parseScriptArgs(args)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Argomenti non validi.')
      return
    }
    onRun(args.trim())
  }

  return (
    <Modal
      title="Esegui script"
      onClose={onCancel}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onCancel}>
            Annulla
          </button>
          <button type="button" className={btnPrimary} onClick={run}>
            Esegui
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="font-mono text-sm text-slate-300">{command}</p>
        <Label text="Argomenti (facoltativi)">
          <input
            className={field}
            value={args}
            maxLength={MAX_SCRIPT_ARGS_LENGTH}
            placeholder="--esempio=true --flag ciao"
            autoFocus
            onChange={(e) => {
              setArgs(e.target.value)
              setError(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') run()
            }}
          />
        </Label>
        {error && (
          <p role="alert" className="text-amber-300 text-sm">
            {error}
          </p>
        )}
        <p className="text-slate-500 text-xs">
          Lascia vuoto per eseguire solo lo script. Senza virgolette e simboli di shell; solo lettere, numeri
          e - _ = . : , / @ +
        </p>
      </div>
    </Modal>
  )
}
