import { applyCompletion, type CompletionItem, completionsAt } from '@shared/ide-completion'
import { matchesShortcut } from '@shared/shortcuts'
import { type KeyboardEvent, useState } from 'react'
import { useShortcuts } from './useShortcuts'

/** Altezza di una riga dell'editor (`leading-5`). */
const LINE_PX = 20

export interface Popup {
  items: CompletionItem[]
  index: number
  /** Inizio del prefisso da sostituire. */
  from: number
  /** Riga (da 1) e colonna del cursore, per posizionare il menu. */
  line: number
  col: number
  /** Distanza dall'alto dell'editor, già corretta per lo scorrimento. */
  top: number
}

interface Options {
  textarea: () => HTMLTextAreaElement | null
  /** Distanza dall'alto della riga n (da 1) nel livello colorato. */
  lineTop: (line: number) => number
  onChange: (text: string) => void
}

const countLines = (text: string, caret: number): number => {
  let n = 1
  for (let i = 0; i < caret && i < text.length; i++) if (text.charCodeAt(i) === 10) n++
  return n
}

/**
 * Suggerimenti mentre si scrive nell'editor: il menu si apre al primo carattere di una parola e dopo il punto,
 * con frecce, Invio/Tab per accettare, Esc per chiudere, Ctrl+Spazio per aprirlo a mano.
 */
export function useCodeCompletion({ textarea, lineTop, onChange }: Options) {
  const shortcuts = useShortcuts()
  const [popup, setPopup] = useState<Popup | null>(null)

  const show = (text: string, caret: number, force: boolean) => {
    const { from, items } = completionsAt(text, caret, force)
    if (items.length === 0) return setPopup(null)
    const line = countLines(text, caret)
    const col = caret - (text.lastIndexOf('\n', caret - 1) + 1)
    const scroll = textarea()?.scrollTop ?? 0
    setPopup({
      items,
      index: 0,
      from,
      line,
      col,
      top: lineTop(line) - scroll + LINE_PX,
    })
  }

  const accept = (text: string, index: number) => {
    const el = textarea()
    const item = popup?.items[index]
    if (!popup || !item || !el) return
    const r = applyCompletion(text, el.selectionStart, popup.from, item.label)
    setPopup(null)
    onChange(r.text)
    requestAnimationFrame(() => textarea()?.setSelectionRange(r.caret, r.caret))
  }

  /** Dopo ogni modifica del testo: aggiorna o chiude il menu. */
  const onInput = (text: string, caret: number) => show(text, caret, false)

  /** Ritorna true se il tasto l'ha gestito (il chiamante non lo inoltra oltre). */
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>, text: string): boolean => {
    if (matchesShortcut(e, shortcuts.suggest)) {
      e.preventDefault()
      show(text, e.currentTarget.selectionStart, true)
      return true
    }
    if (!popup) return false
    const n = popup.items.length
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setPopup({ ...popup, index: (popup.index + step + n) % n })
      return true
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault()
      accept(text, popup.index)
      return true
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      setPopup(null)
      return true
    }
    // muovere il cursore con le frecce laterali chiude il menu
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) setPopup(null)
    return false
  }

  return {
    popup,
    onInput,
    onKey,
    close: () => setPopup(null),
    pick: (text: string, index: number) => accept(text, index),
    select: (index: number) => popup && setPopup({ ...popup, index }),
  }
}
