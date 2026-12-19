/**
 * Tutte le sezioni dell'app, raggruppate per categoria (puro): il menu «Tutte le sezioni» della barra
 * le mostra e ne apre una con un clic. Le icone stanno nel renderer (`lib/bar-section-icons.ts`),
 * che ha una voce per ogni sezione.
 */
export const BAR_SECTION_GROUPS = [
  {
    title: 'Lavoro',
    items: [
      { view: 'dashboard', label: 'Dashboard' },
      { view: 'board', label: 'Bacheca' },
      { view: 'work', label: 'Progetti e task' },
      { view: 'planner', label: 'Calendario' },
      { view: 'estimates', label: 'Stime e Analisi' },
      { view: 'meetings', label: 'Riunioni' },
      { view: 'planning', label: 'Planning' },
      { view: 'alarms', label: 'Allarmi' },
    ],
  },
  {
    title: 'Comunicazione',
    items: [
      { view: 'email', label: 'Email' },
      { view: 'chat', label: 'Chat AI' },
      { view: 'notes', label: 'Note adesive' },
      { view: 'docs', label: 'Documenti' },
      { view: 'diagrams', label: 'Diagrammi' },
    ],
  },
  {
    title: 'Sviluppo',
    items: [
      { view: 'git', label: 'Git' },
      { view: 'ide', label: 'IDE' },
      { view: 'claude', label: 'Claude' },
      { view: 'terminal', label: 'Terminale' },
      { view: 'code', label: 'Snippet di codice' },
      { view: 'api', label: 'API' },
      { view: 'sql', label: 'SQL' },
      { view: 'prompts', label: 'Prompt' },
    ],
  },
  {
    title: 'Strumenti',
    items: [
      { view: 'tools', label: 'Strumenti' },
      { view: 'browser', label: 'Browser' },
      { view: 'music', label: 'Musica' },
      { view: 'clipboard', label: 'Cronologia appunti' },
      { view: 'attachments', label: 'Allegati' },
      { view: 'backup', label: 'Backup' },
    ],
  },
  {
    title: 'Sistema',
    items: [
      { view: 'settings', label: 'Impostazioni' },
      { view: 'trash', label: 'Cestino' },
    ],
  },
] as const

export type BarSectionView = (typeof BAR_SECTION_GROUPS)[number]['items'][number]['view']

/** Tutte le sezioni in un elenco piatto, nell'ordine dei gruppi. */
export const BAR_SECTION_VIEWS: readonly BarSectionView[] = BAR_SECTION_GROUPS.flatMap((g) =>
  g.items.map((i) => i.view),
)

export const isBarSectionView = (value: unknown): value is BarSectionView =>
  (BAR_SECTION_VIEWS as readonly unknown[]).includes(value)

/** Righe da misurare per l'altezza del menu: una per sezione più un titolo per gruppo. */
export const barSectionRows = (): number =>
  BAR_SECTION_GROUPS.reduce((rows, g) => rows + g.items.length + 1, 0)
