import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { WindowControls } from './components/WindowControls'
import { startTheme } from './lib/theme'
import { AssistWindow } from './modules/assist/AssistWindow'
import { BarCapturePopover } from './modules/bar/BarCapturePopover'
import { BarClipsPopover } from './modules/bar/BarClipsPopover'
import { BarClockPopover } from './modules/bar/BarClockPopover'
import { BarEventsPopover } from './modules/bar/BarEventsPopover'
import { BarGitPopover } from './modules/bar/BarGitPopover'
import { BarMorePopover } from './modules/bar/BarMorePopover'
import { BarMusicPopover } from './modules/bar/BarMusicPopover'
import { BarNotifyPopover } from './modules/bar/BarNotifyPopover'
import { BarSectionsPopover } from './modules/bar/BarSectionsPopover'
import { BarSettingsPopover } from './modules/bar/BarSettingsPopover'
import { BarTimerPopover } from './modules/bar/BarTimerPopover'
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
const barCapture = params.get('mode') === 'barcapture'
const barMusic = params.get('mode') === 'barmusic'
const barTimer = params.get('mode') === 'bartimer'
const barClock = params.get('mode') === 'barclock'
const barMore = params.get('mode') === 'barmore'
const barSections = params.get('mode') === 'barsections'
const barSettings = params.get('mode') === 'barsettings'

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
    !barNotify &&
    !barCapture &&
    !barMusic &&
    !barTimer &&
    !barClock &&
    !barMore &&
    !barSections &&
    !barSettings,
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
      ) : barCapture ? (
        <BarCapturePopover />
      ) : barMusic ? (
        <BarMusicPopover />
      ) : barTimer ? (
        <BarTimerPopover />
      ) : barClock ? (
        <BarClockPopover />
      ) : barMore ? (
        <BarMorePopover />
      ) : barSettings ? (
        <BarSettingsPopover />
      ) : barSections ? (
        <BarSectionsPopover />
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
