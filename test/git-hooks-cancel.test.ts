import os from 'node:os'
import type { HookCommand } from '@shared/git'
import { describe, expect, it } from 'vitest'
import { runHooks } from '../src/main/services/git-hooks'
import { cancelRun } from '../src/main/services/git-run'

/** Comando che resta in esecuzione finché non viene fermato. */
const longHook = (id: string, blocking = true): HookCommand => ({
  id,
  label: id,
  command: `"${process.execPath}" -e "setTimeout(() => {}, 60000)"`,
  enabled: true,
  blocking,
  timeoutSec: 120,
})

const newRunId = () => `test-${Math.random().toString(36).slice(2)}`

describe('interruzione degli hook', () => {
  it('ferma l’hook in corso e non avvia quelli successivi', async () => {
    const runId = newRunId()
    const started = Date.now()
    const pending = runHooks(
      os.tmpdir(),
      'preCommit',
      [longHook('primo'), longHook('secondo')],
      {},
      { repoId: 'repo-test', runId },
    )
    setTimeout(() => cancelRun(runId), 400)
    const run = await pending
    expect(run.ok).toBe(false)
    expect(run.results.map((r) => r.status)).toEqual(['failed', 'skipped'])
    expect(Date.now() - started).toBeLessThan(20_000)
  }, 30_000)

  it('un hook non bloccante interrotto ferma comunque la fase', async () => {
    const runId = newRunId()
    const pending = runHooks(
      os.tmpdir(),
      'prePush',
      [longHook('avviso', false), longHook('dopo')],
      {},
      { repoId: 'repo-test', runId },
    )
    setTimeout(() => cancelRun(runId), 400)
    const run = await pending
    expect(run.ok).toBe(false)
    expect(run.results[1]?.status).toBe('skipped')
  }, 30_000)
})
