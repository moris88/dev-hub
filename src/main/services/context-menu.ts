import { contextItems } from '@shared/context-menu'
import { app, Menu, type WebContents } from 'electron'
import { openAssistWindow } from './assist'

/** Menu del tasto destro per ogni finestra e scheda del browser: modifica del testo e Ispeziona. */
function attach(wc: WebContents): void {
  wc.on('context-menu', (_event, params) => {
    const f = params.editFlags
    const items = contextItems({
      isEditable: params.isEditable,
      hasSelection: params.selectionText.length > 0,
      canCut: f.canCut,
      canCopy: f.canCopy,
      canPaste: f.canPaste,
      canSelectAll: f.canSelectAll,
    })
    const template = items.flatMap((i) => [
      ...(i.separator ? [{ type: 'separator' as const }] : []),
      i.action === 'translate' || i.action === 'ask'
        ? {
            label: i.label,
            enabled: i.enabled,
            click: () =>
              openAssistWindow(i.action === 'translate' ? 'translate' : 'ask', params.selectionText),
          }
        : i.action === 'inspect'
          ? {
              label: i.label,
              click: () => {
                wc.inspectElement(params.x, params.y)
                if (wc.isDevToolsOpened()) wc.devToolsWebContents?.focus()
              },
            }
          : { label: i.label, role: i.action, enabled: i.enabled },
    ])
    Menu.buildFromTemplate(template).popup()
  })
}

export function setupContextMenu(): void {
  app.on('web-contents-created', (_e, wc) => {
    // I DevTools stessi hanno già il loro menu.
    if (wc.getType() === 'webview' || wc.getURL().startsWith('devtools://')) return
    attach(wc)
  })
}
