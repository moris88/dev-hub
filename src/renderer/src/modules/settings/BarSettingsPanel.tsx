import {
  BAR_EDGES,
  BAR_MODULES,
  type BarEdge,
  type BarModuleId,
  type BarSettings,
  type BarSize,
  barModuleLabel,
} from '@shared/bar'
import { useAtom } from 'jotai'
import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Switch } from '../../components/Switch'
import {
  btnPrimary,
  btnSecondary,
  chip,
  field,
  Label,
  ListRow,
  listBox,
  SectionTitle,
  useToast,
} from '../../components/ui'
import { settingsAtom } from '../../store/atoms'
import { BarModuleList } from './BarModuleList'

const EDGE_LABEL: Record<BarEdge, string> = {
  top: 'Sopra',
  bottom: 'Sotto',
  left: 'Sinistra',
  right: 'Destra',
}
const SIZE_LABEL: Record<BarSize, string> = {
  thin: 'Sottile',
  normal: 'Normale',
  large: 'Ampia',
}
const SIZES = ['thin', 'normal', 'large'] as const

/** Impostazioni → Barra: bordo, spessore, schermo e comandi della barra di sistema. */
export function BarSettingsPanel() {
  const toast = useToast()
  const [settings, setSettings] = useAtom(settingsAtom)
  const [displays, setDisplays] = useState<{ id: number; label: string; primary: boolean }[]>([])
  const [busy, setBusy] = useState(false)
  const bar: BarSettings = settings.bar
  /** Comandi in bozza: ordine e aggiunte/rimozioni restano qui finché non si preme «Salva». */
  const [draft, setDraft] = useState<BarModuleId[]>(bar.modules)
  const dirty = draft.join() !== bar.modules.join()
  // Con displayId vuoto la barra va sullo schermo principale: lo si mostra come quella voce.
  const primaryId = displays.find((d) => d.primary)?.id ?? null

  useEffect(() => {
    void window.desktop.bar
      .displays()
      .then(setDisplays)
      .catch(() => setDisplays([]))
  }, [])

  const save = async (patch: Partial<BarSettings>) => {
    setBusy(true)
    try {
      setSettings(await window.desktop.data.saveSettings({ bar: { ...bar, ...patch } }))
    } catch (e) {
      toast('error', e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  // Salva i comandi in bozza; la risposta del main (con le regole di normalizzazione) diventa la bozza.
  const saveModules = async () => {
    setBusy(true)
    try {
      const next = await window.desktop.data.saveSettings({
        bar: { ...bar, modules: draft },
      })
      setSettings(next)
      setDraft(next.bar.modules)
    } catch (e) {
      toast('error', e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const available = BAR_MODULES.filter((m) => !draft.includes(m.id))

  return (
    <section className="space-y-5" aria-label="Barra di sistema">
      <SectionTitle>Barra di sistema</SectionTitle>
      <p className="text-slate-400 text-sm">
        Una striscia sottile ancorata a un bordo dello schermo, con i comandi che scegli. Non sta sopra le
        altre finestre: quando porti in primo piano un'app, anche a tutto schermo, la barra resta dietro e non
        copre la barra del titolo né i pulsanti.
      </p>

      <div className="flex items-center gap-2 text-slate-300 text-sm">
        <Switch
          on={bar.enabled}
          label="Mostra la barra di sistema"
          onChange={(on) => void save({ enabled: on })}
        />
        <span>Mostra la barra</span>
      </div>

      <div className="space-y-2">
        <div className="text-slate-400 text-xs">Bordo</div>
        <div className="flex flex-wrap gap-1">
          {BAR_EDGES.map((edge) => (
            <button
              key={edge}
              type="button"
              aria-pressed={bar.edge === edge}
              disabled={busy}
              onClick={() => void save({ edge })}
              className={chip(bar.edge === edge)}
            >
              {EDGE_LABEL[edge]}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-slate-400 text-xs">Spessore</div>
        <div className="flex flex-wrap gap-1">
          {SIZES.map((size) => (
            <button
              key={size}
              type="button"
              aria-pressed={bar.size === size}
              disabled={busy}
              onClick={() => void save({ size })}
              className={chip(bar.size === size)}
            >
              {SIZE_LABEL[size]}
            </button>
          ))}
        </div>
      </div>

      <Label text="Schermo">
        <select
          className={`${field} mt-1 max-w-sm`}
          value={bar.allDisplays ? 'all' : String(bar.displayId ?? primaryId ?? '')}
          disabled={busy}
          onChange={(e) =>
            void (e.target.value === 'all'
              ? save({ allDisplays: true })
              : save({ allDisplays: false, displayId: Number(e.target.value) }))
          }
        >
          <option value="all">Tutti gli schermi</option>
          {displays.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      </Label>

      <div className="space-y-2">
        <div className="text-slate-400 text-xs">Comandi nella barra, nell'ordine in cui compaiono</div>
        <BarModuleList modules={draft} busy={busy} onChange={setDraft} />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={btnPrimary}
            disabled={!dirty || busy}
            onClick={() => void saveModules()}
          >
            Salva
          </button>
          <button
            type="button"
            className={btnSecondary}
            disabled={!dirty || busy}
            onClick={() => setDraft(bar.modules)}
          >
            Annulla
          </button>
          {dirty && <span className="text-slate-400 text-xs">Modifiche non salvate</span>}
        </div>
      </div>

      {available.length > 0 && (
        <div>
          <div className="mb-1 text-slate-400 text-xs">Aggiungi alla barra</div>
          <ul className={listBox}>
            {available.map((m) => (
              <ListRow
                key={m.id}
                title={barModuleLabel(m.id)}
                actions={
                  <button
                    type="button"
                    className={btnSecondary}
                    aria-label={`Aggiungi ${m.label}`}
                    disabled={busy}
                    onClick={() => setDraft([...draft, m.id])}
                  >
                    <Plus size={14} /> Aggiungi
                  </button>
                }
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
