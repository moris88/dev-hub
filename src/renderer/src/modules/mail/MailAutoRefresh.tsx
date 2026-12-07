import { useAtomValue, useSetAtom } from 'jotai'
import { useEffect, useRef } from 'react'
import { loadEmailPrefs } from '../../lib/emailPrefs'
import { mailAccountsAtom, mailLastSyncAtom } from '../../store/atoms'

/** Controlla ogni 5 secondi se è il momento di aggiornare la posta (impostazione in Impostazioni → Email). */
const TICK_MS = 5_000

/**
 * Aggiornamento automatico della posta: scarica tutte le caselle alla scadenza scelta
 * e mostra una notifica di Windows se arrivano email nuove. Non renderizza nulla.
 */
export function MailAutoRefresh() {
  const accounts = useAtomValue(mailAccountsAtom)
  const accountsRef = useRef(accounts)
  const lastRunRef = useRef(Date.now())
  const setLastSync = useSetAtom(mailLastSyncAtom)
  const runningRef = useRef(false)
  accountsRef.current = accounts

  useEffect(() => {
    setLastSync(lastRunRef.current)
    const timer = window.setInterval(() => {
      const { autoRefreshMinutes, notifyNewMail } = loadEmailPrefs()
      if (autoRefreshMinutes <= 0 || runningRef.current) return
      if (Date.now() - lastRunRef.current < autoRefreshMinutes * 60_000) return
      runningRef.current = true
      lastRunRef.current = Date.now()
      setLastSync(lastRunRef.current)
      void (async () => {
        try {
          // Una casella che fallisce non deve fermare le altre; l'errore va nel log, non è silenzioso.
          for (const account of accountsRef.current) {
            try {
              const result = await window.desktop.mail.fetch(account.id)
              if (result.added > 0 && notifyNewMail) {
                const text = `${result.added} ${result.added === 1 ? 'nuova email' : 'nuove email'} in ${account.name}`
                await window.desktop.mail.notify(text)
              }
            } catch (error) {
              // casella non raggiungibile o senza password: si riprova alla scadenza successiva
              console.warn(`[posta] aggiornamento automatico di «${account.name}» fallito:`, error)
            }
          }
        } finally {
          runningRef.current = false
        }
      })()
    }, TICK_MS)
    return () => window.clearInterval(timer)
  }, [setLastSync])

  return null
}
