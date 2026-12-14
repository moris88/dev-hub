import { DEFAULT_SIGNATURE_HTML, escapeHtml } from '@shared/email/signature'
import { useAtom, useAtomValue } from 'jotai'
import { useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { btnSecondary, field, Label, SectionTitle, useToast } from '../../components/ui'
import { AUTO_REFRESH_OPTIONS, type EmailPrefs, loadEmailPrefs, saveEmailPrefs } from '../../lib/emailPrefs'
import { useNow } from '../../lib/useNow'
import { mailAccountsAtom, mailLastSyncAtom, settingsAtom } from '../../store/atoms'
import { MailAccountsPanel } from '../mail/MailAccountsPanel'

/** Preferenze della sezione Email: valgono per questo computer, tranne le immagini (impostazioni dell'app). */
export function EmailSettings() {
  const toast = useToast()
  const [prefs, setPrefs] = useState<EmailPrefs>(loadEmailPrefs)
  const accounts = useAtomValue(mailAccountsAtom)
  const [settings, setSettings] = useAtom(settingsAtom)

  const commit = (next: EmailPrefs) => {
    setPrefs(next)
    saveEmailPrefs(next)
  }

  const setMailImages = async (mailImages: boolean) => {
    try {
      setSettings(await window.desktop.data.saveSettings({ mailImages }))
      toast('success', 'Impostazione salvata.')
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Salvataggio non riuscito.')
    }
  }

  return (
    <section className="space-y-3" aria-label="Email">
      <SectionTitle>Immagini nelle email</SectionTitle>
      <p className="text-slate-400 text-sm">
        Con l’opzione attiva le immagini incorporate nelle email si scaricano con la posta e compaiono nel
        corpo. Se la spegni, al loro posto resta un segnaposto: l’immagine la scarichi dagli allegati
        dell’email. Le immagini prese dal web non si caricano mai: restano link, così il mittente non sa
        quando apri l’email. Vale per le email scaricate da ora in poi.
      </p>
      <label className="flex items-center gap-2 text-slate-300 text-sm">
        <Checkbox checked={settings.mailImages} onChange={(v) => void setMailImages(v)} />
        Scarica le immagini incorporate
      </label>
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
      <Label text="Firma (HTML) aggiunta alle email inviate">
        <textarea
          className={`${field} min-h-32 resize-y font-mono text-xs`}
          rows={6}
          value={prefs.signatureHtml}
          onChange={(e) => commit({ ...prefs, signatureHtml: e.target.value })}
          onBlur={() => toast('success', 'Firma salvata.')}
        />
      </Label>
      <div className="flex gap-2">
        <button
          type="button"
          className={btnSecondary}
          onClick={() => commit({ ...prefs, signatureHtml: DEFAULT_SIGNATURE_HTML })}
        >
          Ripristina firma predefinita
        </button>
      </div>
      <iframe
        title="Anteprima firma"
        sandbox=""
        srcDoc={`<div style="font-family: sans-serif">${prefs.signatureHtml || escapeHtml('(firma vuota)')}</div>`}
        className="h-64 w-full border border-slate-800 bg-white"
      />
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
      <Label text="Aggiornamento automatico">
        <select
          className={field}
          value={prefs.autoRefreshMinutes}
          onChange={(e) => commit({ ...prefs, autoRefreshMinutes: Number(e.target.value) })}
        >
          {AUTO_REFRESH_OPTIONS.map((min) => (
            <option key={min} value={min}>
              {min === 0 ? 'Disattivato' : `Ogni ${min} minuti`}
            </option>
          ))}
        </select>
        <NextSyncCountdown minutes={prefs.autoRefreshMinutes} />
      </Label>
      <label className="flex items-center gap-2 text-slate-300 text-sm">
        <Checkbox checked={prefs.notifyNewMail} onChange={(v) => commit({ ...prefs, notifyNewMail: v })} />
        Notifica di sistema quando arrivano nuove email
      </label>
      <Label text="Casella predefinita in Posta">
        <select
          className={field}
          value={prefs.defaultMailAccountId}
          onChange={(e) => commit({ ...prefs, defaultMailAccountId: e.target.value })}
        >
          <option value="">La prima della lista</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.user})
            </option>
          ))}
        </select>
      </Label>
      <MailAccountsPanel />
    </section>
  )
}

const two = (n: number): string => String(n).padStart(2, '0')

/** Quanto manca al prossimo controllo automatico della posta, e quando è avvenuto l'ultimo. */
function NextSyncCountdown({ minutes }: { minutes: number }) {
  const last = useAtomValue(mailLastSyncAtom)
  const now = useNow(1000, minutes > 0)
  if (minutes <= 0) return <p className="text-slate-500 text-xs">Aggiornamento automatico disattivato.</p>
  if (last === 0) return <p className="text-slate-500 text-xs">Il primo controllo partirà a breve.</p>
  const lastAt = new Date(last)
  const left = Math.ceil((last + minutes * 60_000 - now.getTime()) / 1000)
  return (
    <div className="space-y-0.5 text-xs">
      <p className="font-mono text-sky-300 tabular-nums" aria-live="off">
        {left > 0
          ? `Prossimo controllo tra ${two(Math.floor(left / 60))}:${two(left % 60)}`
          : 'Controllo in corso…'}
      </p>
      <p className="text-slate-500">
        Ultimo controllo alle {two(lastAt.getHours())}:{two(lastAt.getMinutes())}:{two(lastAt.getSeconds())}
      </p>
    </div>
  )
}
