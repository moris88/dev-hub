import { describe, expect, it } from 'vitest'
import type { CommitStyle } from '../src/shared/git-commit-prompt'
import {
  buildRebasePrompt,
  buildTodo,
  defaultPlan,
  isReordered,
  moveItem,
  type PlanItem,
  parseRebasePlan,
  planStats,
  previewPlan,
  type RebaseCommit,
  shellPath,
  validatePlan,
} from '../src/shared/git-rebase'

const h = (n: number) => String(n).repeat(40).slice(0, 40)
const commit = (n: number, subject: string, published = false): RebaseCommit => ({
  hash: h(n),
  shortHash: h(n).slice(0, 7),
  subject,
  body: '',
  published,
})
const commits = [
  commit(1, 'feat: aggiunge il form'),
  commit(2, 'wip'),
  commit(3, 'fix typo'),
  commit(4, 'feat: validazione'),
]
const plan = (...a: [string, string?][]): PlanItem[] =>
  a.map(([action, message], i) => ({
    hash: h(i + 1),
    action: action as PlanItem['action'],
    message: message ?? '',
  }))

describe('validatePlan', () => {
  it('accetta il piano di default e uno con unioni e riscritture', () => {
    expect(validatePlan(defaultPlan(commits), commits)).toEqual([])
    expect(validatePlan(plan(['pick'], ['fixup'], ['squash'], ['reword', 'feat: nuovo']), commits)).toEqual(
      [],
    )
  })
  it('rifiuta unione senza un commit prima, tutto eliminato, reword vuoto, duplicati e piani vecchi', () => {
    expect(validatePlan(plan(['squash'], ['pick'], ['pick'], ['pick']), commits)[0]).toMatch(
      /non può essere unito/,
    )
    expect(validatePlan(plan(['drop'], ['squash'], ['pick'], ['pick']), commits).join()).toMatch(
      /non può essere unito/,
    )
    expect(validatePlan(plan(['drop'], ['drop'], ['drop'], ['drop']), commits)[0]).toMatch(
      /tienine almeno uno/,
    )
    expect(validatePlan(plan(['reword'], ['pick'], ['pick'], ['pick']), commits)[0]).toMatch(
      /Scrivi il nuovo messaggio/,
    )
    const dup = [...defaultPlan(commits)]
    dup[1] = dup[0] as PlanItem
    expect(validatePlan(dup, commits)[0]).toMatch(/non corrisponde|due volte/)
    expect(validatePlan(defaultPlan(commits).slice(1), commits)[0]).toMatch(/non corrisponde/)
    expect(validatePlan([], [])[0]).toMatch(/Non ci sono commit/)
  })
})

describe('anteprima e todo', () => {
  it('previewPlan raggruppa gli unisci sul commit che li precede, saltando gli eliminati', () => {
    const p = previewPlan(
      plan(['pick'], ['drop'], ['fixup'], ['reword', 'feat(form): validazione\n\ncorpo']),
      commits,
    )
    expect(p).toEqual([
      { subject: 'feat: aggiunge il form', from: ['1111111', '3333333'], rewritten: true },
      { subject: 'feat(form): validazione', from: ['4444444'], rewritten: true },
    ])
  })
  it('buildTodo: reword diventa pick + exec amend dopo l’ultimo commit del gruppo', () => {
    const todo = buildTodo(
      plan(['pick', 'feat(form): form completo'], ['squash'], ['drop'], ['reword', 'feat: validazione']),
      commits,
      (x) => `C:\\tmp\\msg-${x.slice(0, 2)}.txt`,
    )
    expect(todo.split('\n')).toEqual([
      `pick ${h(1)} feat: aggiunge il form`,
      `squash ${h(2)} wip`,
      'exec git commit --amend --no-verify -F "C:/tmp/msg-11.txt"',
      `drop ${h(3)} fix typo`,
      `pick ${h(4)} feat: validazione`,
      'exec git commit --amend --no-verify -F "C:/tmp/msg-44.txt"',
      '',
    ])
  })
  it('senza messaggi nuovi non ci sono exec; un oggetto su più righe resta su una riga', () => {
    const c = [{ ...commit(1, 'riga uno\nriga due') }]
    expect(buildTodo(defaultPlan(c), c, () => 'x')).toBe(`pick ${h(1)} riga uno\n`)
  })
  it('shellPath protegge virgolette e dollari', () => {
    expect(shellPath('C:\\a b\\x"y$z.txt')).toBe('"C:/a b/x\\"y\\$z.txt"')
  })
  it('stats, riordino e moveItem', () => {
    const p = plan(['pick'], ['drop'], ['fixup'], ['reword', 'm'])
    expect(planStats(p)).toMatchObject({ dropped: 1, merged: 1, reworded: 1 })
    expect(isReordered(defaultPlan(commits), commits)).toBe(false)
    const moved = moveItem(defaultPlan(commits), 3, 0)
    expect(moved[0]?.hash).toBe(h(4))
    expect(isReordered(moved, commits)).toBe(true)
    expect(moveItem([1, 2], 0, 5)).toEqual([1, 2])
  })
})

describe('parseRebasePlan', () => {
  it('traduce gli identificatori, scarta sconosciuti e doppioni, rimette i mancanti, toglie le firme', () => {
    const r = parseRebasePlan(
      {
        summary: ' Ripulito ',
        plan: [
          { hash: h(1).slice(0, 10), action: 'pick', message: '' },
          { hash: h(3).slice(0, 10), action: 'fixup', message: 'ignorato' },
          { hash: 'deadbeefdeadbeef', action: 'drop' },
          { hash: h(3).slice(0, 10), action: 'pick' },
          {
            hash: h(4).slice(0, 10),
            action: 'reword',
            message: 'feat(form): validazione\n\nCo-Authored-By: X <x@y.it>',
          },
        ],
      },
      commits,
    )
    expect(r.items.map((i) => [i.hash.slice(0, 1), i.action])).toEqual([
      ['1', 'pick'],
      ['3', 'fixup'],
      ['4', 'reword'],
      ['2', 'pick'],
    ])
    expect(r.items[1]?.message).toBe('')
    expect(r.items[2]?.message).toBe('feat(form): validazione')
    expect(r.warnings.join('|')).toMatch(/sconosciuto.*due volte.*non ha indicato/)
    expect(r.summary).toBe('Ripulito')
    expect(validatePlan(r.items, commits)).toEqual([])
  })
  it('rende sempre eseguibile: primo unisci → pick, reword vuoto → pick, tutto drop → ignorato', () => {
    const a = parseRebasePlan(
      { plan: commits.map((c, i) => ({ hash: c.hash.slice(0, 10), action: i === 0 ? 'squash' : 'pick' })) },
      commits,
    )
    expect(a.items[0]?.action).toBe('pick')
    const b = parseRebasePlan({ plan: [{ hash: h(1).slice(0, 10), action: 'reword', message: '' }] }, commits)
    expect(b.items[0]?.action).toBe('pick')
    const c = parseRebasePlan(
      { plan: commits.map((x) => ({ hash: x.hash.slice(0, 10), action: 'drop' })) },
      commits,
    )
    expect(c.items.every((i) => i.action === 'pick')).toBe(true)
    expect(parseRebasePlan(null, commits).items).toHaveLength(4)
    expect(parseRebasePlan({ plan: 'boh' }, commits).warnings.length).toBeGreaterThan(0)
  })
  it('un messaggio uguale all’originale non conta come riscrittura', () => {
    const r = parseRebasePlan(
      { plan: [{ hash: h(1).slice(0, 10), action: 'pick', message: 'feat: aggiunge il form' }] },
      commits,
    )
    expect(r.items[0]?.message).toBe('')
  })
})

describe('prompt', () => {
  it('elenca i commit con identificatore, stato pubblicato e le regole', () => {
    const style: CommitStyle = {
      sample: 12,
      conventionalRatio: 0.9,
      avgSubject: 50,
      bodyRatio: 0.2,
      scopes: [],
    }
    const p = buildRebasePrompt({
      language: 'it',
      conventional: true,
      style,
      rules: ['Regola della repo'],
      commits: [
        {
          id: h(1).slice(0, 10),
          subject: 'wip',
          body: '',
          published: true,
          files: [{ path: 'a.ts', additions: 2, deletions: 1 }],
          diff: '+x',
        },
      ],
    })
    expect(p).toContain(`### ${h(1).slice(0, 10)} — wip [già pubblicato]`)
    expect(p).toContain('a.ts (+2 −1)')
    expect(p).toContain('Conventional Commits')
    expect(p).toContain('Regola della repo')
    expect(p).toContain('push forzato')
  })
})
