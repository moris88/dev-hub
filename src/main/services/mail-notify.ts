import { notifyApp } from './app-notify'

/** Notifica per le nuove email (di sistema o nel fumetto del robottino). Il testo è già breve: qui si limita solo la lunghezza. */
export function mailNotify(body: string): void {
  void notifyApp('Dev Hub · Posta', body.slice(0, 240))
}
