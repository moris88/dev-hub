import { BASE64_FILE_MAX, detectMime, extForMime, formatBytes, parseBase64Input } from '@shared/base64-file'
import { Copy, Download, Upload } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { btnSecondary, chip, field, useToast } from '../../components/ui'

/** Base64 ↔ file: da un file (immagine, PDF…) al testo base64 e ritorno. Niente viene salvato. */
export function Base64FileTool() {
  const [mode, setMode] = useState<'encode' | 'decode'>('encode')
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <button type="button" className={chip(mode === 'encode')} onClick={() => setMode('encode')}>
          File → Base64
        </button>
        <button type="button" className={chip(mode === 'decode')} onClick={() => setMode('decode')}>
          Base64 → File
        </button>
      </div>
      {mode === 'encode' ? <Encode /> : <Decode />}
    </div>
  )
}

function Encode() {
  const [file, setFile] = useState<{
    name: string
    size: number
    dataUrl: string
  } | null>(null)
  const [asDataUrl, setAsDataUrl] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const toast = useToast()

  const pick = (f: File | undefined) => {
    setError(null)
    setFile(null)
    if (!f) return
    if (f.size > BASE64_FILE_MAX)
      return setError(`File troppo grande: massimo ${formatBytes(BASE64_FILE_MAX)}.`)
    const reader = new FileReader()
    reader.onload = () => setFile({ name: f.name, size: f.size, dataUrl: String(reader.result) })
    reader.onerror = () => setError('Lettura del file non riuscita.')
    reader.readAsDataURL(f)
  }
  const output = file ? (asDataUrl ? file.dataUrl : file.dataUrl.slice(file.dataUrl.indexOf(',') + 1)) : ''

  return (
    <div className="space-y-3">
      <label className={`${btnSecondary} cursor-pointer`}>
        <Upload size={14} /> Scegli un file
        <input type="file" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
      </label>
      {error && <p className="text-red-300 text-sm">{error}</p>}
      {file && (
        <>
          <p className="text-slate-400 text-sm">
            {file.name} · {formatBytes(file.size)} → {formatBytes(output.length)} di testo
          </p>
          <label className="flex items-center gap-2 text-slate-300 text-sm">
            <Checkbox checked={asDataUrl} onChange={(v) => setAsDataUrl(v)} />
            Come data URL (<code>data:tipo;base64,…</code>, utile in HTML e CSS)
          </label>
          <textarea className={`${field} font-mono text-xs`} rows={8} readOnly value={output} />
          <button
            type="button"
            className={btnSecondary}
            onClick={() =>
              void navigator.clipboard.writeText(output).then(() => toast('success', 'Copiato.'))
            }
          >
            <Copy size={14} /> Copia
          </button>
        </>
      )}
    </div>
  )
}

function Decode() {
  const [text, setText] = useState('')
  const [name, setName] = useState('file')
  const result = useMemo(() => {
    if (!text.trim()) return null
    const parsed = parseBase64Input(text)
    if (!parsed.ok) return parsed
    try {
      const bin = atob(parsed.data)
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
      const mime = parsed.mime ?? detectMime(bytes)?.mime ?? 'application/octet-stream'
      return {
        ok: true as const,
        bytes,
        mime,
        ext: detectMime(bytes)?.ext ?? extForMime(mime),
      }
    } catch {
      return { ok: false as const, error: 'Il testo non è base64 valido.' }
    }
  }, [text])
  const url = useMemo(
    () => (result?.ok ? URL.createObjectURL(new Blob([result.bytes], { type: result.mime })) : null),
    [result],
  )

  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )

  return (
    <div className="space-y-3">
      <textarea
        className={`${field} font-mono text-xs`}
        rows={8}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Incolla qui il base64 o un data URL (data:image/png;base64,…)"
      />
      {result && !result.ok && <p className="text-red-300 text-sm">{result.error}</p>}
      {result?.ok && url && (
        <div className="space-y-3">
          <p className="text-slate-400 text-sm">
            {result.mime} · {formatBytes(result.bytes.length)}
          </p>
          {result.mime.startsWith('image/') && result.mime !== 'image/svg+xml' && (
            <img
              src={url}
              alt="Anteprima del file decodificato"
              className="max-h-64 border border-slate-800"
            />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={`${field} w-48`}
              aria-label="Nome del file"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <span className="text-slate-500 text-sm">.{result.ext}</span>
            <a className={btnSecondary} href={url} download={`${name || 'file'}.${result.ext}`}>
              <Download size={14} /> Scarica
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
