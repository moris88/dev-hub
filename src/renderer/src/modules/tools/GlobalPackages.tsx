import { isPackageSpec } from '@shared/node-packages'
import { Download, Eraser, Globe, Loader2, Square } from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { btnPrimary, btnSecondary, field } from '../../components/ui'
import { useOpenInBrowser } from '../../components/useOpenInBrowser'
import { type NodeInstallJob, useNodeInstall } from '../../store/nodeInstall'

function statusText({ running, result }: NodeInstallJob): string {
  if (running || !result) return 'Installazione in corso…'
  const time = `${(result.durationMs / 1000).toFixed(1)} s`
  if (result.stopped) return `Interrotta (${time})`
  if (result.error) return result.error
  return `Installato globalmente (${time})`
}

/** Installa un pacchetto npm sempre in modo globale, con il terminale che mostra l'avanzamento. */
export function GlobalPackages() {
  const { job, install, stop, clear } = useNodeInstall()
  const [spec, setSpec] = useState('')
  const out = useRef<HTMLPreElement>(null)
  const running = !!job?.running
  const valid = isPackageSpec(spec)
  const openInBrowser = useOpenInBrowser()
  /** Ricerca su npmjs.com nel browser dell'app; senza testo la home del sito. */
  const searchNpm = () => {
    const q = spec.trim()
    void openInBrowser(
      q ? `https://www.npmjs.com/search?q=${encodeURIComponent(q)}` : 'https://www.npmjs.com/',
    )
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: il terminale segue ogni nuovo pezzo di output
  useEffect(() => {
    const el = out.current
    if (el) el.scrollTop = el.scrollHeight
  }, [job?.output, job?.result])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (valid && !running) void install(spec.trim())
  }

  return (
    <section className="space-y-3 border border-slate-800 p-4" aria-label="Pacchetti globali">
      <h3 className="font-semibold text-sm">Pacchetti globali</h3>
      <p className="text-slate-400 text-sm">
        Scrivi il nome di un pacchetto npm: viene installato sempre in modo globale (<code>npm i -g</code>)
        per la versione di Node in uso. Installa solo pacchetti di cui ti fidi: i loro script vengono eseguiti
        sul tuo computer.
      </p>
      <form className="flex flex-wrap items-center gap-2" onSubmit={submit}>
        <input
          aria-label="Nome del pacchetto globale"
          className={`${field} min-w-0 max-w-sm flex-1 font-mono`}
          placeholder="es. typescript, pnpm@9, @angular/cli"
          spellCheck={false}
          autoComplete="off"
          value={spec}
          onChange={(e) => setSpec(e.target.value)}
        />
        <button type="submit" className={btnPrimary} disabled={!valid || running}>
          {running ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Installa globale
        </button>
        <button type="button" className={btnSecondary} onClick={searchNpm}>
          <Globe size={14} /> Cerca su npm
        </button>
      </form>
      {spec.trim() && !valid && (
        <p className="text-amber-300 text-xs">Scrivi un solo nome di pacchetto, senza opzioni o percorsi.</p>
      )}
      {job && (
        <div className="border border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 border-slate-800 border-b px-3 py-1.5">
            <p role="status" className={`text-sm ${job.result?.error ? 'text-red-300' : 'text-slate-400'}`}>
              {statusText(job)}
            </p>
            {running ? (
              <button type="button" className={btnSecondary} onClick={stop}>
                <Square size={14} /> Interrompi
              </button>
            ) : (
              <button type="button" className={btnSecondary} onClick={clear}>
                <Eraser size={14} /> Chiudi terminale
              </button>
            )}
          </div>
          <pre
            ref={out}
            role="log"
            aria-label="Terminale di installazione"
            className="h-72 overflow-auto whitespace-pre-wrap wrap-break-word bg-slate-950 p-3 font-mono text-slate-300 text-xs"
          >
            {`$ npm install --global ${job.spec}\n${job.output}`}
            {running && <span className="animate-pulse">▋</span>}
          </pre>
        </div>
      )}
    </section>
  )
}
