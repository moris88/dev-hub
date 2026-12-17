import { applyMarkdown, type MarkdownAction } from '@shared/markdownEdit'
import { shortcutLabel } from '@shared/shortcuts'
import {
  Bold,
  Code,
  Heading2,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Quote,
  Strikethrough,
} from 'lucide-react'
import type { RefObject } from 'react'
import { useShortcuts } from '../lib/useShortcuts'

const BUTTONS: { action: MarkdownAction; label: string; icon: typeof Bold; shortcut?: 'bold' | 'italic' }[] =
  [
    { action: 'bold', label: 'Grassetto', icon: Bold, shortcut: 'bold' },
    { action: 'italic', label: 'Corsivo', icon: Italic, shortcut: 'italic' },
    { action: 'strike', label: 'Barrato', icon: Strikethrough },
    { action: 'heading', label: 'Titolo', icon: Heading2 },
    { action: 'bullet', label: 'Elenco puntato', icon: List },
    { action: 'numbered', label: 'Elenco numerato', icon: ListOrdered },
    { action: 'task', label: 'Elenco di attività', icon: ListChecks },
    { action: 'quote', label: 'Citazione', icon: Quote },
    { action: 'code', label: 'Codice', icon: Code },
    { action: 'link', label: 'Link', icon: Link2 },
  ]

/** Applica un'azione Markdown alla selezione del textarea e riposiziona il cursore. */
export function runMarkdownAction(
  area: HTMLTextAreaElement | null,
  value: string,
  action: MarkdownAction,
  onChange: (text: string) => void,
): void {
  if (!area) return
  const result = applyMarkdown(value, area.selectionStart, area.selectionEnd, action)
  onChange(result.text)
  requestAnimationFrame(() => {
    area.focus()
    area.setSelectionRange(result.start, result.end)
  })
}

export function MarkdownToolbar({
  areaRef,
  value,
  onChange,
}: {
  areaRef: RefObject<HTMLTextAreaElement | null>
  value: string
  onChange: (text: string) => void
}) {
  const shortcuts = useShortcuts()
  return (
    <div role="toolbar" aria-label="Formattazione Markdown" className="mt-1.5 flex flex-wrap gap-1">
      {BUTTONS.map(({ action, label, icon: Icon, shortcut }) => (
        <button
          key={action}
          type="button"
          title={shortcut ? `${label} (${shortcutLabel(shortcuts[shortcut])})` : label}
          aria-label={label}
          // onMouseDown: il textarea non deve perdere la selezione prima del click.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runMarkdownAction(areaRef.current, value, action, onChange)}
          className="border border-slate-700 p-1.5 text-slate-300 hover:border-slate-500 hover:text-white"
        >
          <Icon size={14} />
        </button>
      ))}
    </div>
  )
}
