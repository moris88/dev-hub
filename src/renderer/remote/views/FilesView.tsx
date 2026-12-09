import type { RemoteFile } from '@shared/remote'
import { REMOTE_MAX_UPLOAD } from '@shared/remote'
import { useCallback, useState } from 'react'
import { api, downloadFile, uploadFile } from '../api'
import { btnPrimary, errorText, Message, row, useLoad } from '../ui'

const formatSize = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`

/** Invio di file al PC e download di quelli nella cartella di scambio. */
export function FilesView() {
  const load = useCallback(() => api.get<RemoteFile[]>('files'), [])
  const { data, error, reload } = useLoad(load)
  const [progress, setProgress] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const upload = async (list: FileList | null) => {
    if (!list?.length) return
    setUploadError(null)
    for (const [i, file] of [...list].entries()) {
      if (file.size > REMOTE_MAX_UPLOAD) {
        setUploadError(`${file.name}: troppo grande (max 50 MB).`)
        continue
      }
      try {
        await uploadFile(file, (r) =>
          setProgress(`${i + 1}/${list.length} · ${file.name} · ${Math.round(r * 100)}%`),
        )
      } catch (e) {
        setUploadError(`${file.name}: ${errorText(e)}`)
      }
    }
    setProgress(null)
    reload()
  }

  return (
    <div>
      <div className="space-y-2 border-slate-800 border-b p-3">
        <label className={`${btnPrimary} w-full cursor-pointer`}>
          Invia file al PC
          <input
            type="file"
            multiple
            className="sr-only"
            disabled={progress !== null}
            onChange={(e) => {
              void upload(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
        {progress && <p className="text-slate-400 text-sm">{progress}</p>}
        {uploadError && <p className="text-red-300 text-sm">{uploadError}</p>}
      </div>
      {error && <Message tone="error">{error}</Message>}
      {data?.length === 0 && <Message>Nessun file nella cartella di scambio.</Message>}
      <ul>
        {data?.map((f) => (
          <li key={f.name}>
            <button
              type="button"
              className={row}
              onClick={() => void downloadFile(f.name).catch((e: unknown) => setUploadError(errorText(e)))}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate">{f.name}</span>
                <span className="block text-slate-500 text-xs">
                  {formatSize(f.size)} · {new Date(f.modifiedAt).toLocaleString('it-IT')}
                </span>
              </span>
              <span className="text-emerald-400 text-sm">Scarica</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
