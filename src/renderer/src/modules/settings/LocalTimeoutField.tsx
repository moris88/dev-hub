import { LOCAL_TIMEOUT_MAX_MINUTES, LOCAL_TIMEOUT_MIN_MINUTES, normalizeLocalTimeout } from '@shared/lmstudio'
import { useAtom } from 'jotai'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { btnSecondary, field, Label, useToast } from '../../components/ui'
import { settingsAtom } from '../../store/atoms'

/** Tempo massimo per risposta dei motori locali (LM Studio e motore integrato), in minuti. */
export function LocalTimeoutField() {
  const toast = useToast()
  const [settings, setSettings] = useAtom(settingsAtom)
  const [minutes, setMinutes] = useState(String(settings.ai.localTimeoutMinutes))
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    try {
      setSettings(
        await window.desktop.data.saveSettings({
          aiLocalTimeoutMinutes: normalizeLocalTimeout(minutes),
        }),
      )
      toast('success', 'Tempo massimo salvato.')
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Salvataggio non riuscito.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <Label text="Tempo massimo per risposta (minuti)">
        <input
          className={`${field} max-w-[10rem]`}
          type="number"
          min={LOCAL_TIMEOUT_MIN_MINUTES}
          max={LOCAL_TIMEOUT_MAX_MINUTES}
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
      </Label>
      <p className="text-slate-500 text-xs">
        Un modello locale su CPU può impiegare parecchi minuti con testi lunghi: se la risposta arriva dopo
        questo tempo, la richiesta si interrompe.
      </p>
      <button type="button" className={btnSecondary} disabled={busy} onClick={() => void save()}>
        {busy && <Loader2 size={15} className="animate-spin" />} Salva tempo massimo
      </button>
    </div>
  )
}
