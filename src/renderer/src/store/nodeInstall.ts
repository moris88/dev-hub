import type { NodeInstallResult } from '@shared/node-packages'
import { atom, useAtom } from 'jotai'
import { useCallback } from 'react'

export interface NodeInstallJob {
  runId: string
  spec: string
  running: boolean
  output: string
  result: NodeInstallResult | null
}

const MAX_SHOWN = 200_000
const jobAtom = atom<NodeInstallJob | null>(null)

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/** Installazione globale in corso: lo stato è globale, così cambiando sezione il terminale resta. */
export function useNodeInstall() {
  const [job, setJob] = useAtom(jobAtom)

  const install = useCallback(
    async (spec: string) => {
      const runId = crypto.randomUUID()
      setJob({ runId, spec, running: true, output: '', result: null })
      const patch = (change: (j: NodeInstallJob) => NodeInstallJob) =>
        setJob((j) => (j && j.runId === runId ? change(j) : j))
      const off = window.desktop.nodePackages.onOutput((e) => {
        if (e.runId === runId) patch((j) => ({ ...j, output: (j.output + e.text).slice(-MAX_SHOWN) }))
      })
      try {
        const result = await window.desktop.nodePackages.install(runId, spec)
        patch((j) => ({ ...j, running: false, result }))
      } catch (e) {
        const result = {
          exitCode: null,
          stopped: false,
          timedOut: false,
          durationMs: 0,
          error: cleanError(e),
        }
        patch((j) => ({ ...j, running: false, result }))
      } finally {
        off()
      }
    },
    [setJob],
  )

  const stop = () => {
    if (job?.running) void window.desktop.nodePackages.stop(job.runId)
  }
  const clear = () => setJob((j) => (j?.running ? j : null))

  return { job, install, stop, clear }
}
