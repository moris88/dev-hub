import { type AiVersion, validateTagName } from '@shared/git-release'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { btnPrimary, btnSecondary, field, Modal, useToast } from '../../components/ui'
import { cleanError } from './HistoryTab'

/**
 * Scelta del nome (e del messaggio) di un nuovo tag: a mano, dal suggerimento calcolato sui commit
 * o proposto dall'AI. Condiviso da «Nuovo tag» e dalla creazione di una release.
 */
export function useTagSuggest(repoId: string, aiBlocked: boolean) {
  const toast = useToast()
  const [busy, setBusy] = useState<'commits' | 'ai' | ''>('')
  const [reason, setReason] = useState('')

  const fromCommits = async (): Promise<{ version: string; message: string } | null> => {
    setBusy('commits')
    try {
      const ctx = await window.desktop.git.release.context(repoId)
      setReason(ctx.suggestion.reason)
      return { version: ctx.suggestion.version, message: ctx.suggestion.version }
    } catch (e) {
      toast('error', cleanError(e))
      return null
    } finally {
      setBusy('')
    }
  }
  const fromAi = async (): Promise<AiVersion | null> => {
    setBusy('ai')
    try {
      const v = await window.desktop.git.release.aiVersion(repoId)
      setReason(v.reason)
      return v
    } catch (e) {
      toast('error', cleanError(e))
      return null
    } finally {
      setBusy('')
    }
  }
  return { busy, reason, fromCommits, fromAi, aiBlocked }
}

export function SuggestButtons({
  busy,
  aiBlocked,
  disabled,
  onCommits,
  onAi,
}: {
  busy: '' | 'commits' | 'ai'
  aiBlocked: boolean
  disabled?: boolean
  onCommits: () => void
  onAi: () => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className={btnSecondary} disabled={!!busy || disabled} onClick={onCommits}>
        {busy === 'commits' ? 'Calcolo…' : 'Suggerisci dai commit'}
      </button>
      <button
        type="button"
        className={btnSecondary}
        disabled={!!busy || disabled || aiBlocked}
        title={aiBlocked ? 'Repo segnata «Non inviare all’AI»' : 'All’AI vanno solo i messaggi dei commit'}
        onClick={onAi}
      >
        <Sparkles size={14} /> {busy === 'ai' ? 'Chiedo all’AI…' : 'Suggerisci con AI'}
      </button>
    </div>
  )
}

/** Crea un tag annotato su HEAD (e, se vuoi, lo pubblica subito). */
export function NewTagModal({
  repoId,
  aiBlocked,
  onClose,
  onCreated,
}: {
  repoId: string
  aiBlocked: boolean
  onClose: () => void
  onCreated: () => void | Promise<void>
}) {
  const toast = useToast()
  const suggest = useTagSuggest(repoId, aiBlocked)
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [publish, setPublish] = useState(true)
  const [busy, setBusy] = useState(false)
  const problem = name ? validateTagName(name) : null

  const apply = (v: { version: string; message: string } | null) => {
    if (!v) return
    setName(v.version)
    setMessage(v.message)
  }

  const create = async () => {
    setBusy(true)
    try {
      const r = await window.desktop.git.release.createTag(repoId, {
        name: name.trim(),
        commit: 'HEAD',
        message,
      })
      for (const w of r.warnings) toast('info', w)
      if (publish) await window.desktop.git.release.pushTag(repoId, r.tag.name)
      toast(
        'success',
        publish ? `Tag «${r.tag.name}» creato e pubblicato.` : `Tag «${r.tag.name}» creato (solo locale).`,
      )
      await onCreated()
      onClose()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Nuovo tag su HEAD" onClose={onClose}>
      <div className="flex flex-col gap-3 text-sm">
        <SuggestButtons
          busy={suggest.busy}
          aiBlocked={aiBlocked}
          onCommits={() => void suggest.fromCommits().then(apply)}
          onAi={() => void suggest.fromAi().then(apply)}
        />
        {suggest.reason && <p className="text-slate-400 text-xs">{suggest.reason}</p>}
        <label className="flex flex-col gap-1">
          Nome del tag
          <input
            className={field}
            aria-label="Nome del tag"
            placeholder="v1.2.0"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {problem && <p className="text-red-300 text-xs">{problem}</p>}
        <label className="flex flex-col gap-1">
          Messaggio del tag
          <textarea
            className={`${field} min-h-16`}
            aria-label="Messaggio del tag"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2">
          <Checkbox checked={publish} onChange={(v) => setPublish(v)} />
          Pubblica subito il tag su origin
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={busy || !name.trim() || !!problem || !message.trim()}
            onClick={() => void create()}
          >
            {busy ? 'Creo…' : 'Crea tag'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
