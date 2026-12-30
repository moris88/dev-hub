import { normalizeLmStudioContext, normalizeLmStudioModel, normalizeLmStudioUrl } from '@shared/lmstudio'
import { useAtom } from 'jotai'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, btnSecondary, field, Label, useToast } from '../../components/ui'
import { settingsAtom } from '../../store/atoms'

/** Server LM Studio già avviato dall'utente (scheda Developer → Start Server). */
export function LmStudioPanel() {
  const toast = useToast()
  const [settings, setSettings] = useAtom(settingsAtom)
  const [url, setUrl] = useState(settings.ai.lmStudioUrl)
  const [model, setModel] = useState(settings.ai.lmStudioModel)
  const [context, setContext] = useState(String(settings.ai.lmStudioContextTokens))
  const [busy, setBusy] = useState('')

  const save = async () => {
    setBusy('save')
    try {
      setSettings(
        await window.desktop.data.saveSettings({
          aiLmStudioUrl: normalizeLmStudioUrl(url),
          aiLmStudioModel: normalizeLmStudioModel(model),
          aiLmStudioContextTokens: normalizeLmStudioContext(context),
        }),
      )
      toast('success', 'Impostazioni LM Studio salvate.')
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Salvataggio non riuscito.')
    } finally {
      setBusy('')
    }
  }

  const test = async () => {
    setBusy('test')
    try {
      const r = await window.desktop.ai.testKey()
      toast(r.ok ? 'success' : 'error', r.message)
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Verifica non riuscita.')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-3 border border-slate-800 bg-panel p-3 text-sm">
      <p className="text-slate-400">
        Usa un server di LM Studio già avviato sul computer (scheda Developer → Start Server). Dev Hub non
        avvia né ferma LM Studio.
      </p>
      <Label text="Indirizzo del server">
        <input
          className={`${field} max-w-sm`}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="http://localhost:1234/v1"
        />
      </Label>
      <Label text="Modello caricato">
        <input
          className={`${field} max-w-sm`}
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder="es. minicpm5-2b"
        />
      </Label>
      <Label text="Finestra di contesto (token, uguale a quella scelta caricando il modello in LM Studio)">
        <input
          className={`${field} max-w-[10rem]`}
          type="number"
          min={4096}
          step={1024}
          value={context}
          onChange={(e) => setContext(e.target.value)}
        />
      </Label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} disabled={busy !== ''} onClick={() => void save()}>
          {busy === 'save' && <Loader2 size={15} className="animate-spin" />} Salva
        </button>
        <button type="button" className={btnSecondary} disabled={busy !== ''} onClick={() => void test()}>
          {busy === 'test' && <Loader2 size={15} className="animate-spin" />} Verifica connessione
        </button>
      </div>
    </div>
  )
}
