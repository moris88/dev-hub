/** Sezioni che vivono dentro Strumenti come sottosezioni (non più nella barra laterale). */
export const TOOL_SECTION_VIEWS = [
  'code',
  'prompts',
  'api',
  'sql',
  'clipboard',
  'music',
  'presentations',
] as const

export type ToolSectionView = (typeof TOOL_SECTION_VIEWS)[number]

/** Vero se la vista è una sottosezione di Strumenti: chi la apre (ricerca, cattura, comandi) va lì. */
export function isToolSection(view: string): view is ToolSectionView {
  return (TOOL_SECTION_VIEWS as readonly string[]).includes(view)
}
