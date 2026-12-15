import { MAX_SYSTEM_PROMPT } from '@shared/system-prompt'
import { useAtom } from 'jotai'
import {
  Bell,
  CalendarDays,
  Database,
  FolderOpen,
  GitBranch,
  Globe,
  Loader2,
  Mail,
  Mic,
  Palette,
  PanelLeft,
  Paperclip,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import {
  askConfirm,
  btnDanger,
  btnPrimary,
  btnSecondary,
  field,
  Label,
  navItem,
  PageHeader,
  SectionTitle,
  useToast,
} from '../../components/ui'
import { useAiEngine } from '../../lib/useAiEngine'
import { plannerDataAtom, type SettingsCategory, settingsAtom, settingsCategoryAtom } from '../../store/atoms'
import { AttachmentsView } from '../attachments/AttachmentsView'
import { BrowserSettings } from '../browser/BrowserSettings'
import { CalendarSettings } from '../planner/ManagementViews'
import { TrashView, useTrashCount } from '../trash/TrashView'
import { AiEngineDefault } from './AiEngineDefault'
import { AppearanceSettings } from './AppearanceSettings'
import { EmailSettings } from './EmailSettings'
import { GitSettingsPanel } from './GitSettings'
import { GoogleCalendarSettings } from './GoogleCalendarSettings'
import { ReleaseNotes } from './ReleaseNotes'
import { SidebarSettings } from './SidebarSettings'
import { TranscribeSettingsPanel } from './TranscribeSettingsPanel'
import { TraySettings } from './TraySettings'
import { UsageSettings } from './UsageSettings'
import { useClaudeModels } from './useClaudeModels'

const CATEGORIES: {
  id: SettingsCategory
  label: string
  icon: typeof Palette
}[] = [
  { id: 'appearance', label: 'Aspetto', icon: Palette },
  { id: 'general', label: 'Generale', icon: Settings2 },
  { id: 'sidebar', label: 'Sidebar', icon: PanelLeft },
  { id: 'browser', label: 'Browser', icon: Globe },
  { id: 'notifications', label: 'Notifiche', icon: Bell },
  { id: 'calendar', label: 'Calendario', icon: CalendarDays },
  { id: 'ai', label: 'Intelligenza artificiale', icon: Sparkles },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'transcribe', label: 'Trascrizione', icon: Mic },
  { id: 'git', label: 'Git', icon: GitBranch },
  { id: 'data', label: 'Dati e backup', icon: Database },
  { id: 'attachments', label: 'Allegati', icon: Paperclip },
  { id: 'trash', label: 'Cestino', icon: Trash2 },
]

/** Data di build in italiano (es. «4 dicembre 2026»); vuota se manca o non è valida. */
export function formatBuildDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('it-IT', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
}

export function SettingsView({
  dataDir,
  version,
  buildDate,
}: {
  dataDir: string | null
  version?: string
  buildDate?: string
}) {
  const toast = useToast()
  const [settings, setSettings] = useAtom(settingsAtom)
  const [plannerData, setPlannerData] = useAtom(plannerDataAtom)
  const defaultEngine = useAiEngine()
  const claudeModels = useClaudeModels(settings.ai.hasKey, settings.ai.model)
  const [key, setKey] = useState('')
  const [sysDraft, setSysDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState('')
  const [pendingCategory, setPendingCategory] = useAtom(settingsCategoryAtom)
  const [category, setCategory] = useState<SettingsCategory>(pendingCategory ?? 'appearance')
  useEffect(() => {
    if (!pendingCategory) return
    setCategory(pendingCategory)
    setPendingCategory(null)
  }, [pendingCategory, setPendingCategory])
  const trashCount = useTrashCount()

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

  const sysValue = sysDraft ?? settings.ai.systemPrompt
  const saveSystemPrompt = (value: string) =>
    run('system', async () => {
      const next = await window.desktop.data.saveSettings({
        aiSystemPrompt: value,
      })
      setSettings(next)
      setSysDraft(null)
      toast('success', next.ai.systemPrompt ? 'Istruzioni salvate.' : 'Istruzioni rimosse.')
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

  const exportDocuments = () =>
    run('docs', async () => {
      const r = await window.desktop.documents.exportToFolder()
      if (r)
        toast('success', `${r.count} document${r.count === 1 ? 'o salvato' : 'i salvati'} in ${r.folder}`)
    })

  const exportZip = () =>
    run('export', async () => {
      const r = await window.desktop.backup.exportZip()
      if (r.message) toast(r.ok ? 'success' : 'error', r.message)
    })

  const deleteData = () =>
    run('deleteData', async () => {
      const ok = await askConfirm({
        title: 'Elimina dati',
        text: `Elimini per sempre tutta la cartella dati (${dataDir ?? ''}) con task, note, documenti, allegati e backup. Non si può annullare: fai prima un backup ZIP se ti serve. Continuare?`,
        confirmLabel: 'Elimina tutto',
        danger: true,
      })
      if (!ok) return
      await window.desktop.app.deleteDataDir()
      window.location.reload()
    })

  const importZip = () =>
    run('import', async () => {
      const ok = await askConfirm({
        title: 'Importa backup',
        text: 'Importando uno ZIP i dati attuali vengono sostituiti (ne resta una copia in backups/). Continuare?',
        confirmLabel: 'Importa',
        danger: true,
      })
      if (!ok) return
      const r = await window.desktop.backup.importZip()
      if (r.message) toast(r.ok ? 'success' : 'error', r.message)
    })

  return (
    <div className="flex h-full min-h-0 flex-col px-6 py-5">
      <PageHeader title="Impostazioni" />
      <div className="grid min-h-0 flex-1 gap-6 pt-4 md:grid-cols-[13rem_1fr]">
        <nav
          aria-label="Categorie delle impostazioni"
          className="space-y-1 md:overflow-y-auto overflow-x-hidden"
        >
          {CATEGORIES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={category === id ? 'page' : undefined}
              onClick={() => setCategory(id)}
              className={navItem(category === id)}
            >
              <Icon size={15} /> {label}
              {id === 'trash' && trashCount > 0 && (
                <span className="ml-auto bg-slate-700 px-1.5 text-slate-300 text-xs">{trashCount}</span>
              )}
            </button>
          ))}
        </nav>
        {category === 'attachments' || category === 'trash' ? (
          <div className="min-h-0 [&>div]:px-0 [&>div]:pt-0">
            {category === 'trash' ? <TrashView /> : <AttachmentsView />}
          </div>
        ) : (
          <div className="min-h-0 divide-y divide-slate-800 overflow-y-auto pr-2 [&>section]:py-6 [&>section:first-child]:pt-0">
            {category === 'appearance' && <AppearanceSettings />}
            {category === 'email' && <EmailSettings />}
            {category === 'transcribe' && <TranscribeSettingsPanel />}
            {category === 'git' && <GitSettingsPanel />}
            {category === 'sidebar' && <SidebarSettings />}
            {category === 'browser' && <BrowserSettings />}
            {category === 'general' && (
              <>
                <section className="space-y-3" aria-label="Cartella dati">
                  <SectionTitle>Cartella dati</SectionTitle>
                  <p className="text-slate-400 text-sm">
                    Tutti i dati sono file JSON in questa cartella: puoi metterla su OneDrive/Dropbox o farne
                    il backup.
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
                    <button type="button" className={btnDanger} onClick={deleteData}>
                      <Trash2 size={15} /> Elimina dati
                    </button>
                  </div>
                </section>
                <section className="space-y-3" aria-label="Informazioni">
                  <SectionTitle>Informazioni</SectionTitle>
                  <dl className="grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
                    <dt className="text-slate-500">Versione</dt>
                    <dd className="text-slate-200">{version || '—'}</dd>
                    <dt className="text-slate-500">Data di build</dt>
                    <dd className="text-slate-200">{(buildDate && formatBuildDate(buildDate)) || '—'}</dd>
                  </dl>
                </section>
                <ReleaseNotes />
                <section className="space-y-3" aria-label="Aggiornamenti">
                  <SectionTitle>Aggiornamenti</SectionTitle>
                  <p className="text-slate-400 text-sm">
                    Dev Hub cerca nuove versioni tra le release GitHub all'avvio e ogni 6 ore, le scarica da
                    solo e ti chiede se riavviare. Funziona nell'app installata, non in sviluppo.
                  </p>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-slate-300 text-sm">
                      <Checkbox
                        checked={settings.autoUpdate}
                        onChange={(v) =>
                          void run('autoUpdate', async () =>
                            setSettings(
                              await window.desktop.data.saveSettings({
                                autoUpdate: v,
                              }),
                            ),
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
                      {busy === 'update' ? <Loader2 size={14} className="animate-spin" /> : null} Controlla
                      ora
                    </button>
                  </div>
                </section>
                <footer className="border-slate-800 border-t pt-4 text-slate-400 text-sm">
                  Sviluppato da{' '}
                  <a
                    href="https://mauriziotolomeo.it"
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-400 hover:underline"
                  >
                    Maurizio Tolomeo
                  </a>{' '}
                  ·{' '}
                  <a
                    href="https://github.com/moris88/dev-hub"
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-400 hover:underline"
                  >
                    Repo GitHub
                  </a>{' '}
                  ·{' '}
                  <a
                    href="https://github.com/moris88/dev-hub/issues"
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-400 hover:underline"
                  >
                    Segnala un bug o una miglioria
                  </a>
                  <p className="mt-2">
                    Open source con licenza{' '}
                    <a
                      href="https://github.com/moris88/dev-hub/blob/main/LICENSE"
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-400 hover:underline"
                    >
                      MIT
                    </a>
                    : puoi usarlo, modificarlo e farne un fork liberamente. Se ti è utile,{' '}
                    <a
                      href="https://www.paypal.com/paypalme/MaurizioTolomeo"
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-400 hover:underline"
                    >
                      sostieni lo sviluppo con una donazione su PayPal
                    </a>
                    .
                  </p>
                </footer>
              </>
            )}
            {category === 'ai' && (
              <>
                <AiEngineDefault
                  engine={defaultEngine}
                  onChange={(e) => void window.desktop.ai.setEngine(e)}
                />
                {defaultEngine === 'api' && (
                  <section className="space-y-3" aria-label="Anthropic">
                    <SectionTitle>Intelligenza artificiale (Anthropic)</SectionTitle>
                    <p className="text-slate-400 text-sm">
                      La chiave è salvata cifrata con la protezione di sistema su questo computer (mai nella
                      cartella dati né nel backup) e usata solo dal processo principale. Stato:{' '}
                      {settings.ai.hasKey ? (
                        <span className="text-emerald-400">chiave presente</span>
                      ) : (
                        <span className="text-amber-400">nessuna chiave</span>
                      )}
                      . Si crea su{' '}
                      <a
                        href="https://console.anthropic.com/settings/keys"
                        target="_blank"
                        rel="noreferrer"
                        className="text-emerald-400 underline"
                      >
                        console.anthropic.com
                      </a>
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
                            setSettings(
                              await window.desktop.data.saveSettings({
                                aiModel: e.target.value,
                              }),
                            ),
                          )
                        }
                      >
                        {claudeModels.models.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </Label>
                    <div className="flex flex-wrap items-center gap-2 text-slate-500 text-xs">
                      <span>
                        {claudeModels.fromApi
                          ? 'Elenco aggiornato dai modelli disponibili per la tua chiave.'
                          : claudeModels.error
                            ? `Elenco interno: ${claudeModels.error}`
                            : 'Elenco interno: salva una chiave per vedere i modelli disponibili.'}
                      </span>
                      {settings.ai.hasKey && (
                        <button
                          type="button"
                          className={btnSecondary}
                          disabled={claudeModels.loading}
                          onClick={() => void claudeModels.reload()}
                        >
                          {claudeModels.loading && <Loader2 size={15} className="animate-spin" />} Aggiorna
                          elenco
                        </button>
                      )}
                    </div>
                  </section>
                )}
                <section className="space-y-3" aria-label="Istruzioni di sistema">
                  <SectionTitle>Istruzioni di sistema</SectionTitle>
                  <p className="text-slate-400 text-sm">
                    Testo aggiunto come system prompt a ogni richiesta AI (chat, email, documenti, stime,
                    retrospettive). Viene inviato ad Anthropic così com'è, senza oscuramento dei dati: non
                    inserire informazioni riservate.
                  </p>
                  <textarea
                    className={`${field} min-h-32 font-mono text-sm`}
                    maxLength={MAX_SYSTEM_PROMPT}
                    placeholder="Es. Rispondi sempre in italiano, in modo conciso e tecnico."
                    value={sysValue}
                    onChange={(e) => setSysDraft(e.target.value)}
                    aria-label="Testo delle istruzioni di sistema"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={btnPrimary}
                      disabled={
                        sysDraft === null || sysDraft.trim() === settings.ai.systemPrompt || busy === 'system'
                      }
                      onClick={() => void saveSystemPrompt(sysValue)}
                    >
                      Salva istruzioni
                    </button>
                    {settings.ai.systemPrompt && (
                      <button
                        type="button"
                        className={btnSecondary}
                        onClick={() => void saveSystemPrompt('')}
                      >
                        Rimuovi
                      </button>
                    )}
                    <span className="text-slate-500 text-xs">
                      {sysValue.length}/{MAX_SYSTEM_PROMPT}
                    </span>
                  </div>
                </section>
                <UsageSettings />
              </>
            )}
            {category === 'data' && (
              <>
                <section className="space-y-3" aria-label="Esporta e importa">
                  <SectionTitle>Esporta e importa</SectionTitle>
                  <p className="text-slate-400 text-sm">
                    Esporta crea uno ZIP con i dati della cartella dati (task, note, documenti,
                    conversazioni…). La chiave API, il token di GitHub e le password della posta restano
                    cifrati su questo computer e non entrano nello ZIP: dopo un ripristino su un altro PC
                    vanno reinseriti. Lo ZIP contiene comunque i tuoi dati, quindi non condividerlo. Importa
                    sceglie uno ZIP, sostituisce i dati attuali e ricarica tutto; prima copia i dati correnti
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
                <section className="space-y-3" aria-label="Backup documenti">
                  <SectionTitle>Backup dei documenti</SectionTitle>
                  <p className="text-slate-400 text-sm">
                    Salva tutti i documenti della sezione Documenti come file <code>.md</code> in una cartella
                    a tua scelta (viene creata una sottocartella <code>documenti-AAAA-MM-GG</code>, senza
                    sovrascrivere nulla). I file si possono reimportare da Documenti → Importa .md. Quelli nel
                    cestino non vengono inclusi.
                  </p>
                  <div>
                    <button
                      type="button"
                      className={btnSecondary}
                      disabled={busy === 'docs'}
                      onClick={() => void exportDocuments()}
                    >
                      Salva i documenti in una cartella…
                    </button>
                  </div>
                </section>
              </>
            )}
            {category === 'notifications' && (
              <section className="space-y-3" aria-label="Promemoria e cattura rapida">
                <SectionTitle>Promemoria e cattura rapida</SectionTitle>
                <p className="text-slate-400 text-sm">
                  Notifiche di sistema per i task con «Avvisami» e per le call, attive finché Dev Hub è in
                  esecuzione (anche ridotto nell'area di notifica). La scorciatoia globale apre una mini
                  finestra per annotare al volo.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="flex items-center gap-2 text-slate-300 text-sm sm:col-span-2">
                    <Checkbox
                      checked={settings.reminders.enabled}
                      onChange={(v) => saveReminders({ enabled: v })}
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
                        saveReminders({
                          dueHour: Math.min(23, Math.max(0, Number(e.target.value) || 0)),
                        })
                      }
                    />
                  </Label>
                  <label className="flex items-center gap-2 text-slate-300 text-sm sm:col-span-2">
                    <Checkbox
                      checked={settings.reminders.quickCapture}
                      onChange={(v) => saveReminders({ quickCapture: v })}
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
            )}
            {category === 'notifications' && <TraySettings />}
            {category === 'calendar' && (
              <section aria-label="Calendario">
                <CalendarSettings
                  settings={plannerData.settings}
                  onChange={(next) =>
                    setPlannerData((current) => ({
                      ...current,
                      settings: next,
                    }))
                  }
                />
                <GoogleCalendarSettings />
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
