import { randomUUID } from 'node:crypto'
import { promises as fs, mkdirSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { downloadButtons, downloadName } from '@shared/browser-download'
import { DOWNLOADS_OWNER } from '@shared/stored-files'
import { MAX_ATTACHMENT_BYTES } from '@shared/types'
import { app, type BrowserWindow, type DownloadItem, dialog, Notification } from 'electron'
import { addAttachment } from './attachments'

const TMP_DIR = path.join(os.tmpdir(), 'devhub-downloads')

const notify = (title: string, body: string) => {
  if (Notification.isSupported()) new Notification({ title, body }).show()
}

/** Sposta il file (rename, oppure copia se è su un altro disco). */
async function move(from: string, to: string): Promise<void> {
  try {
    await fs.rename(from, to)
  } catch {
    await fs.copyFile(from, to)
    await fs.unlink(from).catch(() => undefined)
  }
}

/**
 * Download del browser: il file scende subito in una cartella temporanea mentre una finestra
 * (nativa, sopra la pagina) chiede dove metterlo: negli Allegati dell'app o in una cartella a scelta.
 * Va chiamata dentro `will-download`, perché il percorso si imposta solo in modo sincrono.
 */
export function handleDownload(item: DownloadItem, win: BrowserWindow | undefined): void {
  const name = downloadName(item.getFilename())
  const tmp = path.join(TMP_DIR, `${randomUUID()}-${name}`)
  try {
    mkdirSync(TMP_DIR, { recursive: true })
  } catch {
    // se la cartella non si crea, il download fallisce e lo si segnala alla fine
  }
  item.setSavePath(tmp)
  const done = new Promise<string>((resolve) => item.once('done', (_e, state) => resolve(state)))
  void decide(item, win, name, tmp, done)
}

async function decide(
  item: DownloadItem,
  win: BrowserWindow | undefined,
  name: string,
  tmp: string,
  done: Promise<string>,
): Promise<void> {
  const cleanup = () => fs.unlink(tmp).catch(() => undefined)
  const total = item.getTotalBytes()
  const { labels, targets } = downloadButtons(total)
  const host = (() => {
    try {
      return new URL(item.getURL()).host
    } catch {
      return ''
    }
  })()
  const options = {
    type: 'question' as const,
    title: 'Download',
    message: `Dove salvo «${name}»?`,
    detail: `${host ? `Da ${host}. ` : ''}${
      targets[0] === 'attachments'
        ? 'Negli Allegati dell’app lo trovi in Impostazioni → Allegati.'
        : `Il file supera ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB: non può andare negli Allegati.`
    }`,
    buttons: labels,
    defaultId: 0,
    cancelId: labels.length - 1,
    noLink: true,
  }
  const { response } =
    win && !win.isDestroyed()
      ? await dialog.showMessageBox(win, options)
      : await dialog.showMessageBox(options)
  const target = targets[response] ?? 'cancel'

  let dest = ''
  if (target === 'folder') {
    const opts = { title: 'Salva il download', defaultPath: path.join(app.getPath('downloads'), name) }
    const r =
      win && !win.isDestroyed() ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
    if (!r.canceled && r.filePath) dest = r.filePath
  }
  if (target === 'cancel' || (target === 'folder' && !dest)) {
    if (item.getState() === 'progressing') item.cancel()
    await done
    return void cleanup()
  }

  const state = await done
  if (state !== 'completed') {
    await cleanup()
    return notify(
      'Download non riuscito',
      `«${name}» non è stato scaricato (${state === 'cancelled' ? 'annullato' : 'interrotto'}).`,
    )
  }
  try {
    if (target === 'folder') {
      await move(tmp, dest)
      notify('Download completato', `«${name}» salvato in ${path.dirname(dest)}.`)
    } else {
      const stat = await fs.stat(tmp)
      if (stat.size > MAX_ATTACHMENT_BYTES)
        throw new Error(`il file supera ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB`)
      await addAttachment(DOWNLOADS_OWNER, name, await fs.readFile(tmp))
      await cleanup()
      notify('Download completato', `«${name}» è negli Allegati dell’app.`)
    }
  } catch (e) {
    await cleanup()
    notify('Download non riuscito', `«${name}»: ${e instanceof Error ? e.message : String(e)}`)
  }
}
