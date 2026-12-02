import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { StickyWindow } from './modules/notes/StickyWindow'
import { QuickCapture } from './modules/quick/QuickCapture'
import './styles/index.css'

const params = new URLSearchParams(window.location.search)
const stickyId = params.get('mode') === 'sticky' ? params.get('id') : null

const quick = params.get('mode') === 'quick'

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <ErrorBoundary>
      {quick ? <QuickCapture /> : stickyId ? <StickyWindow noteId={stickyId} /> : <App />}
    </ErrorBoundary>
  </StrictMode>,
)
