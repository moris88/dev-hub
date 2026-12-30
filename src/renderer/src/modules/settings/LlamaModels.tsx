import { customModelUrl, formatModelSize, LLAMA_CATALOG, LLAMA_DEFAULT_MODEL_ID } from '@shared/llama-models'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { askConfirm, btnPrimary, btnSecondary, field, Label, useToast } from '../../components/ui'
import { useOpenInBrowser } from '../../components/useOpenInBrowser'

interface Props {
  /** Modello in uso (nome file). */
  modelFile: string
  /** File GGUF già presenti nella cartella dell'app. */
  models: string[]
  busy: string
  onRun: (name: string, fn: () => Promise<unknown>, done: string) => Promise<void>
}

/** Scelta del modello: catalogo, file già scaricati, oppure un URL https .gguf. */
export function LlamaModels({ modelFile, models, busy, onRun }: Props) {
  const toast = useToast()
  const catalogFile = (id: string) => LLAMA_CATALOG.find((m) => m.id === id)?.fileName ?? ''
  const initial = modelFile || catalogFile(LLAMA_DEFAULT_MODEL_ID)
  const [choice, setChoice] = useState(initial)
  const [url, setUrl] = useState('')
  const openInBrowser = useOpenInBrowser()

  const entries = [
    ...LLAMA_CATALOG.map((m) => ({
      fileName: m.fileName,
      label: m.label,
      sizeBytes: m.sizeBytes,
      catalogId: m.id,
    })),
    ...models
      .filter((f) => !LLAMA_CATALOG.some((m) => m.fileName === f))
      .map((f) => ({ fileName: f, label: f, sizeBytes: 0, catalogId: '' })),
  ]
  const picked = entries.find((e) => e.fileName === choice) ?? entries[0]
  const present = picked ? models.includes(picked.fileName) : false

  const switchTo = (fileName: string) =>
    onRun('use', () => window.desktop.llama.setModel(fileName), 'Modello impostato.')

  /** Scarica una voce del catalogo (dopo conferma) e la imposta come modello in uso. */
  const downloadCatalog = async (id: string, label: string, size: number) => {
    const ok = await askConfirm({
      title: 'Scarica il modello',
      text: `${label}: circa ${formatModelSize(size)}, da Hugging Face. Il file viene verificato con la sua impronta.`,
      confirmLabel: 'Scarica',
    })
    if (!ok) return
    await onRun(
      'model',
      async () => {
        await window.desktop.llama.downloadModel({ catalogId: id })
        const fileName = catalogFile(id)
        await window.desktop.llama.setModel(fileName)
      },
      'Modello scaricato e impostato.',
    )
  }

  const downloadCustom = async () => {
    const checked = customModelUrl(url)
    if (!checked.ok) {
      toast('error', checked.error)
      return
    }
    const ok = await askConfirm({
      title: 'Scarica un modello personalizzato',
      text: `File «${checked.fileName}» da ${new URL(checked.url).host}. Non ha un’impronta nota: al termine ne viene mostrata una.`,
      confirmLabel: 'Scarica',
    })
    if (!ok) return
    await onRun(
      'model',
      async () => {
        const r = await window.desktop.llama.downloadModel({ url: checked.url })
        await window.desktop.llama.setModel(r.fileName)
        toast('info', `SHA-256 del file: ${r.sha256}`)
      },
      'Modello scaricato e impostato.',
    )
  }

  return (
    <div className="space-y-3">
      <Label text="Modello">
        <select className={`${field} max-w-md`} value={choice} onChange={(e) => setChoice(e.target.value)}>
          {entries.map((e) => (
            <option key={e.fileName} value={e.fileName}>
              {e.label}
              {e.sizeBytes > 0 ? ` · ${formatModelSize(e.sizeBytes)}` : ''}
              {models.includes(e.fileName) ? ' · scaricato' : ''}
              {modelFile === e.fileName ? ' · in uso' : ''}
            </option>
          ))}
        </select>
      </Label>
      {picked && (
        <div className="flex flex-wrap items-center gap-2">
          {present ? (
            <button
              type="button"
              className={btnSecondary}
              disabled={busy !== '' || modelFile === picked.fileName}
              onClick={() => void switchTo(picked.fileName)}
            >
              {busy === 'use' && <Loader2 size={15} className="animate-spin" />} Usa questo modello
            </button>
          ) : picked.catalogId ? (
            <button
              type="button"
              className={btnPrimary}
              disabled={busy !== ''}
              onClick={() => void downloadCatalog(picked.catalogId, picked.label, picked.sizeBytes)}
            >
              {busy === 'model' && <Loader2 size={15} className="animate-spin" />} Scarica e usa (
              {formatModelSize(picked.sizeBytes)})
            </button>
          ) : null}
        </div>
      )}
      <Label text="Oppure un altro modello (indirizzo https di un file .gguf)">
        <div className="flex flex-wrap gap-2">
          <input
            className={`${field} max-w-md`}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://huggingface.co/…/modello.gguf"
          />
          <button
            type="button"
            className={btnSecondary}
            disabled={busy !== '' || !url.trim()}
            onClick={() => void downloadCustom()}
          >
            Scarica e usa
          </button>
        </div>
        <button
          type="button"
          className="mt-2 text-xs text-emerald-400 underline-offset-2 hover:underline"
          onClick={() => void openInBrowser('https://huggingface.co/models?library=gguf')}
        >
          Cerca modelli GGUF su Hugging Face
        </button>
      </Label>
    </div>
  )
}
