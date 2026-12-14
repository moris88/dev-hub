import { seasonOn } from '@shared/seasons'
import { ACCENT_PRESETS, DEFAULT_ACCENT, isHexColor, type ThemeMode, type ThemePrefs } from '@shared/theme'
import { Monitor, Moon, MoonStar, Sun } from 'lucide-react'
import { useState } from 'react'
import { Switch } from '../../components/Switch'
import { Badge, btnPrimary, btnSecondary, chip, SectionTitle } from '../../components/ui'
import { applyTheme, loadTheme, saveTheme } from '../../lib/theme'

const MODES: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: 'dark', label: 'Scuro', icon: Moon },
  { id: 'night', label: 'Notte', icon: MoonStar },
  { id: 'light', label: 'Chiaro', icon: Sun },
  { id: 'system', label: 'Sistema', icon: Monitor },
]

/** Tema (scuro, chiaro, come il sistema) e colore primario dei bottoni e degli elementi attivi. */
export function AppearanceSettings() {
  const [prefs, setPrefs] = useState<ThemePrefs>(loadTheme)
  const currentSeason = seasonOn(new Date())

  const update = (patch: Partial<ThemePrefs>) => {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    saveTheme(next)
    applyTheme(next, true)
  }

  return (
    <>
      <section className="space-y-3" aria-label="Tema">
        <SectionTitle>Tema</SectionTitle>
        <p className="text-slate-400 text-sm">
          «Scuro» tende al blu, «Notte» va verso il nero. Con «Sistema» l'app segue la modalità chiara o scura
          del sistema operativo (scura = «Scuro»). La scelta vale per questo computer.
        </p>
        <div role="group" aria-label="Modalità del tema" className="flex flex-wrap gap-2">
          {MODES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={prefs.mode === id}
              onClick={() => update({ mode: id })}
              className={`inline-flex items-center gap-2 ${chip(prefs.mode === id)}`}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      </section>
      <section className="space-y-3" aria-label="Temi stagionali">
        <SectionTitle>Temi stagionali</SectionTitle>
        <p className="text-slate-400 text-sm">
          Nei periodi di festa il colore primario prende la tonalità della ricorrenza: Natale (8 dic – 6 gen),
          Carnevale (dal 7 gen al Martedì grasso), Pasqua (dalle Palme a Pasquetta), Halloween (1 ott – 2
          nov), Estate (agosto). Fuori dai periodi resta il tuo colore.
        </p>
        <div className="flex items-center gap-3">
          <Switch on={prefs.seasonal} label="Temi stagionali" onChange={(seasonal) => update({ seasonal })} />
          <span className="text-slate-300 text-sm">
            {prefs.seasonal ? 'Attivi' : 'Disattivati'}
            {currentSeason && prefs.seasonal ? ` · in corso: ${currentSeason.label}` : ''}
          </span>
        </div>
      </section>
      <section className="space-y-3" aria-label="Colore primario">
        <SectionTitle>Colore primario</SectionTitle>
        <p className="text-slate-400 text-sm">
          Colora i bottoni principali, le schede attive, i bordi in evidenza e i link.
        </p>
        <div role="group" aria-label="Colori disponibili" className="flex flex-wrap items-center gap-2">
          {ACCENT_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.label}
              aria-label={p.label}
              aria-pressed={prefs.accent === p.hex}
              onClick={() => update({ accent: p.hex })}
              style={{ backgroundColor: p.hex }}
              className={`size-8 rounded-full border-2 ${
                prefs.accent === p.hex ? 'border-slate-100 ring-2 ring-slate-500' : 'border-transparent'
              }`}
            />
          ))}
          <label className="ml-2 flex items-center gap-2 text-slate-300 text-sm">
            Personalizzato
            <input
              type="color"
              aria-label="Colore personalizzato"
              className="h-8 w-10 cursor-pointer border border-slate-700 bg-transparent p-0.5"
              value={isHexColor(prefs.accent) ? prefs.accent : DEFAULT_ACCENT}
              onChange={(e) => update({ accent: e.target.value.toLowerCase() })}
            />
          </label>
          <button
            type="button"
            className={btnSecondary}
            disabled={prefs.accent === DEFAULT_ACCENT}
            onClick={() => update({ accent: DEFAULT_ACCENT })}
          >
            Ripristina
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3 border border-slate-800 bg-slate-900 p-4">
          <button type="button" className={btnPrimary}>
            Bottone principale
          </button>
          <button type="button" className={btnSecondary}>
            Secondario
          </button>
          <Badge>Etichetta</Badge>
          <span className="text-emerald-300 text-sm">Testo in evidenza</span>
        </div>
      </section>
    </>
  )
}
