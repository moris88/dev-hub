import { COMMIT_TYPES, MAX_SUBJECT_LENGTH, validateConventional } from '@shared/git-commit'
import { composeTemplateMessage, scopeSuggestions } from '@shared/git-commit-compose'
import { useRef, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { btnPrimary, btnSecondary, field, Modal } from '../../components/ui'
import { EMOJIS } from './EmojiPicker'

const NO_SCOPE = ''
const OTHER_SCOPE = '__altro__'

/** Significato di ogni tipo, come nelle Conventional Commits del progetto. */
const TYPE_HELP: Record<(typeof COMMIT_TYPES)[number], string> = {
  feat: 'nuova funzione per chi usa l’app',
  fix: 'correzione di un bug',
  docs: 'sola documentazione (README, guide, commenti)',
  style: 'formattazione, spazi, punti e virgole: nessun cambio di logica',
  refactor: 'riorganizzazione del codice senza cambi di comportamento',
  test: 'aggiunta o correzione di test',
  chore: 'manutenzione: dipendenze, configurazione, script',
  perf: 'miglioramento delle prestazioni',
  ci: 'configurazione dell’integrazione continua (workflow)',
  revert: 'annullamento di un commit precedente',
  build: 'sistema di build o dipendenze di sviluppo',
}

/** Guida: come si compila il messaggio e le regole Conventional Commits. */
function ComposeGuide() {
  return (
    <details className="border border-slate-800 p-3 text-slate-300 text-xs">
      <summary className="cursor-pointer font-medium text-slate-200 text-sm">
        Come compilare il messaggio
      </summary>
      <div className="mt-3 space-y-3 text-slate-400">
        <section className="space-y-1">
          <h4 className="font-medium text-slate-300">Formato</h4>
          <p className="font-mono text-slate-200">tipo(ambito)!: descrizione</p>
          <p>
            Il tipo è obbligatorio. L’ambito è facoltativo e indica la parte toccata (es. <code>git</code>,{' '}
            <code>ui</code>). Il <code>!</code> segna una modifica incompatibile con la versione precedente.
          </p>
        </section>

        <section className="space-y-1">
          <h4 className="font-medium text-slate-300">Tipi ammessi</h4>
          <ul className="grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
            {COMMIT_TYPES.map((t) => (
              <li key={t}>
                <b className="font-mono text-slate-300">{t}</b>: {TYPE_HELP[t]}
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-1">
          <h4 className="font-medium text-slate-300">Regole della prima riga (titolo)</h4>
          <ul className="list-disc space-y-0.5 pl-5">
            <li>Massimo {MAX_SUBJECT_LENGTH} caratteri, tipo compreso.</li>
            <li>Niente punto finale.</li>
            <li>
              Consigliato: all’imperativo presente, come «aggiungi», «correggi», «sposta» (non «aggiunto»).
            </li>
            <li>Dice cosa cambia, non come: «correggi il login con email», non «modificato auth.ts».</li>
          </ul>
        </section>

        <section className="space-y-1">
          <h4 className="font-medium text-slate-300">Descrizione e corpo</h4>
          <ul className="list-disc space-y-0.5 pl-5">
            <li>Una riga vuota separa il titolo dal resto.</li>
            <li>Il corpo spiega il perché e, se serve, come verificare. È facoltativo.</li>
            <li>Una modifica incompatibile va scritta nel corpo come «BREAKING CHANGE: …».</li>
          </ul>
        </section>

        <section className="space-y-1">
          <h4 className="font-medium text-slate-300">Esempi</h4>
          <pre className="whitespace-pre-wrap border border-slate-800 bg-slate-950 p-2 font-mono text-slate-300">
            {
              'feat(git): aggiungi i modelli di commit\n\nPerché: il titolo era lasciato a caso.\n\nfix(ui): correggi il menu che si chiudeva\n\nfeat(api)!: cambia il formato della risposta\n\nBREAKING CHANGE: il campo «id» ora è una stringa.'
            }
          </pre>
        </section>
      </div>
    </details>
  )
}

/** Popup da un modello di commit: tipo, ambito (lista), titolo e descrizione modificabili, con emoji. */
export function CommitComposer({
  initialType,
  stagedPaths,
  onConfirm,
  onClose,
}: {
  initialType: string
  stagedPaths: string[]
  onConfirm: (message: string) => void
  onClose: () => void
}) {
  const [type, setType] = useState(initialType)
  const [scopeChoice, setScopeChoice] = useState(NO_SCOPE)
  const [customScope, setCustomScope] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  // Non spuntata per default: la modifica incompatibile va dichiarata di proposito.
  const [breaking, setBreaking] = useState(false)
  const subjectRef = useRef<HTMLInputElement>(null)

  const scopes = scopeSuggestions(type, stagedPaths)
  const scope = scopeChoice === OTHER_SCOPE ? customScope.trim() : scopeChoice
  const message = composeTemplateMessage({ type, scope, subject, body, breaking })
  const check = subject.trim() ? validateConventional(message) : null
  const canConfirm = subject.trim() !== '' && check !== null && check.ok

  /** Inserisce l'emoji nel titolo, dove si trova il cursore. */
  function insertEmoji(emoji: string) {
    const el = subjectRef.current
    const start = el?.selectionStart ?? subject.length
    const end = el?.selectionEnd ?? subject.length
    setSubject(`${subject.slice(0, start)}${emoji} ${subject.slice(end)}`)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + emoji.length + 1, start + emoji.length + 1)
    })
  }

  return (
    <Modal
      title="Componi il messaggio"
      wide
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={!canConfirm}
            onClick={() => onConfirm(message)}
          >
            Inserisci nel messaggio
          </button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <ComposeGuide />

        <label className="flex items-center gap-2 text-slate-300 text-xs">
          <Checkbox checked={breaking} onChange={(v) => setBreaking(v)} label="Modifica incompatibile" />
          Modifica incompatibile (aggiunge <code>!</code> dopo il tipo)
        </label>

        <div className="grid gap-3 md:grid-cols-[12rem_1fr]">
          <label className="block space-y-1">
            <span className="font-medium text-slate-300 text-xs">Tipo</span>
            <select className={field} value={type} onChange={(e) => setType(e.target.value)}>
              {COMMIT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-1">
            <label className="block space-y-1">
              <span className="font-medium text-slate-300 text-xs">Ambito</span>
              <select className={field} value={scopeChoice} onChange={(e) => setScopeChoice(e.target.value)}>
                <option value={NO_SCOPE}>Nessun ambito</option>
                {scopes.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
                <option value={OTHER_SCOPE}>Altro…</option>
              </select>
            </label>
            {scopeChoice === OTHER_SCOPE && (
              <input
                className={field}
                aria-label="Ambito personalizzato"
                placeholder="es. login"
                value={customScope}
                onChange={(e) => setCustomScope(e.target.value)}
              />
            )}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block space-y-1">
            <span className="font-medium text-slate-300 text-xs">
              Titolo <span className="text-amber-200">(obbligatorio)</span>
            </span>
            <input
              ref={subjectRef}
              required
              aria-required="true"
              className={field}
              placeholder="aggiungi il filtro per data"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </label>
          {!subject.trim() && (
            <p className="text-amber-200 text-xs">
              Il titolo è obbligatorio: scrivilo per inserire il messaggio.
            </p>
          )}
          <details className="border border-slate-800 p-2">
            <summary className="cursor-pointer text-slate-400 text-xs">Inserisci emoji nel titolo</summary>
            <div
              role="group"
              aria-label="Emoji"
              className="mt-2 grid max-h-40 grid-cols-12 gap-0.5 overflow-y-auto"
            >
              {EMOJIS.map(([emoji, label]) => (
                <button
                  key={emoji}
                  type="button"
                  title={label}
                  aria-label={label}
                  className="p-1 text-base hover:bg-slate-800"
                  onClick={() => insertEmoji(emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </details>
        </div>

        <label className="block space-y-1">
          <span className="font-medium text-slate-300 text-xs">Descrizione (facoltativa)</span>
          <textarea
            rows={4}
            className={`${field} resize-none`}
            placeholder="perché serve la modifica e come verificarla"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>

        <div className="space-y-1">
          <span className="font-medium text-slate-300 text-xs">Anteprima</span>
          <pre className="whitespace-pre-wrap border border-slate-800 bg-slate-950 p-3 font-mono text-slate-200 text-xs">
            {subject.trim() ? message : 'Scrivi un titolo per vedere il messaggio.'}
          </pre>
          {check && !check.ok && (
            <ul className="list-disc pl-5 text-amber-200 text-xs">
              {check.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  )
}
