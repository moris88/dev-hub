import { type CheckResult, lineMarks } from '@shared/ide-problems'
import { useMemo, useState } from 'react'
import type { LineMark } from '../../components/CodeEditor'

/** Stato del pannello «Problemi»: ultimo controllo e segni per le righe del file aperto. */
export function useIdeCheck(root: string, path: string | undefined, onError: (e: unknown) => void) {
  const [result, setResult] = useState<CheckResult | null>(null)
  const [busy, setBusy] = useState(false)
  const marks = useMemo(() => {
    const m = new Map<number, LineMark>()
    if (result && path) for (const [line, v] of lineMarks(result.problems, path)) m.set(line, v.severity)
    return m
  }, [result, path])

  /** Il controllo legge i file salvati su disco. */
  const run = async (file = path) => {
    if (!file || busy) return
    setBusy(true)
    try {
      setResult(await window.desktop.ide.check(root, file))
    } catch (e) {
      onError(e)
    } finally {
      setBusy(false)
    }
  }
  return { result, busy, marks, run }
}
