import { useSetAtom } from 'jotai'
import { Loader2, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { askConfirm, btnSecondary, useToast } from '../../components/ui'
import { focusDocAtom, viewAtom } from '../../store/atoms'
import { cleanError } from '../git/HistoryTab'

/** «Riassumi con AI»: riassume la conversazione (dati personali oscurati) e apre il documento creato. */
export function MailSummarize({ messageId, count }: { messageId: string; count: number }) {
  const toast = useToast()
  const setView = useSetAtom(viewAtom)
  const setFocusDoc = useSetAtom(focusDocAtom)
  const [busy, setBusy] = useState(false)

  const run = async () => {
    const ok = await askConfirm({
      title: 'Riassumere la conversazione con AI?',
      text: `Le ${count} email partono verso Anthropic con indirizzi, telefoni e altri dati personali oscurati. Il riassunto diventa un documento con tag #riassunto-ai.`,
      confirmLabel: 'Riassumi',
    })
    if (!ok) return
    setBusy(true)
    try {
      const r = await window.desktop.mail.summarize(messageId)
      toast('info', 'Riassunto salvato nei Documenti.')
      setFocusDoc(r.id)
      setView('docs')
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <button type="button" className={btnSecondary} disabled={busy} onClick={run}>
      {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Riassumi con AI
    </button>
  )
}
