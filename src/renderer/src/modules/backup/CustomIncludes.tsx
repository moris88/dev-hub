import { CUSTOM_INCLUDE_MAX, type CustomInclude, normalizeCustomPattern } from '@shared/archive'
import { FileText, Folder, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { btnSecondary, field, iconBtnDanger, useToast } from '../../components/ui'

const KEY = 'devhub.backup.custom'

/** Voci personalizzate salvate in localStorage (lette con prudenza). */
export function loadCustomIncludes(): CustomInclude[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .map((x: unknown) => {
        const o = typeof x === 'object' && x !== null ? (x as Record<string, unknown>) : {}
        const pattern = typeof o.pattern === 'string' ? normalizeCustomPattern(o.pattern) : null
        return pattern ? { pattern, enabled: o.enabled !== false } : null
      })
      .filter((x): x is CustomInclude => x !== null)
      .slice(0, CUSTOM_INCLUDE_MAX)
  } catch {
    return []
  }
}

export const saveCustomIncludes = (list: CustomInclude[]) => localStorage.setItem(KEY, JSON.stringify(list))

/** File e cartelle (o glob) da includere sempre, relativi alla cartella da archiviare. */
export function CustomIncludes({
  sourceDir,
  value,
  onChange,
}: {
  sourceDir: string | null
  value: CustomInclude[]
  onChange: (next: CustomInclude[]) => void
}) {
  const [text, setText] = useState('')
  const toast = useToast()

  const add = (raws: string[]) => {
    const next = [...value]
    for (const raw of raws) {
      const pattern = normalizeCustomPattern(raw)
      if (!pattern) {
        toast('error', `«${raw}» non è un percorso relativo alla cartella.`)
        continue
      }
      if (next.length >= CUSTOM_INCLUDE_MAX) return toast('error', `Massimo ${CUSTOM_INCLUDE_MAX} voci.`)
      if (!next.some((c) => c.pattern === pattern)) next.push({ pattern, enabled: true })
    }
    onChange(next)
    setText('')
  }

  const pick = async (kind: 'file' | 'folder') => {
    if (!sourceDir) return
    try {
      add(await window.desktop.archive.pickRelative(sourceDir, kind))
    } catch (e) {
      toast(
        'error',
        e instanceof Error
          ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
          : String(e),
      )
    }
  }

  return (
    <div className="space-y-2 border-slate-800 border-t p-3">
      <p className="font-medium text-slate-300 text-sm">File e cartelle personalizzati</p>
      <p className="text-slate-500 text-xs">
        Inclusi sempre, anche se un filtro sopra li escluderebbe. Percorsi relativi alla cartella da
        archiviare, anche con glob (es. <code>docs</code>, <code>.env.example</code>, <code>**/*.sql</code>).
        Restano salvati per i prossimi backup.
      </p>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim()) add([text])
        }}
      >
        <input
          className={`${field} min-w-48 flex-1 font-mono`}
          aria-label="Percorso o glob da includere"
          placeholder="es. docs/**/*.md"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className={btnSecondary} disabled={!text.trim()}>
          Aggiungi
        </button>
        <button
          type="button"
          className={btnSecondary}
          disabled={!sourceDir}
          onClick={() => void pick('file')}
        >
          <FileText size={14} /> File…
        </button>
        <button
          type="button"
          className={btnSecondary}
          disabled={!sourceDir}
          onClick={() => void pick('folder')}
        >
          <Folder size={14} /> Cartella…
        </button>
      </form>
      {value.length > 0 && (
        <ul className="border border-slate-800">
          {value.map((c) => (
            <li
              key={c.pattern}
              className="flex items-center gap-3 border-slate-800 border-b px-3 py-1.5 last:border-b-0"
            >
              <input
                type="checkbox"
                className="accent-emerald-600"
                aria-label={`Includi ${c.pattern}`}
                checked={c.enabled}
                onChange={() =>
                  onChange(value.map((x) => (x.pattern === c.pattern ? { ...x, enabled: !x.enabled } : x)))
                }
              />
              <span className="min-w-0 flex-1 truncate font-mono text-slate-200 text-sm">{c.pattern}</span>
              <button
                type="button"
                className={iconBtnDanger}
                aria-label={`Togli ${c.pattern}`}
                onClick={() => onChange(value.filter((x) => x.pattern !== c.pattern))}
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
