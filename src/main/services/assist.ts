import {
  ASK_SYSTEM,
  ASK_TOOL,
  type AssistKind,
  assistPrompt,
  parseAssistOutput,
  parseAssistRequest,
  TRANSLATE_SYSTEM,
  TRANSLATE_TOOL,
} from '@shared/assist'
import { BrowserWindow, screen, type WebContents } from 'electron'
import { loadRenderer, SECURE_WEB_PREFERENCES } from '../window'
import { callToolWith } from './ai-engine-call'

/** Testo iniziale di ogni finestra (id del webContents): passa via IPC, mai nell'URL. */
const initial = new Map<number, { kind: AssistKind; text: string }>()

/** Apre una finestra «Traduci» o «Chiedi all'AI» con il testo selezionato. Niente viene salvato. */
export function openAssistWindow(kind: AssistKind, text: string): void {
  const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const width = 720
  const height = 620
  const win = new BrowserWindow({
    width,
    height,
    minWidth: 480,
    minHeight: 360,
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: Math.round(workArea.y + (workArea.height - height) / 2),
    title: kind === 'translate' ? 'Traduci' : 'Chiedi all’AI',
    autoHideMenuBar: true,
    show: false,
    backgroundColor: '#080d12',
    webPreferences: SECURE_WEB_PREFERENCES,
  })
  const id = win.webContents.id
  initial.set(id, { kind, text: text.slice(0, 20_000) })
  win.on('closed', () => initial.delete(id))
  win.once('ready-to-show', () => win.show())
  loadRenderer(win, { mode: 'assist' })
}

/** Il renderer della finestra chiede il suo testo iniziale. */
export const assistInit = (sender: WebContents): { kind: AssistKind; text: string } =>
  initial.get(sender.id) ?? { kind: 'ask', text: '' }

/** Traduce o risponde con il motore scelto (API o Claude Code); la richiesta non viene salvata. */
export async function assistRun(raw: unknown): Promise<string> {
  const req = parseAssistRequest(raw)
  const translate = req.kind === 'translate'
  const { input } = await callToolWith(
    req.engine,
    translate ? TRANSLATE_SYSTEM : ASK_SYSTEM,
    assistPrompt(req),
    translate ? TRANSLATE_TOOL : ASK_TOOL,
    translate ? Math.min(32_000, Math.ceil(req.text.length / 2) + 2_000) : 8_000,
  )
  return parseAssistOutput(req.kind, input)
}
