import { type EngineProgress, progressPercent } from '@shared/transcribe'

const STAGE_LABEL: Record<EngineProgress['stage'], string> = {
  binary: 'Scarico il motore di trascrizione',
  model: 'Scarico il modello di trascrizione',
}

/** Barra di avanzamento del download del motore; indeterminata se il server non dichiara la dimensione. */
export function DownloadProgress({ progress }: { progress: EngineProgress }) {
  const percent = progressPercent(progress)
  const mb = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1)
  return (
    <div className="space-y-1" role="status">
      <p className="text-sm text-slate-300">
        {STAGE_LABEL[progress.stage]}
        {percent === null
          ? ` · ${mb(progress.receivedBytes)} MB`
          : ` · ${percent}% (${mb(progress.receivedBytes)} di ${mb(progress.totalBytes ?? 0)} MB)`}
      </p>
      <div className="h-2 w-full max-w-sm bg-slate-800" aria-hidden="true">
        <div
          className={percent === null ? 'h-2 w-1/3 animate-pulse bg-emerald-500' : 'h-2 bg-emerald-500'}
          style={percent === null ? undefined : { width: `${percent}%` }}
        />
      </div>
    </div>
  )
}
