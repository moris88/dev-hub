import { useSetAtom } from 'jotai'
import {
  Bot,
  Code2,
  ExternalLink,
  FileCode2,
  FolderOpen,
  GitBranch,
  ListChecks,
  MoreHorizontal,
  PanelLeft,
  SquareTerminal,
} from 'lucide-react'
import { MenuButton, type MenuGroup } from '../../components/MenuButton'
import { useToast } from '../../components/ui'
import { type View, viewAtom } from '../../store/atoms'
import { workFolderAtom } from '../../store/workFolder'

/** Sezioni che mostrano una cartella: la voce della sezione corrente non compare in «Apri in…». */
export type FolderSection = 'ide' | 'claude' | 'terminal' | 'planning'

/** Messaggio leggibile da un errore dell'IPC (senza il prefisso di Electron). */
const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/**
 * «Apri in…» e «Altro» per una cartella, con lo stesso gruppo di pulsanti della repo in Git.
 * `explorer` (solo IDE) aggiunge l'interruttore dell'esploratore dei file nel menu «Altro»;
 * `altro` aggiunge gruppi propri della sezione (es. la shell del Terminale), prima delle voci comuni.
 */
export function FolderMenus({
  dir,
  current,
  explorer,
  altro = [],
}: {
  dir: string
  current: FolderSection
  explorer?: { open: boolean; onToggle: () => void }
  altro?: MenuGroup[]
}) {
  const setView = useSetAtom(viewAtom)
  const setWorkFolder = useSetAtom(workFolderAtom)
  const toast = useToast()
  // Senza cartella restano solo le voci della sezione (es. la shell del Terminale).
  const hasDir = dir.trim() !== ''

  /** Cambia sezione con questa cartella come cartella di lavoro. */
  const goTo = (view: View) => () => {
    setWorkFolder(dir)
    setView(view)
  }
  const run = (action: () => Promise<void>) => () =>
    void action().catch((e: unknown) => toast('error', cleanError(e)))

  // Le voci delle sezioni Dev Hub: quella della sezione corrente non compare.
  const sectionEntries = [
    { view: 'ide', label: 'IDE', icon: FileCode2, hint: 'Esplora e correggi i file' },
    { view: 'claude', label: 'Claude Code', icon: Bot, hint: 'Avvia Claude Code nella cartella' },
    { view: 'terminal', label: 'Terminale', icon: SquareTerminal, hint: 'Shell nella cartella' },
    { view: 'git', label: 'Git', icon: GitBranch, hint: 'Stato, commit e sincronizzazione' },
  ] as const

  const openIn: MenuGroup[] = [
    {
      title: 'In Dev Hub',
      items: sectionEntries
        .filter((s) => s.view !== current)
        .map(({ view, label, icon, hint }) => ({ label, icon, hint, onSelect: goTo(view) })),
    },
    {
      title: 'Fuori da Dev Hub',
      items: [
        {
          label: 'VS Code',
          icon: Code2,
          onSelect: run(() => window.desktop.git.repos.openVscodeFolder(dir)),
        },
        {
          label: 'Esplora file',
          icon: FolderOpen,
          onSelect: run(() => window.desktop.git.repos.revealFolder(dir)),
        },
      ],
    },
  ]

  const folderGroups: MenuGroup[] = hasDir
    ? [
        {
          items: [
            ...(explorer
              ? [
                  {
                    label: 'Esploratore dei file',
                    icon: PanelLeft,
                    hint: 'Colonna dei file a sinistra',
                    checked: explorer.open,
                    onSelect: explorer.onToggle,
                  },
                ]
              : []),
            ...(current === 'planning'
              ? []
              : [
                  {
                    label: 'Planning',
                    icon: ListChecks,
                    hint: 'Pianifica un lavoro su questa cartella',
                    onSelect: goTo('planning'),
                  },
                ]),
          ],
        },
      ]
    : []
  const other: MenuGroup[] = [...altro, ...folderGroups]

  return (
    <div className="flex items-center gap-1">
      <MenuButton label="Apri in…" icon={ExternalLink} groups={openIn} disabled={!hasDir} />
      <MenuButton label="Altro" icon={MoreHorizontal} groups={other} disabled={other.length === 0} />
    </div>
  )
}
