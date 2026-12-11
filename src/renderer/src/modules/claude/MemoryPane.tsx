import type { ClaudeMemoryFile } from '@shared/claude-history'
import { useEffect, useState } from 'react'
import { Empty, ListRow, listBox } from '../../components/ui'

/** File di memoria del progetto (MEMORY.md e un file per ricordo), in sola lettura. */
export function MemoryPane({ projectId }: { projectId: string }) {
  const [files, setFiles] = useState<ClaudeMemoryFile[] | null>(null)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  useEffect(() => {
    window.desktop.claudeCode
      .memory(projectId)
      .then((list) => {
        setFiles(list)
        setName(list[0]?.name ?? '')
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : String(e))
        setFiles([])
      })
  }, [projectId])
  if (!files) return <p className="text-slate-500 text-sm">Leggo la memoria…</p>
  if (error)
    return (
      <p role="alert" className="text-red-300 text-sm">
        {error}
      </p>
    )
  if (files.length === 0) return <Empty>Nessun ricordo salvato per questo progetto.</Empty>
  const file = files.find((f) => f.name === name) ?? files[0]
  return (
    <div className="grid gap-3 md:grid-cols-[220px_minmax(0,1fr)]">
      <ul className={`${listBox} max-h-[60vh] overflow-y-auto`}>
        {files.map((f) => (
          <ListRow
            key={f.name}
            active={f.name === file?.name}
            onSelect={() => setName(f.name)}
            title={f.name}
            subtitle={new Date(f.updatedAt).toLocaleString('it-IT')}
          />
        ))}
      </ul>
      {file && (
        <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap border border-slate-800 bg-slate-950 p-3 font-mono text-slate-200 text-xs">
          {file.content}
        </pre>
      )}
    </div>
  )
}
