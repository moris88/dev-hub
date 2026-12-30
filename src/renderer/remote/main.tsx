import './styles.css'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AuthError, api, initToken } from './api'
import { errorText, Message } from './ui'
import { AlarmsView } from './views/AlarmsView'
import { CalendarView } from './views/CalendarView'
import { EmailView } from './views/EmailView'
import { FilesView } from './views/FilesView'
import { TasksView } from './views/TasksView'
import { TextItemsView } from './views/TextItemsView'
import { TextSendView } from './views/TextSendView'

const SECTIONS = [
  { id: 'tasks', label: 'Task' },
  { id: 'calendar', label: 'Calendario' },
  { id: 'notes', label: 'Note' },
  { id: 'docs', label: 'Documenti' },
  { id: 'email', label: 'Email' },
  { id: 'alarms', label: 'Allarmi' },
  { id: 'files', label: 'File' },
  { id: 'send', label: 'Testo al PC' },
] as const
type Section = (typeof SECTIONS)[number]['id']

function Content({ section }: { section: Section }) {
  switch (section) {
    case 'tasks':
      return <TasksView />
    case 'calendar':
      return <CalendarView />
    case 'notes':
      return <TextItemsView area="notes" noun="la nota" />
    case 'docs':
      return <TextItemsView area="docs" noun="il documento" />
    case 'email':
      return <EmailView />
    case 'alarms':
      return <AlarmsView />
    case 'files':
      return <FilesView />
    case 'send':
      return <TextSendView />
  }
}

function App() {
  const [status, setStatus] = useState<'checking' | 'ok' | 'denied' | 'error'>('checking')
  const [error, setError] = useState('')
  const [section, setSection] = useState<Section>(
    () => (localStorage.getItem('devhub.remote.section') as Section | null) ?? 'tasks',
  )

  useEffect(() => {
    // Senza codice di accesso il server non chiede il token: si decide solo con la risposta di `ping`.
    initToken()
    api
      .get('ping')
      .then(() => setStatus('ok'))
      .catch((e: unknown) => {
        setError(errorText(e))
        setStatus(e instanceof AuthError ? 'denied' : 'error')
      })
  }, [])

  const choose = (s: Section) => {
    setSection(s)
    localStorage.setItem('devhub.remote.section', s)
  }

  if (status === 'checking') return <Message>Connessione…</Message>
  if (status !== 'ok')
    return (
      <Message tone="error">
        {status === 'denied'
          ? 'Accesso non autorizzato: in Dev Hub apri Strumenti → Accesso remoto e inquadra di nuovo il QR code.'
          : `Server non raggiungibile: ${error}`}
      </Message>
    )

  return (
    <div className="flex h-dvh w-full min-w-0 flex-col overflow-hidden">
      <header className="flex items-center gap-2 border-slate-800 border-b px-3 py-2">
        <strong className="text-emerald-400">Dev Hub</strong>
        <span className="text-slate-500 text-sm">remoto</span>
      </header>
      <main className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
        <Content section={section} />
      </main>
      <nav
        aria-label="Sezioni"
        className="grid shrink-0 grid-cols-4 border-slate-800 border-t pb-[env(safe-area-inset-bottom)]"
      >
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-current={section === s.id ? 'page' : undefined}
            onClick={() => choose(s.id)}
            className={`min-w-0 px-1 py-3 text-center text-xs leading-tight ${
              section === s.id
                ? 'border-emerald-400 border-t-2 text-white'
                : 'border-t-2 border-transparent text-slate-400'
            }`}
          >
            {s.label}
          </button>
        ))}
      </nav>
    </div>
  )
}

const root = document.getElementById('root')
if (root)
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
