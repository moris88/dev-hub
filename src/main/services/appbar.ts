import type { BarEdge, Rect } from '@shared/bar'
import type { BrowserWindow } from 'electron'

/**
 * Barra prenotata di Windows (AppBar, `SHAppBarMessage`): riserva il bordo dello schermo, così le
 * finestre massimizzate e a tutto schermo si fermano sotto la barra e non la coprono.
 * Solo Windows. Se `koffi` non si carica (binario non installato) la barra resta una finestra normale.
 */

const ABM_NEW = 0
const ABM_REMOVE = 1
const ABM_QUERYPOS = 2
const ABM_SETPOS = 3
const ABM_SETSTATE = 10
/** Stato della barra prenotata: resta sopra le altre finestre (come la barra delle applicazioni). */
const ABS_ALWAYSONTOP = 2
/** Messaggio di callback del sistema: la barra non ne ha bisogno, ma l'API lo richiede. */
const CALLBACK_MESSAGE = 0x0400 + 1

const EDGE_CODE: Record<BarEdge, number> = {
  left: 0,
  top: 1,
  right: 2,
  bottom: 3,
}

interface AppBarRect {
  left: number
  top: number
  right: number
  bottom: number
}

interface AppBarData {
  cbSize: number
  hWnd: number
  uCallbackMessage: number
  uEdge: number
  rc: AppBarRect
  lParam: number
}

interface AppBarApi {
  call: (msg: number, data: AppBarData) => number
  size: number
}

let api: AppBarApi | null | undefined
const reserved = new Set<BrowserWindow>()

/** Carica l'API di shell32 una volta sola; `null` fuori da Windows o se il binding manca. */
function appBarApi(): AppBarApi | null {
  if (api !== undefined) return api
  api = null
  if (process.platform !== 'win32') return api
  try {
    // Import a runtime: se il binario di koffi manca, l'app non si blocca all'avvio.
    const koffi = require('koffi') as typeof import('koffi')
    const rect = koffi.struct('DevHubAppBarRect', {
      left: 'int32',
      top: 'int32',
      right: 'int32',
      bottom: 'int32',
    })
    const data = koffi.struct('DevHubAppBarData', {
      cbSize: 'uint32',
      hWnd: 'uintptr_t',
      uCallbackMessage: 'uint32',
      uEdge: 'uint32',
      rc: rect,
      lParam: 'intptr_t',
    })
    const shell = koffi.load('shell32.dll')
    const SHAppBarMessage = shell.func(
      'uintptr_t __stdcall SHAppBarMessage(uint32 msg, _Inout_ DevHubAppBarData *data)',
    )
    api = {
      size: koffi.sizeof(data),
      call: (msg, d) => Number(SHAppBarMessage(msg, d)),
    }
  } catch {
    api = null
  }
  return api
}

/** Handle nativo della finestra (HWND), letto dal buffer di Electron. */
function handleOf(win: BrowserWindow): number {
  const buf = win.getNativeWindowHandle()
  return buf.length >= 8 ? Number(buf.readBigUInt64LE(0)) : buf.readUInt32LE(0)
}

/**
 * Prenota il bordo per la finestra. `rect` è in pixel logici (DIP); l'API lavora in pixel fisici,
 * quindi si converte con `scale`. Ritorna il rettangolo effettivo in DIP, o `null` se non si può.
 */
export function reserveBarEdge(win: BrowserWindow, rect: Rect, edge: BarEdge, scale: number): Rect | null {
  const a = appBarApi()
  if (!a || win.isDestroyed()) return null
  const toPx = (v: number) => Math.round(v * scale)
  const data: AppBarData = {
    cbSize: a.size,
    hWnd: handleOf(win),
    uCallbackMessage: CALLBACK_MESSAGE,
    uEdge: EDGE_CODE[edge],
    rc: {
      left: toPx(rect.x),
      top: toPx(rect.y),
      right: toPx(rect.x + rect.width),
      bottom: toPx(rect.y + rect.height),
    },
    lParam: 0,
  }
  a.call(ABM_NEW, data)
  // Il sistema può spostare il rettangolo per non sovrapporsi ad altre barre prenotate: si usa quello.
  a.call(ABM_QUERYPOS, data)
  a.call(ABM_SETPOS, data)
  // Sempre in primo piano come la barra delle applicazioni: la parte prenotata non viene coperta dalle finestre.
  a.call(ABM_SETSTATE, { ...data, lParam: ABS_ALWAYSONTOP })
  reserved.add(win)
  const { left, top, right, bottom } = data.rc
  return {
    x: left / scale,
    y: top / scale,
    width: (right - left) / scale,
    height: (bottom - top) / scale,
  }
}

// SetWindowPos diretto (user32): riporta la finestra sul rettangolo prenotato.
let setWindowPosFn:
  | ((hwnd: number, after: number, x: number, y: number, cx: number, cy: number, flags: number) => number)
  | null
  | undefined

function setWindowPosApi() {
  if (setWindowPosFn !== undefined) return setWindowPosFn
  setWindowPosFn = null
  if (process.platform !== 'win32') return setWindowPosFn
  try {
    const koffi = require('koffi') as typeof import('koffi')
    const user32 = koffi.load('user32.dll')
    const fn = user32.func(
      'int __stdcall SetWindowPos(uintptr_t hWnd, uintptr_t after, int x, int y, int cx, int cy, uint flags)',
    )
    setWindowPosFn = (hwnd, after, x, y, cx, cy, flags) => Number(fn(hwnd, after, x, y, cx, cy, flags))
  } catch {
    setWindowPosFn = null
  }
  return setWindowPosFn
}

/** Sposta la finestra sul rettangolo (DIP) con SetWindowPos. Ritorna `true` se riesce. */
export function placeWindowNative(win: BrowserWindow, rect: Rect, scale: number): boolean {
  const fn = setWindowPosApi()
  if (!fn || win.isDestroyed()) return false
  const SWP_NOZORDER = 0x0004
  const SWP_NOACTIVATE = 0x0010
  const ok = fn(
    handleOf(win),
    0,
    Math.round(rect.x * scale),
    Math.round(rect.y * scale),
    Math.round(rect.width * scale),
    Math.round(rect.height * scale),
    SWP_NOZORDER | SWP_NOACTIVATE,
  )
  return ok !== 0
}

/** Libera il bordo prenotato (prima di chiudere la finestra). Senza prenotazione non fa nulla. */
export function releaseBarEdge(win: BrowserWindow): void {
  if (!reserved.has(win)) return
  reserved.delete(win)
  const a = appBarApi()
  if (!a || win.isDestroyed()) return
  a.call(ABM_REMOVE, {
    cbSize: a.size,
    hWnd: handleOf(win),
    uCallbackMessage: CALLBACK_MESSAGE,
    uEdge: 0,
    rc: { left: 0, top: 0, right: 0, bottom: 0 },
    lParam: 0,
  })
}
