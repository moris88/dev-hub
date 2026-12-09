import { Copy, Download } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { btnSecondary, field, useToast } from '../../components/ui'

/** Limite pratico: oltre questa lunghezza il QR diventa illeggibile per molte fotocamere. */
const QR_MAX_CHARS = 2000

/** Genera un QR code dal testo inserito. Usa e getta: nulla viene salvato. */
export function QrTool() {
  const [text, setText] = useState('')
  const [image, setImage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const toast = useToast()

  useEffect(() => {
    setError(null)
    if (!text.trim()) return setImage(null)
    if (text.length > QR_MAX_CHARS) {
      setImage(null)
      return setError(`Testo troppo lungo: massimo ${QR_MAX_CHARS} caratteri.`)
    }
    let alive = true
    QRCode.toDataURL(text, { width: 512, margin: 2, errorCorrectionLevel: 'M' })
      .then((url) => alive && setImage(url))
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      alive = false
    }
  }, [text])

  const copy = async () => {
    if (!image) return
    try {
      const blob = await (await fetch(image)).blob()
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      toast('success', 'QR code copiato negli appunti.')
    } catch {
      toast('error', 'Copia non riuscita.')
    }
  }

  return (
    <div className="space-y-3">
      <label className="block space-y-1 text-slate-300 text-sm">
        <span>Testo o URL</span>
        <textarea
          className={field}
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="https://esempio.it"
        />
      </label>
      <p className="text-slate-500 text-xs">
        {text.length}/{QR_MAX_CHARS} caratteri · niente viene salvato
      </p>
      {error && <p className="border border-red-800 bg-red-950/40 p-2 text-red-300 text-sm">{error}</p>}
      {image && (
        <div className="space-y-3">
          <img src={image} alt="QR code generato" className="h-64 w-64 bg-white" />
          <div className="flex gap-2">
            <button type="button" className={btnSecondary} onClick={() => void copy()}>
              <Copy size={14} /> Copia
            </button>
            <a className={btnSecondary} href={image} download="qrcode.png">
              <Download size={14} /> Scarica PNG
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
