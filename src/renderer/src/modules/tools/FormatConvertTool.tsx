import { convertData, DATA_FORMATS, type DataFormat, FORMAT_CONVERT_MAX_CHARS } from '@shared/format-convert'
import { ArrowLeftRight, Copy, Download, FileUp, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { btnSecondary, chip, field, fieldFixed, iconBtn, useToast } from '../../components/ui'

const mono = `${field} font-mono`
const ACCEPT = '.json,.csv,.yaml,.yml,.xml,text/plain'
const FORMAT_BY_EXT: Record<string, DataFormat> = {
  json: 'json',
  csv: 'csv',
  yaml: 'yaml',
  yml: 'yaml',
  xml: 'xml',
}

const formatOfFile = (name: string): DataFormat | undefined =>
  FORMAT_BY_EXT[name.split('.').pop()?.toLowerCase() ?? '']

function FormatPicker({
  label,
  value,
  onChange,
}: {
  label: string
  value: DataFormat
  onChange: (f: DataFormat) => void
}) {
  return (
    <div>
      <span className="mb-1.5 block font-medium text-slate-400 text-xs">{label}</span>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {DATA_FORMATS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={value === f.id}
            onClick={() => onChange(f.id)}
            className={chip(value === f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Conversione tra JSON, CSV, YAML e XML: tutto avviene in locale, nessun dato lascia il computer. */
export function FormatConvertTool() {
  const toast = useToast()
  const [from, setFrom] = useState<DataFormat>('json')
  const [to, setTo] = useState<DataFormat>('csv')
  const [input, setInput] = useState('')
  const [inferTypes, setInferTypes] = useState(false)
  const [rootName, setRootName] = useState('root')
  const [fileError, setFileError] = useState('')

  const result = useMemo(
    () => (input.trim() ? convertData(input, from, to, { inferTypes, rootName }) : null),
    [input, from, to, inferTypes, rootName],
  )
  const outLabel = DATA_FORMATS.find((f) => f.id === to)?.label ?? ''

  const openFile = async (file: File | undefined) => {
    if (!file) return
    setFileError('')
    if (file.size > FORMAT_CONVERT_MAX_CHARS)
      return setFileError('File troppo grande: il limite è di circa 5 MB.')
    try {
      setInput(await file.text())
      const detected = formatOfFile(file.name)
      if (detected) setFrom(detected)
    } catch {
      setFileError('File non leggibile.')
    }
  }

  const save = () => {
    if (!result?.ok) return
    const url = URL.createObjectURL(new Blob([result.value], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `conversione.${to}`
    a.click()
    URL.revokeObjectURL(url)
  }

  const copy = () => {
    if (!result?.ok) return
    void navigator.clipboard
      .writeText(result.value)
      .then(() => toast('success', 'Copiato negli appunti.'))
      .catch(() => toast('error', 'Copia non riuscita.'))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-4">
        <FormatPicker label="Da" value={from} onChange={setFrom} />
        <button
          type="button"
          className={iconBtn}
          aria-label="Scambia formato di partenza e di arrivo"
          title="Scambia"
          onClick={() => {
            setFrom(to)
            setTo(from)
          }}
        >
          <ArrowLeftRight size={15} />
        </button>
        <FormatPicker label="A" value={to} onChange={setTo} />
      </div>

      {(from === 'csv' || to === 'xml') && (
        <div className="flex flex-wrap items-center gap-5">
          {from === 'csv' && (
            <label className="flex items-center gap-2 text-slate-300 text-sm">
              <Checkbox checked={inferTypes} onChange={setInferTypes} />
              Converti numeri e booleani (i valori restano testo di default)
            </label>
          )}
          {to === 'xml' && (
            <label className="flex items-center gap-2 text-slate-300 text-sm">
              Nome della radice XML
              <input
                className={`${fieldFixed} w-40 font-mono`}
                value={rootName}
                onChange={(e) => setRootName(e.target.value)}
                spellCheck={false}
              />
            </label>
          )}
        </div>
      )}

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="font-medium text-slate-400 text-xs">
            Testo da convertire ({DATA_FORMATS.find((f) => f.id === from)?.label})
          </span>
          <div className="flex gap-2">
            <label className={`${btnSecondary} cursor-pointer`}>
              <FileUp size={14} /> Apri file…
              <input
                type="file"
                accept={ACCEPT}
                className="sr-only"
                onChange={(e) => {
                  void openFile(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </label>
            {input && (
              <button
                type="button"
                className={btnSecondary}
                onClick={() => {
                  setInput('')
                  setFileError('')
                }}
              >
                <X size={14} /> Svuota
              </button>
            )}
          </div>
        </div>
        <textarea
          aria-label="Testo da convertire"
          className={`${mono} resize-y`}
          rows={10}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Incolla qui il testo o apri un file…"
          spellCheck={false}
        />
        {fileError && (
          <p
            role="alert"
            className="mt-2 border-red-500 border-l-2 bg-red-950/30 px-3 py-2 text-red-200 text-sm"
          >
            {fileError}
          </p>
        )}
      </div>

      {result &&
        (result.ok ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="font-medium text-slate-400 text-xs">Risultato in {outLabel}</span>
              <div className="flex gap-2">
                <button type="button" className={btnSecondary} onClick={copy}>
                  <Copy size={14} /> Copia
                </button>
                <button type="button" className={btnSecondary} onClick={save}>
                  <Download size={14} /> Salva…
                </button>
              </div>
            </div>
            <textarea
              aria-label="Risultato della conversione"
              className={`${mono} resize-y`}
              rows={10}
              readOnly
              value={result.value}
              spellCheck={false}
            />
          </div>
        ) : (
          <p role="alert" className="border-red-500 border-l-2 bg-red-950/30 px-3 py-2 text-red-200 text-sm">
            {result.error}
          </p>
        ))}
    </div>
  )
}
