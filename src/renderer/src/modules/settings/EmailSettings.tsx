import { useState } from 'react'
import { field, Label, SectionTitle, useToast } from '../../components/ui'
import { type EmailPrefs, loadEmailPrefs, saveEmailPrefs } from '../../lib/emailPrefs'
import { MailAccountsPanel } from '../mail/MailAccountsPanel'

/** Preferenze della sezione Email: valgono per questo computer. */
export function EmailSettings() {
  const toast = useToast()
  const [prefs, setPrefs] = useState<EmailPrefs>(loadEmailPrefs)

  const commit = (next: EmailPrefs) => {
    setPrefs(next)
    saveEmailPrefs(next)
  }

  return (
    <section className="space-y-3" aria-label="Email">
      <SectionTitle>Scrittura delle email</SectionTitle>
      <p className="text-slate-400 text-sm">
        La sezione Email usa la stessa chiave e lo stesso modello Anthropic dell'assistente (categoria
        Intelligenza artificiale). Qui scegli le regole fisse da applicare a ogni email.
      </p>
      <Label text="Istruzioni aggiuntive per l'AI (firma, stile, regole fisse)">
        <textarea
          className={`${field} min-h-24 resize-y`}
          rows={4}
          placeholder="Es.: Firma sempre come «Maurizio». Dai del lei ai clienti nuovi. Non usare emoji."
          value={prefs.extraPrompt}
          onChange={(e) => commit({ ...prefs, extraPrompt: e.target.value })}
          onBlur={() => toast('success', 'Preferenze email salvate.')}
        />
      </Label>
      <Label text="Termini da evitare (separati da virgola)">
        <input
          className={field}
          placeholder="Es.: problema, purtroppo, ASAP"
          value={prefs.forbiddenTerms}
          onChange={(e) => commit({ ...prefs, forbiddenTerms: e.target.value })}
        />
      </Label>
      <p className="text-slate-500 text-xs">
        Il pulsante «Controlla» segnala se uno di questi termini compare nell'email.
      </p>
      <SectionTitle>Caselle di posta</SectionTitle>
      <MailAccountsPanel />
    </section>
  )
}
