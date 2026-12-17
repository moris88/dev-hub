import type { MascotSettings as MascotPrefs } from '@shared/mascot'
import { useAtom } from 'jotai'
import { Switch } from '../../components/Switch'
import { SectionTitle, useToast } from '../../components/ui'
import { settingsAtom } from '../../store/atoms'

/** Impostazioni → Aspetto → Robottino: movimento, notifiche e dove appaiono. */
export function MascotSettings() {
  const toast = useToast()
  const [settings, setSettings] = useAtom(settingsAtom)
  const mascot = settings.mascot

  const save = async (patch: Partial<MascotPrefs>) => {
    try {
      setSettings(
        await window.desktop.data.saveSettings({
          mascot: { ...mascot, ...patch },
        }),
      )
    } catch (e) {
      toast('error', e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <section aria-labelledby="mascot-title" className="space-y-3">
      <SectionTitle>
        <span id="mascot-title">Robottino</span>
      </SectionTitle>
      <div className="divide-y divide-slate-800 border border-slate-800 bg-slate-900">
        <Row
          title="Movimento"
          text="Il robottino si muove nella barra laterale. Con «riduci movimento» attivo nel sistema resta fermo."
          on={mascot.motion}
          label="Movimento del robottino"
          onChange={(motion) => save({ motion })}
        />
        <Row
          title="Notifiche"
          text="Avvisi dell'app: posta, download, cattura schermo, promemoria delle riunioni e sveglie. Spente, nessun avviso arriva, nemmeno le sveglie."
          on={mascot.notifications}
          label="Notifiche dell'app"
          onChange={(notifications) => save({ notifications })}
        />
        <Row
          title="Notifiche nel robottino"
          text="Con l'app in primo piano le notifiche compaiono nel fumetto del robottino invece che di sistema. In background restano quelle di sistema."
          on={mascot.bubbleInApp}
          label="Notifiche nel fumetto del robottino"
          disabled={!mascot.notifications}
          onChange={(bubbleInApp) => save({ bubbleInApp })}
        />
        <Row
          title="Frasi del robottino"
          text="Ogni 10 minuti il robottino dice una frase nel fumetto. Le notifiche dell'app hanno la precedenza: finché un avviso è nel fumetto, nessuna frase lo sostituisce."
          on={mascot.talk}
          label="Frasi del robottino"
          onChange={(talk) => save({ talk })}
        />
      </div>
    </section>
  )
}

function Row({
  title,
  text,
  on,
  label,
  disabled = false,
  onChange,
}: {
  title: string
  text: string
  on: boolean
  label: string
  disabled?: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className={`flex items-center justify-between gap-4 p-4 ${disabled ? 'opacity-50' : ''}`}>
      <div className="min-w-0">
        <div className="text-slate-100 text-sm">{title}</div>
        <p className="mt-0.5 text-slate-400 text-xs">{text}</p>
      </div>
      <div className={disabled ? 'pointer-events-none' : ''} aria-disabled={disabled || undefined}>
        <Switch on={on} label={label} onChange={onChange} />
      </div>
    </div>
  )
}
