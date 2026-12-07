import { Notification } from 'electron'

/** Notifica di Windows per le nuove email. Il testo è già breve: qui si limita solo la lunghezza. */
export function mailNotify(body: string): void {
  if (!Notification.isSupported()) return
  new Notification({ title: 'Dev Hub · Posta', body: body.slice(0, 240) }).show()
}
