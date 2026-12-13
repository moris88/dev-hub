import { describe, expect, it } from 'vitest'
import { buildMeetingGroups, openActionsOf, plannedMeetings } from '../src/shared/meeting-groups'
import {
  applyAliases,
  chunkText,
  MEETING_LIMITS,
  NO_PROJECT_KEY,
  normalizeProjectMeetings,
  type ProjectMeetings,
  projectActions,
  summariesText,
  validateAliases,
} from '../src/shared/meetings'
import { mergeSummaryOutputs, parseSummaryOutput, parseWarningsOutput } from '../src/shared/meetings-ai'
import type { Project } from '../src/shared/types'

const project = (id: string, name: string, deletedAt: string | null = null): Project =>
  ({
    id,
    name,
    description: '',
    color: '#000',
    status: 'active',
    tags: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: null,
    deletedAt,
  }) as Project

const transcript = (
  id: string,
  actions: {
    id: string
    text: string
    status?: 'open' | 'task' | 'dismissed'
  }[],
) => ({
  id,
  fileName: `${id}.pdf`,
  pages: 3,
  addedAt: '2026-02-01T10:00:00.000Z',
  text: 'testo',
  summaryOn: true,
  summary: {
    points: ['punto'],
    actions: actions.map((a) => ({
      id: a.id,
      text: a.text,
      owner: '',
      due: '',
      status: a.status ?? 'open',
      taskId: null,
    })),
    createdAt: '2026-02-01T10:00:00.000Z',
  },
})

describe('alias dei clienti', () => {
  it('sostituisce il nome reale con l’alias, intera parola e senza maiuscole', () => {
    const aliases = [{ alias: 'Cliente A', name: 'Rossi' }]
    expect(applyAliases('Ha chiamato rossi ieri, la Rossi Srl ok', aliases)).toBe(
      'Ha chiamato Cliente A ieri, la Cliente A Srl ok',
    )
    expect(applyAliases('Rossini non è Rossi', aliases)).toBe('Rossini non è Cliente A')
  })

  it('applica prima i nomi più lunghi', () => {
    const aliases = [
      { alias: 'Cliente A', name: 'Rossi' },
      { alias: 'Cliente B', name: 'Rossi Srl' },
    ]
    expect(applyAliases('Contratto con Rossi Srl', aliases)).toBe('Contratto con Cliente B')
  })

  it('rifiuta alias o nomi duplicati e campi vuoti', () => {
    expect(
      validateAliases([
        { alias: 'Cliente A', name: 'X' },
        { alias: 'cliente a', name: 'Y' },
      ]),
    ).toMatch(/più di una volta/)
    expect(
      validateAliases([
        { alias: 'Cliente A', name: 'X' },
        { alias: 'Cliente B', name: 'x' },
      ]),
    ).toMatch(/già associato/)
    expect(validateAliases([{ alias: 'Cliente A', name: '' }])).toMatch(/alias e di un nome/)
    expect(validateAliases([{ alias: 'Cliente A', name: 'Rossi' }])).toBeNull()
  })
})

describe('blocchi di testo per l’AI', () => {
  it('spezza sui paragrafi e non supera la dimensione', () => {
    const para = 'a'.repeat(30)
    const text = Array.from({ length: 10 }, () => para).join('\n\n')
    const chunks = chunkText(text, 100)
    expect(chunks.length).toBeGreaterThan(1)
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(100)
    expect(chunks.join('\n\n')).toBe(text)
  })

  it('un testo corto resta un solo blocco', () => {
    expect(chunkText('ciao', MEETING_LIMITS.chunkChars)).toEqual(['ciao'])
  })
})

describe('lettura dei dati salvati', () => {
  it('scarta le voci malformate e riempie i campi mancanti', () => {
    const pm = normalizeProjectMeetings({
      id: 'p1',
      meetings: [
        {
          id: 'm1',
          title: '',
          transcripts: [{ id: 't1', addedAt: 'x', fileName: '' }, { nope: true }],
        },
        { nessunId: true },
      ],
      aliases: [{ alias: 'Cliente A', name: 'Rossi' }, { alias: '' }],
    } as Partial<ProjectMeetings>)
    expect(pm.meetings).toHaveLength(1)
    expect(pm.meetings[0]?.title).toBe('Riunione')
    expect(pm.meetings[0]?.transcripts).toHaveLength(1)
    expect(pm.meetings[0]?.transcripts[0]?.fileName).toBe('trascrizione.pdf')
    expect(pm.aliases).toEqual([{ alias: 'Cliente A', name: 'Rossi' }])
    expect(pm.projectId).toBeNull()
  })
})

describe('risposte dell’AI', () => {
  it('riassunto: scarta le voci vuote e tronca le liste', () => {
    const out = parseSummaryOutput({
      points: ['  decisione  ', '', 42],
      actions: [{ text: 'Inviare il preventivo', owner: 'Cliente A', due: '' }, { text: '' }],
    })
    expect(out.points).toEqual(['decisione'])
    expect(out.actions).toEqual([{ text: 'Inviare il preventivo', owner: 'Cliente A', due: '' }])
  })

  it('avvisi: senza doppioni e senza voci vuote', () => {
    expect(
      parseWarningsOutput({
        warnings: [{ text: 'Scadenza spostata' }, { text: 'Scadenza spostata' }, { text: ' ' }],
      }),
    ).toEqual(['Scadenza spostata'])
    expect(parseWarningsOutput({})).toEqual([])
  })

  it('unisce i blocchi di una trascrizione senza azioni ripetute', () => {
    const merged = mergeSummaryOutputs([
      { points: ['a'], actions: [{ text: 'Fare X', owner: '', due: '' }] },
      {
        points: ['a', 'b'],
        actions: [
          { text: 'fare x', owner: '', due: '' },
          { text: 'Fare Y', owner: '', due: '' },
        ],
      },
    ])
    expect(merged.points).toEqual(['a', 'b'])
    expect(merged.actions.map((a) => a.text)).toEqual(['Fare X', 'Fare Y'])
  })
})

describe('riassunti per gli avvisi e azioni aperte', () => {
  const pm = normalizeProjectMeetings({
    id: 'p1',
    projectId: 'p1',
    meetings: [
      {
        id: 'm1',
        title: 'Kickoff',
        date: '2026-02-01',
        source: 'planner',
        transcripts: [
          transcript('t1', [
            { id: 'a1', text: 'Preventivo' },
            { id: 'a2', text: 'Demo', status: 'dismissed' },
          ]),
        ],
      },
    ],
  } as Partial<ProjectMeetings>)

  it('escludi il riassunto della trascrizione corrente', () => {
    expect(summariesText(pm, 't1')).toBe('')
    expect(summariesText(pm, 'altra')).toContain('Preventivo')
  })

  it('le azioni scartate non compaiono tra quelle aperte', () => {
    expect(projectActions(pm).map((x) => x.action.id)).toEqual(['a1'])
  })
})

describe('elenco riunioni per progetto', () => {
  it('unisce eventi del Planner e riunioni salvate, con il gruppo senza progetto', () => {
    const weeks = {
      '2026-02-02': {
        projects: [],
        events: [
          {
            id: 'e1',
            title: 'Call Rossi',
            start: '2026-02-03T10:00:00',
            type: 'MEETING',
            projectId: 'p1',
          },
          {
            id: 'e2',
            title: 'Caffè',
            start: '2026-02-03T12:00:00',
            type: 'CUSTOM',
          },
          {
            id: 'e3',
            title: 'Sync',
            start: '2026-02-04T09:00:00',
            type: 'MEETING',
          },
        ],
      },
    }
    const planned = plannedMeetings(weeks as never)
    expect(planned.map((p) => p.id)).toEqual(['e1', 'e3'])

    const stored: ProjectMeetings[] = [
      normalizeProjectMeetings({
        id: 'p1',
        meetings: [
          {
            id: 'manual1',
            source: 'manual',
            title: 'Riunione a mano',
            date: '2026-02-01',
            transcripts: [],
            actions: [],
          },
        ],
      } as Partial<ProjectMeetings>),
    ]
    const groups = buildMeetingGroups(planned, [project('p1', 'Alfa'), project('p2', 'Beta')], stored)

    const alfa = groups.find((g) => g.key === 'p1')
    expect(alfa?.meetings.map((m) => m.id)).toEqual(['manual1', 'e1'])
    expect(groups.find((g) => g.key === 'p2')?.meetings).toEqual([])
    expect(groups.find((g) => g.key === NO_PROJECT_KEY)?.meetings.map((m) => m.id)).toEqual(['e3'])
  })

  it('le riunioni di un progetto eliminato restano nel gruppo senza progetto', () => {
    const stored: ProjectMeetings[] = [
      normalizeProjectMeetings({
        id: 'pDeleted',
        meetings: [
          {
            id: 'm9',
            source: 'manual',
            title: 'Vecchia',
            date: '2025-12-01',
            transcripts: [],
            actions: [],
          },
        ],
      } as Partial<ProjectMeetings>),
    ]
    const groups = buildMeetingGroups([], [project('pDeleted', 'Cancellato', '2026-01-05')], stored)
    const none = groups.find((g) => g.key === NO_PROJECT_KEY)
    expect(none?.meetings[0]?.key).toBe('pDeleted')
    expect(groups.some((g) => g.key === 'pDeleted')).toBe(false)
  })

  it('openActionsOf restituisce solo le azioni aperte del gruppo', () => {
    const groups = buildMeetingGroups(
      [],
      [project('p1', 'Alfa')],
      [
        normalizeProjectMeetings({
          id: 'p1',
          meetings: [
            {
              id: 'm1',
              source: 'manual',
              title: 'X',
              date: '2026-02-01',
              transcripts: [transcript('t1', [{ id: 'a1', text: 'Fare A' }])],
            },
          ],
        } as Partial<ProjectMeetings>),
      ],
    )
    const alfa = groups.find((g) => g.key === 'p1')
    expect(alfa && openActionsOf(alfa).map((x) => x.action.text)).toEqual(['Fare A'])
  })
})
