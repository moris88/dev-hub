import { DOCKER_FILE_NAME, DOCKER_TEMPLATES, type DockerFileKind } from '@shared/docker-ai'
import type { GitRepo } from '@shared/git'
import { FileCode, Loader2, RotateCcw, Save, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import { CodeEditor } from '../../components/CodeEditor'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  chip,
  Empty,
  field,
  Label,
  useToast,
} from '../../components/ui'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'
import { cleanError } from '../git/HistoryTab'

const KINDS: { id: DockerFileKind; label: string }[] = [
  { id: 'dockerfile', label: 'Dockerfile' },
  { id: 'compose', label: 'Docker Compose' },
]

/** Crea o modifica Dockerfile e compose.yaml nella radice di una repo di Git, con l'aiuto dell'AI. */
export function DockerFiles({ repos }: { repos: GitRepo[] }) {
  const toast = useToast()
  const [repoId, setRepoId] = useState('')
  const [kind, setKind] = useState<DockerFileKind>('dockerfile')
  const [disk, setDisk] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [request, setRequest] = useState('')
  const [notes, setNotes] = useState<string[]>([])
  const [busy, setBusy] = useState('')
  const [engine, setEngine] = useAiEngineChoice('devhub.docker.aiEngine')
  const name = DOCKER_FILE_NAME[kind]
  const repo = repos.find((r) => r.id === repoId)

  useEffect(() => {
    setNotes([])
    if (!repoId) return
    let alive = true
    window.desktop.docker
      .fileRead(repoId, kind)
      .then((content) => {
        if (!alive) return
        setDisk(content)
        setText(content ?? DOCKER_TEMPLATES[kind])
      })
      .catch((e) => toast('error', cleanError(e)))
    return () => {
      alive = false
    }
  }, [repoId, kind, toast])

  const save = async () => {
    if (!repo) return
    if (
      disk !== null &&
      !(await askConfirm({
        title: `Sovrascrivere ${name}?`,
        text: `Il file esiste già in ${repo.name}: verrà sostituito.`,
        confirmLabel: 'Sovrascrivi',
        danger: true,
      }))
    )
      return
    setBusy('save')
    try {
      await window.desktop.docker.fileSave(repoId, kind, text, disk)
      setDisk(text)
      toast('success', `${name} salvato in ${repo.name}.`)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy('')
    }
  }
  const askAi = async () => {
    setBusy('ai')
    try {
      const r = await window.desktop.docker.fileAi(repoId, { kind, request, current: disk ?? '', engine })
      setText(r.content)
      setNotes(r.notes)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy('')
    }
  }

  if (repos.length === 0)
    return <Empty>Aggiungi prima una repo nella sezione Git: il file si salva nella sua cartella.</Empty>
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Label text="Repo">
          <select className={`${field} max-w-sm`} value={repoId} onChange={(e) => setRepoId(e.target.value)}>
            <option value="">Scegli una repo…</option>
            {repos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </Label>
        <div className="flex gap-1">
          {KINDS.map((k) => (
            <button key={k.id} type="button" className={chip(kind === k.id)} onClick={() => setKind(k.id)}>
              <FileCode size={14} className="mr-1 inline" /> {k.label}
            </button>
          ))}
        </div>
      </div>
      {repo && (
        <>
          <p className="text-slate-500 text-xs">
            {disk === null
              ? `${name} non c’è ancora: parti dal modello o chiedi all’AI.`
              : `${name} trovato nella radice di ${repo.name}.`}
          </p>
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="min-w-0 space-y-2">
              <div className="flex h-96 flex-col border border-slate-800">
                <CodeEditor
                  value={text}
                  onChange={setText}
                  language={kind === 'compose' ? 'yaml' : 'plain'}
                  ariaLabel={name}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={btnPrimary}
                  disabled={!!busy || !text.trim() || text === disk}
                  onClick={() => void save()}
                >
                  <Save size={14} /> Salva {name}
                </button>
                <button
                  type="button"
                  className={btnSecondary}
                  disabled={!!busy}
                  onClick={() => setText(disk ?? DOCKER_TEMPLATES[kind])}
                >
                  <RotateCcw size={14} /> {disk === null ? 'Ripristina il modello' : 'Annulla le modifiche'}
                </button>
              </div>
            </div>
            <section aria-label="Aiuto AI" className="space-y-2 border border-slate-800 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-sm">Scrivi con AI</span>
                <AiEngineSwitch engine={engine} onChange={setEngine} />
              </div>
              <textarea
                className={`${field} min-h-28 text-sm`}
                aria-label="Cosa deve fare il file"
                placeholder={
                  kind === 'compose'
                    ? 'es. app Node con Postgres e Redis, porta 3000'
                    : 'es. app Next.js in produzione, pnpm, porta 3000'
                }
                value={request}
                onChange={(e) => setRequest(e.target.value)}
              />
              <button
                type="button"
                className={btnSecondary}
                disabled={!!busy || repo.aiBlocked}
                onClick={() => void askAi()}
              >
                {busy === 'ai' ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}{' '}
                Proponi
              </button>
              <p className="text-slate-500 text-xs">
                {repo.aiBlocked
                  ? 'Questa repo è segnata «Non inviare all’AI» (Impostazioni → Git).'
                  : 'Partono la richiesta, il file attuale e un riassunto del progetto (elenco dei file e package.json), senza file riservati né segreti. La proposta va nell’editor: niente si salva finché non premi Salva.'}
              </p>
              {notes.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-slate-300 text-sm">
                  {notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  )
}
