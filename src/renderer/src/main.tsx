import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { WindowControls } from './components/WindowControls'
import { startTheme } from './lib/theme'
import { AssistWindow } from './modules/assist/AssistWindow'
import { BarClipsPopover } from './modules/bar/BarClipsPopover'
import { BarEventsPopover } from './modules/bar/BarEventsPopover'
import { BarGitPopover } from './modules/bar/BarGitPopover'
import { BarNotifyPopover } from './modules/bar/BarNotifyPopover'
import { BarWindow } from './modules/bar/BarWindow'
import { RegionOverlay } from './modules/capture/RegionOverlay'
import { ContextMenuWindow } from './modules/menu/ContextMenuWindow'
import { StickyWindow } from './modules/notes/StickyWindow'
import { QuickCapture } from './modules/quick/QuickCapture'
import { ColorPickerOverlay } from './modules/tools/ColorPickerOverlay'
import './styles/index.css'

const params = new URLSearchParams(window.location.search)
const stickyId = params.get('mode') === 'sticky' ? params.get('id') : null

const quick = params.get('mode') === 'quick'
const picker = params.get('mode') === 'picker'
const region = params.get('mode') === 'region'
const assist = params.get('mode') === 'assist'
const menu = params.get('mode') === 'menu'
const bar = params.get('mode') === 'bar'
const barEvents = params.get('mode') === 'barevents'
const barClips = params.get('mode') === 'barclips'
const barGit = params.get('mode') === 'bargit'
const barNotify = params.get('mode') === 'barnotify'

// Tema prima del primo rendering (niente lampo); la barra del titolo si aggiorna solo nella finestra principale.
startTheme(
  !picker &&
    !region &&
    !quick &&
    !stickyId &&
    !assist &&
    !menu &&
    !bar &&
    !barEvents &&
    !barClips &&
    !barGit &&
    !barNotify,
)

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <ErrorBoundary>
      {menu ? (
        <ContextMenuWindow />
      ) : picker ? (
        <ColorPickerOverlay />
      ) : region ? (
        <RegionOverlay />
      ) : assist ? (
        <AssistWindow />
      ) : quick ? (
        <QuickCapture />
      ) : bar ? (
        <BarWindow />
      ) : barEvents ? (
        <BarEventsPopover />
      ) : barClips ? (
        <BarClipsPopover />
      ) : barGit ? (
        <BarGitPopover />
      ) : barNotify ? (
        <BarNotifyPopover />
      ) : stickyId ? (
        <StickyWindow noteId={stickyId} />
      ) : (
        <>
          <App />
          <WindowControls />
        </>
      )}
    </ErrorBoundary>
  </StrictMode>,
)
