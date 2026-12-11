import { promises as fs } from 'node:fs'
import { BrowserWindow, dialog, type WebContents } from 'electron'

/** HTML massimo accettato dal renderer (un documento è al più qualche centinaio di KB). */
const MAX_HTML = 5_000_000

/** Nome di file sicuro dal titolo del documento. */
export const pdfFileName = (title: string): string => {
  const clean = [...title]
    .filter((c) => c.charCodeAt(0) >= 32 && !'<>:"/\\|?*'.includes(c))
    .join('')
    .trim()
    .slice(0, 80)
  return `${clean || 'documento'}.pdf`
}

/**
 * Chiede dove salvare e scrive il PDF di un documento già trasformato in HTML dal renderer.
 * L'HTML si carica in una finestra nascosta senza JavaScript né preload. Null se annullato.
 */
export async function exportDocPdf(
  sender: WebContents,
  html: unknown,
  title: unknown,
): Promise<string | null> {
  if (typeof html !== 'string' || !html || html.length > MAX_HTML) throw new Error('Documento non valido.')
  const owner = BrowserWindow.fromWebContents(sender)
  const options = {
    title: 'Esporta in PDF',
    defaultPath: pdfFileName(typeof title === 'string' ? title : ''),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  }
  const choice = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options)
  if (choice.canceled || !choice.filePath) return null
  const win = new BrowserWindow({
    show: false,
    // sessione separata e in memoria: il blocco della rete non tocca le altre finestre
    webPreferences: {
      partition: 'devhub-pdf',
      javascript: false,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  try {
    // niente richieste di rete: le immagini esterne non si caricano
    win.webContents.session.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (_d, cb) =>
      cb({ cancel: true }),
    )
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    const pdf = await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true })
    await fs.writeFile(choice.filePath, pdf)
    return choice.filePath
  } finally {
    win.destroy()
  }
}
