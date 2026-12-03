import type { CompressRequest, ExtractRequest } from '@shared/archive'
import { useAtom, useSetAtom } from 'jotai'
import { useCallback } from 'react'
import { useToast } from '../components/ui'
import { archiveJobAtom } from './atoms'

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/**
 * Avvia compressione ed estrazione. Lo stato sta in un atomo globale: se cambi sezione mentre lavora,
 * l'esito (e la password, che si mostra una volta sola) ti aspetta quando torni su Backup.
 */
export function useArchive() {
  const [job, setJob] = useAtom(archiveJobAtom)
  const patch = useSetAtom(archiveJobAtom)
  const toast = useToast()

  const run = useCallback(
    async (kind: 'compress' | 'extract', exec: () => Promise<Partial<NonNullable<typeof job>>>) => {
      setJob({ kind, busy: true, progress: 0, error: null, compressed: null, extracted: null })
      const off = window.desktop.archive.onProgress(({ processedBytes, totalBytes }) =>
        patch((j) =>
          j ? { ...j, progress: totalBytes > 0 ? Math.min(100, (processedBytes / totalBytes) * 100) : 0 } : j,
        ),
      )
      try {
        const done = await exec()
        patch((j) => (j ? { ...j, ...done, busy: false, progress: 100 } : j))
        toast(
          'success',
          kind === 'compress'
            ? 'Backup completato: apri la sezione Backup per la password.'
            : 'Estrazione completata.',
        )
      } catch (e) {
        patch((j) => (j ? { ...j, busy: false, error: cleanError(e) } : j))
      } finally {
        off()
      }
    },
    [setJob, patch, toast],
  )

  const compress = useCallback(
    (req: CompressRequest) =>
      run('compress', async () => ({ compressed: await window.desktop.archive.compress(req) })),
    [run],
  )
  const extract = useCallback(
    (req: ExtractRequest) =>
      run('extract', async () => ({ extracted: await window.desktop.archive.extract(req) })),
    [run],
  )
  /** Chiude l'esito (dopo che la password è stata salvata) senza toccare un'operazione in corso. */
  const dismiss = useCallback(() => patch((j) => (j?.busy ? j : null)), [patch])

  return { job, compress, extract, dismiss }
}
