import {
  checkWorkflow,
  dispatchInfo,
  duration,
  isWorkflowName,
  mapRun,
  parseDispatch,
  parseLog,
  runState,
  WORKFLOW_TEMPLATES,
} from '@shared/git-actions'
import { describe, expect, it } from 'vitest'

const errors = (src: string) =>
  checkWorkflow(src)
    .filter((i) => i.severity === 'error')
    .map((i) => i.message)

describe('workflow', () => {
  it('tutti i modelli sono workflow validi, per ogni gestore', () => {
    for (const t of WORKFLOW_TEMPLATES)
      for (const pm of ['pnpm', 'npm', 'yarn'] as const) {
        expect(checkWorkflow(t.content(pm, 'main')), `${t.id} ${pm}`).toEqual([])
        expect(isWorkflowName(t.file)).toBe(true)
      }
  })

  it('controlla nomi dei file', () => {
    expect(isWorkflowName('ci.yaml')).toBe(true)
    for (const no of ['../ci.yml', 'a/b.yml', '.ci.yml', 'ci.json', ''])
      expect(isWorkflowName(no)).toBe(false)
  })

  it('segnala sintassi e struttura', () => {
    expect(checkWorkflow('on: [push\n')[0]).toMatchObject({ severity: 'error', line: expect.any(Number) })
    expect(errors('name: x')).toHaveLength(2)
    expect(
      errors('on: push\njobs:\n  a:\n    needs: b\n    steps:\n      - run: x\n        uses: y@v1\n'),
    ).toEqual([
      expect.stringMatching(/needs/),
      expect.stringMatching(/runs-on/),
      expect.stringMatching(/uno solo/),
    ])
    expect(
      checkWorkflow('on: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - uses: actions/checkout\n'),
    ).toEqual([expect.objectContaining({ severity: 'warning' })])
  })

  it('legge i campi dell’avvio manuale', () => {
    expect(dispatchInfo('on: push').manual).toBe(false)
    expect(dispatchInfo('on: [push, workflow_dispatch]')).toEqual({ manual: true, inputs: [] })
    const src =
      'on:\n  workflow_dispatch:\n    inputs:\n      env:\n        type: choice\n        options: [a, b]\n        default: b\n        required: true\n'
    expect(dispatchInfo(src).inputs[0]).toMatchObject({
      name: 'env',
      type: 'choice',
      options: ['a', 'b'],
      default: 'b',
      required: true,
    })
    expect(() => parseDispatch({ workflowId: 1, ref: '--x', inputs: {} })).toThrow()
    expect(() => parseDispatch({ workflowId: 1, ref: 'main', inputs: { a: 1 } })).toThrow()
  })
})

describe('esecuzioni e log', () => {
  it('stato e durata', () => {
    expect(runState('queued', '').tone).toBe('run')
    expect(runState('completed', 'failure')).toEqual({ label: 'Fallito', tone: 'fail' })
    expect(duration('2026-01-01T10:00:00Z', '2026-01-01T10:02:05Z')).toBe('2 min 5 s')
    expect(duration('', '')).toBe('')
    expect(mapRun({ id: 3, name: 'CI', head_branch: 'main' })).toMatchObject({ title: 'CI', attempt: 1 })
  })

  it('ripulisce il log e riconosce errori e gruppi', () => {
    const log = parseLog(
      '﻿2026-12-04T10:00:00.123Z ##[group]Run test\n2026-12-04T10:00:01.0Z \u001b[31mboom\u001b[0m\n2026-12-04T10:00:02.0Z ##[endgroup]\n2026-12-04T10:00:03.0Z ##[error]Process completed with exit code 1.\n',
    )
    expect(log.lines).toEqual([
      { text: 'Run test', kind: 'group' },
      { text: 'boom', kind: 'plain' },
      { text: 'Process completed with exit code 1.', kind: 'error' },
    ])
  })
})
