import {
  TRANSCRIBE_LANGUAGES,
  type TranscribeLanguage,
  type TranscribeSettings,
  WHISPER_MODEL_OPTIONS,
  WHISPER_MODELS,
  type WhisperModel,
} from '@shared/transcribe'
import { useAtom } from 'jotai'
import { btnSecondary, field, Label, SectionTitle, useToast } from '../../components/ui'
import { useAudioInputs } from '../../lib/useAudioInputs'
import { settingsAtom } from '../../store/atoms'

/** Modello, lingua e microfono della trascrizione delle riunioni (motore locale whisper.cpp). */
export function TranscribeSettingsPanel() {
  const toast = useToast()
  const [settings, setSettings] = useAtom(settingsAtom)
  const current = settings.transcribe
  const microphones = useAudioInputs()

  const save = async (next: TranscribeSettings) => {
    try {
      setSettings(await window.desktop.data.saveSettings({ transcribe: next }))
      toast('success', 'Impostazione salvata.')
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Salvataggio non riuscito.')
    }
  }

  const unlockNames = async () => {
    try {
      await microphones.unlock()
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Permesso al microfono non concesso.')
    }
  }

  // Il microfono salvato può non essere più collegato: resta visibile, così si può sceglierne un altro.
  const savedMissing =
    current.microphoneId !== '' &&
    !microphones.inputs.some((input) => input.deviceId === current.microphoneId)

  return (
    <section className="space-y-3" aria-label="Trascrizione">
      <SectionTitle>Microfono</SectionTitle>
      <p className="text-slate-400 text-sm">
        Il microfono usato per registrare le riunioni. L'audio di sistema non cambia: si prende sempre dalla
        riproduzione del computer.
      </p>
      <Label text="Microfono">
        <select
          className={`${field} max-w-sm`}
          value={current.microphoneId}
          onChange={(e) => void save({ ...current, microphoneId: e.target.value })}
        >
          <option value="">Microfono predefinito del sistema</option>
          {microphones.inputs.map((input) => (
            <option key={input.deviceId} value={input.deviceId}>
              {input.label}
            </option>
          ))}
          {savedMissing ? (
            <option value={current.microphoneId}>Microfono scelto (non collegato)</option>
          ) : null}
        </select>
      </Label>
      {microphones.named ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-slate-400 text-sm">
            I nomi dei microfoni compaiono solo dopo aver concesso il permesso.
          </p>
          <button type="button" className={btnSecondary} onClick={() => void unlockNames()}>
            Mostra i microfoni
          </button>
        </div>
      )}

      <SectionTitle>Modello di trascrizione</SectionTitle>
      <p className="text-slate-400 text-sm">
        La trascrizione delle riunioni è locale: l'audio non esce dal computer. Il modello scelto si scarica
        una sola volta, dalla fonte ufficiale, con il pulsante «Scarica il motore» in Riunioni. Il modello
        installato prima resta sul computer.
      </p>
      <Label text="Modello">
        <select
          className={`${field} max-w-sm`}
          value={current.model}
          onChange={(e) => void save({ ...current, model: e.target.value as WhisperModel })}
        >
          {WHISPER_MODELS.map((model) => (
            <option key={model} value={model}>
              {WHISPER_MODEL_OPTIONS[model].label} ({WHISPER_MODEL_OPTIONS[model].download})
            </option>
          ))}
        </select>
      </Label>

      <SectionTitle>Lingua</SectionTitle>
      <p className="text-slate-400 text-sm">
        Con «Rilevata automaticamente» la lingua la riconosce il motore. Indicarne una evita errori se la
        riunione è breve o con molti termini stranieri.
      </p>
      <Label text="Lingua della riunione">
        <select
          className={`${field} max-w-sm`}
          value={current.language}
          onChange={(e) =>
            void save({
              ...current,
              language: e.target.value as TranscribeLanguage,
            })
          }
        >
          {TRANSCRIBE_LANGUAGES.map((language) => (
            <option key={language.code} value={language.code}>
              {language.label}
            </option>
          ))}
        </select>
      </Label>
    </section>
  )
}
