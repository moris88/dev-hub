import { type DockerImage, dockerHubUrl, isImageRef, isPortMapping } from '@shared/docker'
import { Download, ExternalLink, Play, Sparkles } from 'lucide-react'
import { useState } from 'react'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  Empty,
  field,
  iconBtn,
  ListRow,
  listBox,
  useToast,
} from '../../components/ui'
import { useOpenInBrowser } from '../../components/useOpenInBrowser'
import { cleanError } from '../git/HistoryTab'

const nameOf = (i: DockerImage) => (i.repository === '<none>' ? i.id : `${i.repository}:${i.tag}`)

/** Immagini locali: scarica, avvia un container, elimina, ripulisci, apri su Docker Hub. */
export function DockerImages({
  images,
  onChanged,
}: {
  images: DockerImage[]
  onChanged: () => Promise<void>
}) {
  const toast = useToast()
  const openInBrowser = useOpenInBrowser()
  const [busy, setBusy] = useState('')
  const [pull, setPull] = useState('')
  const [run, setRun] = useState<{ image: string; name: string; ports: string } | null>(null)

  const job = async (key: string, work: () => Promise<string>, done: string) => {
    setBusy(key)
    try {
      await work()
      toast('success', done)
      await onChanged()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy('')
    }
  }

  const remove = async (i: DockerImage) => {
    const ref = nameOf(i)
    if (
      !(await askConfirm({
        title: 'Eliminare l’immagine?',
        text: `«${ref}» verrà tolta da questo computer.`,
        confirmLabel: 'Elimina',
        danger: true,
      }))
    )
      return
    await job(`rm:${ref}`, () => window.desktop.docker.image('remove', ref), 'Immagine eliminata.')
  }
  const prune = async () => {
    if (
      !(await askConfirm({
        title: 'Pulire le immagini?',
        text: 'Elimina le immagini senza nome non usate da nessun container (docker image prune).',
        confirmLabel: 'Pulisci',
        danger: true,
      }))
    )
      return
    await job('prune', () => window.desktop.docker.image('prune', ''), 'Pulizia completata.')
  }
  const ports = run ? run.ports.split(/[\s,]+/).filter(Boolean) : []
  const runValid = run !== null && ports.every(isPortMapping)

  return (
    <div className="space-y-3">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const ref = pull.trim()
          if (isImageRef(ref))
            void job('pull', () => window.desktop.docker.image('pull', ref), `Scaricata ${ref}.`).then(() =>
              setPull(''),
            )
        }}
      >
        <input
          className={`${field} max-w-sm`}
          aria-label="Immagine da scaricare"
          placeholder="es. postgres:17 oppure utente/immagine:tag"
          value={pull}
          onChange={(e) => setPull(e.target.value)}
        />
        <button type="submit" className={btnSecondary} disabled={!!busy || !isImageRef(pull.trim())}>
          <Download size={14} /> {busy === 'pull' ? 'Scarico…' : 'Scarica (pull)'}
        </button>
        <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => void prune()}>
          <Sparkles size={14} /> Pulisci inutilizzate
        </button>
      </form>
      {run && (
        <form
          className="flex flex-wrap items-end gap-2 border border-slate-800 p-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (runValid)
              void job(
                'run',
                () => window.desktop.docker.runImage({ image: run.image, name: run.name.trim(), ports }),
                'Container avviato.',
              ).then(() => setRun(null))
          }}
        >
          <span className="w-full text-sm">
            Avvia un container da <b>{run.image}</b>
          </span>
          <input
            className={`${field} max-w-48`}
            aria-label="Nome del container"
            placeholder="Nome (facoltativo)"
            value={run.name}
            onChange={(e) => setRun({ ...run, name: e.target.value })}
          />
          <input
            className={`${field} max-w-60`}
            aria-label="Porte"
            placeholder="Porte, es. 8080:80 5432:5432"
            value={run.ports}
            onChange={(e) => setRun({ ...run, ports: e.target.value })}
          />
          <button type="submit" className={btnPrimary} disabled={!!busy || !runValid}>
            <Play size={14} /> Avvia
          </button>
          <button type="button" className={btnSecondary} onClick={() => setRun(null)}>
            Annulla
          </button>
        </form>
      )}
      {images.length === 0 ? (
        <Empty>Nessuna immagine.</Empty>
      ) : (
        <ul aria-label="Immagini" className={listBox}>
          {images.map((i) => {
            const hub = dockerHubUrl(i.repository)
            const ref = nameOf(i)
            return (
              <ListRow
                key={`${i.id}:${i.repository}:${i.tag}`}
                title={<span className="break-all font-mono">{ref}</span>}
                subtitle={`${i.size} · ${i.created} · ${i.id}`}
                actions={
                  <>
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Avvia un container da ${ref}`}
                      disabled={!!busy || i.repository === '<none>'}
                      onClick={() => setRun({ image: ref, name: '', ports: '' })}
                    >
                      <Play size={14} />
                    </button>
                    {hub && (
                      <button
                        type="button"
                        className={iconBtn}
                        aria-label={`Apri ${i.repository} su Docker Hub`}
                        onClick={() => void openInBrowser(hub)}
                      >
                        <ExternalLink size={14} />
                      </button>
                    )}
                  </>
                }
                onDelete={busy ? undefined : () => void remove(i)}
              />
            )
          })}
        </ul>
      )}
    </div>
  )
}
