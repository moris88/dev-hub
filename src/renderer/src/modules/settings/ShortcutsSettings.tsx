import {
  DEFAULT_QUICK_SHORTCUT,
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  type ShortcutSettings,
} from '@shared/shortcuts'
import type { SettingsPatch } from '@shared/types'
import { useAtom } from 'jotai'
import { type ReactNode, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { ShortcutField } from '../../components/ShortcutField'
import { btnSecondary, SectionTitle, useToast } from '../../components/ui'
import { settingsAtom } from '../../store/atoms'

/** Il messaggio dell'IPC arriva con il prefisso di Electron: lo si toglie. */
const cleanError = (err: unknown) =>
  err instanceof Error
    ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
    : 'Impossibile salvare la scorciatoia.'

function ShortcutRow({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="grid gap-3 border border-slate-800 bg-panel p-4 sm:grid-cols-[1fr_auto] sm:items-center">
      <div className="space-y-1">
        <h3 className="font-medium text-slate-200 text-sm">{title}</h3>
        <p className="text-slate-400 text-xs">{text}</p>
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  )
}

/** Impostazioni → Scorciatoie: comandi dell'app, cattura rapida e comandi degli editor. */
export function ShortcutsSettings() {
  const [settings, setSettings] = useAtom(settingsAtom)
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const shortcuts = settings.shortcuts
  const quick = settings.reminders.quickShortcut

  const apply = async (patch: SettingsPatch, okText: string) => {
    setBusy(true)
    try {
      setSettings(await window.desktop.data.saveSettings(patch))
      toast('success', okText)
    } catch (err) {
      toast('error', cleanError(err))
    } finally {
      setBusy(false)
    }
  }

  /** Una combinazione è di un solo comando: se è già di un altro, non si accetta. */
  const clashWith = (accel: string, except: keyof ShortcutSettings | null): string | null => {
    const action = SHORTCUT_ACTIONS.find((a) => a.id !== except && shortcuts[a.id] === accel)
    if (action) return action.label
    return except !== null && quick === accel ? 'Avvia menu veloce' : null
  }

  const changeAction = (id: keyof ShortcutSettings, accel: string) => {
    const clash = clashWith(accel, id)
    if (clash) return toast('error', `Questa combinazione è già usata da «${clash}».`)
    void apply({ shortcuts: { ...shortcuts, [id]: accel } }, 'Scorciatoia salvata.')
  }

  const changeQuick = (accel: string) => {
    const clash = clashWith(accel, null)
    if (clash) return toast('error', `Questa combinazione è già usata da «${clash}».`)
    void apply({ reminders: { ...settings.reminders, quickShortcut: accel } }, 'Scorciatoia salvata.')
  }

  const toggleQuick = (enabled: boolean) =>
    void apply({ reminders: { ...settings.reminders, quickCapture: enabled } }, 'Impostazioni salvate.')

  const reset = () =>
    void apply(
      {
        shortcuts: { ...DEFAULT_SHORTCUTS },
        reminders: { ...settings.reminders, quickShortcut: DEFAULT_QUICK_SHORTCUT },
      },
      'Scorciatoie ripristinate.',
    )

  const actionRow = (id: keyof ShortcutSettings, label: string, text: string) => (
    <ShortcutRow key={id} title={label} text={text}>
      <ShortcutField
        label={`Scorciatoia per ${label.toLowerCase()}`}
        value={shortcuts[id]}
        onChange={(accel) => changeAction(id, accel)}
      />
    </ShortcutRow>
  )

  return (
    <section className="space-y-4" aria-label="Scorciatoie da tastiera">
      <SectionTitle>Scorciatoie da tastiera</SectionTitle>
      <p className="text-slate-400 text-sm">
        Clicca il campo di un comando e premi la combinazione da usare. Serve Ctrl o Alt insieme al tasto; Esc
        annulla. Copia, incolla, annulla e i tasti di movimento nel testo restano fissi.
      </p>
      <div className="grid gap-3">
        {SHORTCUT_ACTIONS.filter((a) => a.group === 'app').map((a) => actionRow(a.id, a.label, a.text))}
        <ShortcutRow
          title="Avvia menu veloce"
          text="Apre la mini finestra per annotare al volo. È globale: funziona anche con Dev Hub in background. Se un'altra app usa già la combinazione, non viene accettata."
        >
          <label className="flex items-center gap-2 text-slate-300 text-sm">
            <Checkbox checked={settings.reminders.quickCapture} onChange={toggleQuick} />
            Attiva
          </label>
          <ShortcutField
            label="Scorciatoia per avviare il menu veloce"
            value={quick}
            onChange={changeQuick}
          />
        </ShortcutRow>
      </div>
      <SectionTitle>Testo e codice</SectionTitle>
      <div className="grid gap-3">
        {SHORTCUT_ACTIONS.filter((a) => a.group === 'editor').map((a) => actionRow(a.id, a.label, a.text))}
      </div>
      <button type="button" className={btnSecondary} disabled={busy} onClick={reset}>
        Ripristina predefinite
      </button>
    </section>
  )
}
