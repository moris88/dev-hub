import { Smile } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { iconBtn } from '../../components/ui'

/** Emoji comuni nei commit (stile gitmoji), con il significato. */
export const EMOJIS: [string, string][] = [
  ['✨', 'Nuova funzione'],
  ['🐛', 'Correzione di un bug'],
  ['🚑️', 'Correzione urgente'],
  ['♻️', 'Refactoring'],
  ['📝', 'Documentazione'],
  ['🎨', 'Struttura o formattazione'],
  ['⚡️', 'Prestazioni'],
  ['✅', 'Test'],
  ['🔧', 'Configurazione'],
  ['⬆️', 'Aggiornamento dipendenze'],
  ['🔒️', 'Sicurezza'],
  ['🔥', 'Rimozione di codice o file'],
  ['💄', 'Interfaccia e stili'],
  ['🚀', 'Rilascio'],
  ['🏷️', 'Tipi'],
  ['🚧', 'Lavori in corso'],
  ['👷', 'CI'],
  ['⏪️', 'Annullamento modifiche'],
  ['🌐', 'Traduzioni'],
  ['💡', 'Commenti'],
  ['🎉', 'Inizio progetto'],
  ['💥', 'Breaking change'],
  ['🩹', 'Correzione minore'],
  ['🚨', 'Avvisi del linter'],
  ['✏️', 'Refusi'],
  ['💚', 'CI riparata'],
  ['📌', 'Dipendenze bloccate'],
  ['➕', 'Dipendenza aggiunta'],
  ['➖', 'Dipendenza rimossa'],
  ['⬇️', 'Downgrade dipendenze'],
  ['📦️', 'Pacchetti o build'],
  ['🔖', 'Tag di versione'],
  ['🔀', 'Merge'],
  ['🚚', 'Spostamento o rinomina'],
  ['📄', 'Licenza'],
  ['🍱', 'Asset'],
  ['♿️', 'Accessibilità'],
  ['💬', 'Testi'],
  ['🗃️', 'Database'],
  ['🔊', 'Log aggiunti'],
  ['🔇', 'Log rimossi'],
  ['👥', 'Collaboratori'],
  ['🚸', 'Esperienza utente'],
  ['🏗️', 'Architettura'],
  ['📱', 'Responsive'],
  ['🤡', 'Mock'],
  ['🥚', 'Easter egg'],
  ['🙈', '.gitignore'],
  ['📸', 'Snapshot'],
  ['⚗️', 'Esperimenti'],
  ['🔍️', 'SEO'],
  ['🌱', 'Seed'],
  ['🚩', 'Feature flag'],
  ['🥅', 'Gestione errori'],
  ['💫', 'Animazioni'],
  ['🗑️', 'Deprecazione'],
  ['🛂', 'Autorizzazioni'],
  ['🧐', 'Analisi dati'],
  ['⚰️', 'Codice morto'],
  ['🧪', 'Test che fallisce'],
  ['👔', 'Logica di business'],
  ['🩺', 'Health check'],
  ['🧱', 'Infrastruttura'],
  ['🧑‍💻', 'Esperienza sviluppatore'],
  ['💸', 'Sponsorizzazioni'],
  ['🧵', 'Concorrenza'],
  ['🦺', 'Validazione'],
  ['✈️', 'Offline'],
  ['🔐', 'Segreti'],
  ['🌍', 'Internazionalizzazione'],
  ['👽️', 'API esterne'],
  ['💩', 'Codice da migliorare'],
  ['🍻', 'Codice scritto da ubriachi'],
  ['🤖', 'Automazione'],
  ['🎯', 'Obiettivo'],
  ['🐳', 'Docker'],
  ['🐧', 'Linux'],
  ['☁️', 'Cloud'],
  ['🔨', 'Script di sviluppo'],
  ['⚙️', 'Impostazioni'],
  ['📈', 'Analytics'],
  ['🧹', 'Pulizia'],
  ['🗂️', 'Organizzazione file'],
  ['🖼️', 'Immagini'],
  ['🔗', 'Link'],
  ['📚', 'Guide'],
  ['💾', 'Salvataggio dati'],
  ['🧩', 'Componenti'],
  ['🪝', 'Hook'],
  ['🎛️', 'Controlli'],
  ['📊', 'Grafici'],
  ['👍', 'Ok'],
  ['👌', 'Revisione'],
  ['🙏', 'Grazie'],
  ['❤️', 'Amore'],
  ['⭐', 'In evidenza'],
  ['❗', 'Importante'],
  ['❓', 'Domanda'],
  ['⚠️', 'Attenzione'],
  ['🛑', 'Stop'],
  ['⏱️', 'Tempi'],
  ['📅', 'Date'],
  ['🔄', 'Sincronizzazione'],
  ['📤', 'Invio'],
  ['📥', 'Ricezione'],
  ['✉️', 'Email'],
  ['🔔', 'Notifiche'],
  ['🧠', 'Intelligenza artificiale'],
  ['🛠️', 'Strumenti'],
  ['🐞', 'Bug minore'],
  ['🏁', 'Completato'],
]

/** Pulsante che apre l'elenco delle emoji: la scelta passa a `onPick`. */
export function EmojiPicker({ onPick, disabled }: { onPick: (emoji: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  // Clic fuori dal selettore (anche su un altro pulsante): si chiude, senza bloccare il clic.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !root.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        className={iconBtn}
        aria-label="Inserisci emoji"
        aria-expanded={open}
        title="Inserisci emoji"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        <Smile size={14} />
      </button>
      {open && (
        <div
          role="listbox"
          aria-label="Emoji"
          className="absolute left-0 z-20 mt-1 grid max-h-64 w-72 grid-cols-6 overflow-y-auto gap-1 border border-slate-700 bg-panel p-2 shadow-lg"
          onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        >
          {EMOJIS.map(([emoji, label]) => (
            <button
              key={emoji}
              type="button"
              role="option"
              aria-selected={false}
              title={label}
              aria-label={label}
              className="p-1 text-lg hover:bg-slate-800"
              onClick={() => {
                onPick(emoji)
                setOpen(false)
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
