import type { PatchFile, PatchPreview } from '@shared/git-patch'
import { FileDiff, FolderOpen } from 'lucide-react'
import { useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { askConfirm, btnPrimary, btnSecondary, Modal, useToast } from '../../components/ui'

interface PickedPatch {
  name: string
  text: string
}

/** Applica un file di patch (diff) alla repo: anteprima prima, applicazione dopo conferma. */
export function PatchApplyModal({
  repoId,
  onClose,
  onApplied,
}: {
  repoId: string
  onClose: () => void
  onApplied: () => void
}) {
  const toast = useToast()
  const [patch, setPatch] = useState<PickedPatch | null>(null)
  const [preview, setPreview] = useState<PatchPreview | null>(null)
  const [stage, setStage] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  /** Rifà l'anteprima del testo dato, con o senza stage. */
  async function check(text: string, inStage: boolean) {
    setBusy(true)
    setError('')
    try {
      setPreview(await window.desktop.git.patchPreview(repoId, text, inStage))
    } catch (e) {
      setPreview(null)
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function pick() {
    setError('')
    try {
      const picked = await window.desktop.git.patchPick()
      if (!picked) return
      setPatch(picked)
      setStage(false)
      await check(picked.text, false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  async function toggleStage(v: boolean) {
    setStage(v)
    if (patch) await check(patch.text, v)
  }

  async function apply() {
    if (!patch) return
    const ok = await askConfirm({
      title: 'Applica la patch',
      text: `Applico «${patch.name}» a ${preview?.files.length ?? 0} file${stage ? ' (anche in stage)' : ''}? Le modifiche restano nel worktree e puoi annullarle con Ripristina.`,
      confirmLabel: 'Applica',
    })
    if (!ok) return
    setBusy(true)
    setError('')
    try {
      const files: PatchFile[] = await window.desktop.git.patchApply(repoId, patch.text, stage)
      toast('success', `Patch applicata: ${files.length} file.`)
      onApplied()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Applica patch"
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Chiudi
          </button>
          <button
            type="button"
            className={btnPrimary}
            onClick={() => void apply()}
            disabled={busy || !preview?.applies}
          >
            Applica
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-400">
          Scegli un file di patch (.patch o .diff) creato con «git diff» o «git format-patch». Vedi prima
          quali file cambia: nulla viene modificato finché non confermi.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btnSecondary} onClick={() => void pick()} disabled={busy}>
            <FolderOpen size={14} /> Scegli file…
          </button>
          {patch && <span className="text-sm text-slate-300">{patch.name}</span>}
        </div>
        <label className="flex w-fit items-center gap-2 text-sm text-slate-300">
          <Checkbox checked={stage} onChange={(v) => void toggleStage(v)} disabled={!patch || busy} />
          Metti anche in stage
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-300">
            {error}
          </p>
        )}
        {preview && !preview.applies && preview.problem && (
          <p role="alert" className="text-sm text-amber-300">
            La patch non si applica: {preview.problem}
          </p>
        )}
        {preview && preview.files.length > 0 && (
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {preview.files.map((f) => (
              <li key={f.path} className="flex items-center gap-3 text-sm">
                <FileDiff size={14} className="text-slate-500" />
                <span className="min-w-0 flex-1 truncate font-mono text-slate-200">{f.path}</span>
                <span className="text-slate-400">
                  {f.added === null ? 'binario' : `+${f.added} −${f.deleted}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}
