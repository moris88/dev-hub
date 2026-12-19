import { Check, ChevronDown, type LucideIcon } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { SwitchTrack } from './Switch'
import { btnSecondary } from './ui'

export interface MenuEntry {
  label: string
  icon: LucideIcon
  onSelect: () => void
  /** Spiegazione breve sotto la voce. */
  hint?: string
  /** Contenuto a destra (es. un contatore). */
  extra?: ReactNode
  disabled?: boolean
  /** Voce con interruttore: mostra lo switch e il menu resta aperto quando cambia. */
  checked?: boolean
  /** Voce di una scelta singola (radio): mostra la spunta se scelta; il menu si chiude. */
  selected?: boolean
}

export interface MenuGroup {
  title?: string
  items: MenuEntry[]
}

/** Una voce di menu: la usano il menu «Altro» e il menu del tasto destro, così hanno lo stesso stile. */
export const menuItemClass =
  'flex w-full items-start gap-2.5 px-3 py-2 text-left text-slate-300 text-sm hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50'

/** Riga solo informativa dentro un menu (non cliccabile): stesso spazio e icona delle voci. */
export const menuInfoClass = 'flex items-start gap-2.5 px-3 py-2 text-left text-slate-300 text-sm'

/** Titolo di un gruppo di voci nel menu. */
export const menuGroupTitleClass = 'px-3 pt-1 pb-0.5 text-[10px] text-slate-500 uppercase tracking-wide'

/** Pannello di un menu: bordo, sfondo, ombra e apertura animata (senza larghezza né posizione). */
export const menuPanelBase = 'menu-in border border-slate-700 bg-slate-950 py-1 shadow-xl'

/** Pannello di un menu a tendina, con la sua larghezza. */
export const menuPanelClass = `z-30 w-72 ${menuPanelBase}`

/** Gruppi di voci con titoli e separatori: il contenuto di un pannello di menu. `onDone` (se c'è) chiude il menu prima dell'azione. */
export function MenuGroupsList({ groups, onDone }: { groups: MenuGroup[]; onDone?: () => void }) {
  return (
    <>
      {groups.map((g, gi) => (
        <div key={g.title ?? gi} className={gi > 0 ? 'mt-1 border-slate-800 border-t pt-1' : ''}>
          {g.title && <div className={menuGroupTitleClass}>{g.title}</div>}
          {g.items.map((i) => {
            const body = (
              <>
                <i.icon size={15} className="mt-0.5 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1">
                  <span className="block">{i.label}</span>
                  {i.hint && <span className="block text-slate-500 text-xs">{i.hint}</span>}
                </span>
                {i.extra}
              </>
            )
            if (i.selected !== undefined)
              return (
                <button
                  key={i.label}
                  type="button"
                  role="menuitemradio"
                  aria-checked={i.selected}
                  className={menuItemClass}
                  disabled={i.disabled}
                  onClick={() => {
                    onDone?.()
                    i.onSelect()
                  }}
                >
                  {body}
                  {i.selected && <Check size={15} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden />}
                </button>
              )
            return i.checked === undefined ? (
              <button
                key={i.label}
                type="button"
                role="menuitem"
                className={menuItemClass}
                disabled={i.disabled}
                onClick={() => {
                  onDone?.()
                  i.onSelect()
                }}
              >
                {body}
              </button>
            ) : (
              <button
                key={i.label}
                type="button"
                role="menuitemcheckbox"
                aria-checked={i.checked}
                className={menuItemClass}
                disabled={i.disabled}
                onClick={i.onSelect}
              >
                {body}
                <SwitchTrack on={i.checked} />
              </button>
            )
          })}
        </div>
      ))}
    </>
  )
}

/** Bottone che apre un menu di azioni raggruppate; si chiude con clic fuori, Esc o dopo la scelta. */
export function MenuButton({
  label,
  icon: Icon,
  groups,
  align = 'right',
  badge,
  disabled = false,
  title,
  iconOnly = false,
}: {
  label: string
  icon: LucideIcon
  groups: MenuGroup[]
  align?: 'left' | 'right'
  /** Contenuto accanto all'etichetta del bottone (es. commit da inviare). */
  badge?: ReactNode
  disabled?: boolean
  title?: string
  /** Solo icona (il nome resta come aria-label): per barre strette. */
  iconOnly?: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (e.target instanceof Node && !ref.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className={btnSecondary}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        title={title}
        aria-label={iconOnly ? label : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {iconOnly ? (
          <Icon size={14} />
        ) : (
          <>
            <Icon size={14} /> {label} {badge} <ChevronDown size={14} className="text-slate-500" />
          </>
        )}
      </button>
      {open && (
        <div
          role="menu"
          aria-label={label}
          className={`absolute top-full mt-1 ${menuPanelClass} ${align === 'right' ? 'right-0' : 'left-0'}`}
        >
          <MenuGroupsList groups={groups} onDone={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}
