import { seasonOn } from '@shared/seasons'
import {
  ACCENT_PRESETS,
  CUSTOM_BG_PRESETS,
  DEFAULT_ACCENT,
  DEFAULT_CUSTOM_BG,
  isHexColor,
  type ThemeMode,
  type ThemePrefs,
} from '@shared/theme'
import { Monitor, Moon, MoonStar, Palette, Sun } from 'lucide-react'
import { useState } from 'react'
import { Switch } from '../../components/Switch'
import {
  Badge,
  btnPrimary,
  btnSecondary,
  chip,
  fieldFixed,
  listItem,
  SectionTitle,
  Tag,
} from '../../components/ui'
import { applyTheme, loadTheme, saveTheme } from '../../lib/theme'
import { MascotSettings } from './MascotSettings'

const MODES: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: 'dark', label: 'Scuro', icon: Moon },
  { id: 'night', label: 'Notte', icon: MoonStar },
  { id: 'light', label: 'Chiaro', icon: Sun },
  { id: 'system', label: 'Sistema', icon: Monitor },
  { id: 'custom', label: 'Personalizzato', icon: Palette },
]

/** Tema (scuro, chiaro, come il sistema) e colore primario dei bottoni e degli elementi attivi. */
export function AppearanceSettings() {
  const [prefs, setPrefs] = useState<ThemePrefs>(loadTheme)
  const [demoOn, setDemoOn] = useState(true)
  const currentSeason = seasonOn(new Date())
  // Con un tema stagionale in corso il colore primario è quello della ricorrenza: il colore scelto è bloccato.
  const seasonNow = prefs.seasonal && currentSeason !== null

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
          del sistema operativo (scura = «Scuro»). «Personalizzato» usa il colore di sfondo che scegli. La
          scelta vale per questo computer.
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
        {prefs.mode === 'custom' && (
          <div className="space-y-2">
            <p className="text-slate-400 text-sm">
              Il colore di base dà il tono a tutto lo sfondo: superfici, bordi e testi si ricavano da lui. Se
              è scuro il tema è scuro, se è chiaro è chiaro.
            </p>
            <div role="group" aria-label="Sfondi predefiniti" className="flex flex-wrap items-center gap-2">
              {CUSTOM_BG_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={prefs.customBg === p.hex}
                  onClick={() => update({ customBg: p.hex })}
                  className={`inline-flex items-center gap-2 ${chip(prefs.customBg === p.hex)}`}
                >
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: p.hex }}
                    className="inline-block size-4 border border-slate-600"
                  />
                  {p.label}
                </button>
              ))}
              <label className="ml-2 flex items-center gap-2 text-slate-300 text-sm">
                Altro colore
                <input
                  type="color"
                  aria-label="Colore di sfondo personalizzato"
                  className="h-8 w-10 cursor-pointer border border-slate-700 bg-transparent p-0.5"
                  value={isHexColor(prefs.customBg) ? prefs.customBg : DEFAULT_CUSTOM_BG}
                  onChange={(e) => update({ customBg: e.target.value.toLowerCase() })}
                />
              </label>
            </div>
          </div>
        )}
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
          {seasonNow && currentSeason
            ? ` In questo periodo il colore è quello di «${currentSeason.label}»: il tuo colore torna attivo alla fine del periodo.`
            : ''}
        </p>
        <div
          role="group"
          aria-label="Colori disponibili"
          aria-disabled={seasonNow || undefined}
          className={`flex flex-wrap items-center gap-2 ${seasonNow ? 'opacity-50' : ''}`}
        >
          {ACCENT_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.label}
              aria-label={p.label}
              aria-pressed={prefs.accent === p.hex}
              disabled={seasonNow}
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
              disabled={seasonNow}
              onChange={(e) => update({ accent: e.target.value.toLowerCase() })}
            />
          </label>
          <button
            type="button"
            className={btnSecondary}
            disabled={seasonNow || prefs.accent === DEFAULT_ACCENT}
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
          <input
            className={fieldFixed}
            aria-label="Campo di esempio"
            defaultValue="Campo di testo"
            size={14}
          />
          <button type="button" className={chip(true)}>
            Filtro attivo
          </button>
          <button type="button" className={chip(false)}>
            Filtro
          </button>
          <Tag>tag</Tag>
          <Switch on={demoOn} label="Interruttore di esempio" onChange={setDemoOn} />
          <span className={listItem(true)}>Voce selezionata</span>
        </div>
      </section>
      <MascotSettings />
    </>
  )
}
