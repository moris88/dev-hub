import { CLAUDE_MODELS } from '@shared/models'
import { useAtom } from 'jotai'
import { FolderOpen, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, btnSecondary, field, Label, PageHeader, useToast } from '../../components/ui'
import { plannerDataAtom, settingsAtom } from '../../store/atoms'
import { CalendarSettings } from '../planner/ManagementViews'

export function SettingsView({ dataDir }: { dataDir: string | null }) {
  const toast = useToast()
  const [settings, setSettings] = useAtom(settingsAtom)
  const [plannerData, setPlannerData] = useAtom(plannerDataAtom)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState('')

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name)
    try {
      await fn()
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Operazione non riuscita.')
    } finally {
      setBusy('')
    }
  }

  const saveKey = (value: string) =>
    run('key', async () => {
      setSettings(await window.desktop.data.saveSettings({ aiApiKey: value }))
      setKey('')
      toast('success', value ? 'Chiave salvata.' : 'Chiave rimossa.')
    })

  const saveReminders = (patch: Partial<typeof settings.reminders>) =>
    run('reminders', async () => {
      const next = { ...settings.reminders, ...patch }
      setSettings(await window.desktop.data.saveSettings({ reminders: next }))
      toast('success', 'Impostazioni salvate.')
    })

  const changeDir = () =>
    run('dir', async () => {
      const dir = await window.desktop.app.pickDirectory()
      if (dir) await window.desktop.app.setDataDir(dir)
    })

  const exportZip = () =>
    run('export', async () => {
      const r = await window.desktop.backup.exportZip()
      if (r.message) toast(r.ok ? 'success' : 'error', r.message)
    })

  const importZip = () =>
    run('import', async () => {
      if (
        !window.confirm(
          'Importando uno ZIP i dati attuali vengono sostituiti (ne resta una copia in backups/). Continuare?',
        )
      )
        return
      const r = await window.desktop.backup.importZip()
      if (r.message) toast(r.ok ? 'success' : 'error', r.message)
    })

  return (
    <div className="h-full overflow-y-auto px-6 py-5">
      <div className="max-w-4xl space-y-8">
        <PageHeader title="Impostazioni" />
        <section className="space-y-3" aria-label="Cartella dati">
          <h2 className="font-semibold text-slate-200">Cartella dati</h2>
          <p className="text-slate-400 text-sm">
            Tutti i dati sono file JSON in questa cartella: puoi metterla su OneDrive/Dropbox o farne il
            backup.
          </p>
          <code className="block break-all border border-slate-800 bg-slate-900 px-3 py-2 text-slate-200 text-sm">
            {dataDir ?? '—'}
          </code>
          <div className="flex gap-2">
            <button
              type="button"
              className={btnSecondary}
              disabled={busy === 'dir'}
              onClick={() => void changeDir()}
            >
              Cambia cartella…
            </button>
            <button
              type="button"
              className={btnSecondary}
              onClick={() => void window.desktop.app.openDataDir()}
            >
              <FolderOpen size={15} /> Apri in Esplora file
            </button>
          </div>
        </section>
        <section className="space-y-3" aria-label="Anthropic">
          <h2 className="font-semibold text-slate-200">Intelligenza artificiale (Anthropic)</h2>
          <p className="text-slate-400 text-sm">
            La chiave è salvata in chiaro in <code>settings.json</code> nella cartella dati e usata solo dal
            processo principale. Stato:{' '}
            {settings.ai.hasKey ? (
              <span className="text-emerald-400">chiave presente</span>
            ) : (
              <span className="text-amber-400">nessuna chiave</span>
            )}
            .
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              autoComplete="off"
              className={field}
              placeholder="sk-ant-…"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              aria-label="Chiave API Anthropic"
            />
            <button
              type="button"
              className={btnPrimary}
              disabled={!key.trim() || busy === 'key'}
              onClick={() => void saveKey(key.trim())}
            >
              Salva
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btnSecondary}
              disabled={!settings.ai.hasKey || busy === 'test'}
              onClick={() =>
                void run('test', async () => {
                  const r = await window.desktop.ai.testKey()
                  toast(r.ok ? 'success' : 'error', r.message)
                })
              }
            >
              {busy === 'test' && <Loader2 size={15} className="animate-spin" />} Verifica chiave
            </button>
            {settings.ai.hasKey && (
              <button type="button" className={btnSecondary} onClick={() => void saveKey('')}>
                Rimuovi chiave
              </button>
            )}
          </div>
          <Label text="Modello">
            <select
              className={`${field} max-w-sm`}
              value={settings.ai.model}
              onChange={(e) =>
                void run('model', async () =>
                  setSettings(await window.desktop.data.saveSettings({ aiModel: e.target.value })),
                )
              }
            >
              {CLAUDE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </Label>
        </section>
        <section className="space-y-3" aria-label="Esporta e importa">
          <h2 className="font-semibold text-slate-200">Esporta e importa</h2>
          <p className="text-slate-400 text-sm">
            Esporta crea uno ZIP con tutti i JSON dell'app (compresa la chiave API, quindi non condividerlo).
            Importa sceglie uno ZIP, sostituisce i dati attuali e ricarica tutto; prima copia i dati correnti
            in <code>backups/</code>.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btnPrimary}
              disabled={busy === 'export'}
              onClick={() => void exportZip()}
            >
              Esporta ZIP…
            </button>
            <button
              type="button"
              className={btnSecondary}
              disabled={busy === 'import'}
              onClick={() => void importZip()}
            >
              Importa ZIP…
            </button>
          </div>
        </section>
        <section aria-label="Aggiornamenti" className="border-slate-800 border-t pt-8">
          <h2 className="mb-1 font-semibold text-slate-100">Aggiornamenti</h2>
          <p className="mb-4 max-w-2xl text-slate-500 text-sm">
            Dev Hub cerca nuove versioni tra le release GitHub all'avvio e ogni 6 ore, le scarica da solo e ti
            chiede se riavviare. Funziona nell'app installata, non in sviluppo.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-slate-300 text-sm">
              <input
                type="checkbox"
                checked={settings.autoUpdate}
                onChange={(e) =>
                  void run('autoUpdate', async () =>
                    setSettings(await window.desktop.data.saveSettings({ autoUpdate: e.target.checked })),
                  )
                }
              />
              Controlla gli aggiornamenti automaticamente
            </label>
            <button
              type="button"
              className={btnSecondary}
              disabled={busy === 'update'}
              onClick={() =>
                void run('update', async () => {
                  const r = await window.desktop.updates.check()
                  toast(r.ok ? 'success' : 'error', r.message)
                })
              }
            >
              {busy === 'update' ? <Loader2 size={14} className="animate-spin" /> : null} Controlla ora
            </button>
          </div>
        </section>
        <section aria-label="Promemoria e cattura rapida" className="border-slate-800 border-t pt-8">
          <h2 className="mb-1 font-semibold text-slate-100">Promemoria e cattura rapida</h2>
          <p className="mb-4 max-w-2xl text-slate-500 text-sm">
            Notifiche di Windows per i task con «Avvisami» e per le call, attive finché Dev Hub è in
            esecuzione (anche ridotto nell'area di notifica). La scorciatoia globale apre una mini finestra
            per annotare al volo.
          </p>
          <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-slate-300 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={settings.reminders.enabled}
                onChange={(e) => saveReminders({ enabled: e.target.checked })}
              />
              Notifiche attive (scadenze di task e note, call)
            </label>
            <Label text="Avvisa le call (minuti prima)">
              <input
                type="number"
                min={0}
                max={120}
                className={field}
                defaultValue={settings.reminders.meetingLeadMinutes}
                onBlur={(e) =>
                  saveReminders({
                    meetingLeadMinutes: Math.min(120, Math.max(0, Number(e.target.value) || 0)),
                  })
                }
              />
            </Label>
            <Label text="Ora delle scadenze con sola data (0-23)">
              <input
                type="number"
                min={0}
                max={23}
                className={field}
                defaultValue={settings.reminders.dueHour}
                onBlur={(e) =>
                  saveReminders({ dueHour: Math.min(23, Math.max(0, Number(e.target.value) || 0)) })
                }
              />
            </Label>
            <label className="flex items-center gap-2 text-slate-300 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={settings.reminders.quickCapture}
                onChange={(e) => saveReminders({ quickCapture: e.target.checked })}
              />
              Cattura rapida con scorciatoia globale
            </label>
            <Label text="Scorciatoia (es. CommandOrControl+Alt+N)">
              <input
                className={field}
                defaultValue={settings.reminders.quickShortcut}
                onBlur={(e) =>
                  e.target.value.trim() && saveReminders({ quickShortcut: e.target.value.trim() })
                }
              />
            </Label>
          </div>
        </section>
        <section aria-label="Calendario" className="border-slate-800 border-t pt-8">
          <CalendarSettings
            key={JSON.stringify(plannerData.settings)}
            settings={plannerData.settings}
            onChange={(next) => {
              setPlannerData((current) => ({ ...current, settings: next }))
              toast('success', 'Impostazioni del calendario salvate.')
            }}
          />
        </section>
      </div>
    </div>
  )
}
