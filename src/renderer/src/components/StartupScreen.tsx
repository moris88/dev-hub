import {
  CalendarDays,
  CheckSquare,
  GitBranch,
  Loader2,
  Sparkles,
  SquareTerminal,
  StickyNote,
} from 'lucide-react'
import appIcon from '../assets/icon.png'
import { INTRO_MS } from '../lib/startup'
import { useSeason } from '../lib/useSeason'
import { SeasonArt } from './SeasonArt'
import { StartupMascot } from './StartupMascot'

const TILES = [
  { icon: CheckSquare, label: 'Task e progetti' },
  { icon: CalendarDays, label: 'Planner settimanale' },
  { icon: StickyNote, label: 'Note e documenti' },
  { icon: GitBranch, label: 'Git e GitHub' },
  { icon: SquareTerminal, label: 'IDE e terminale' },
  { icon: Sparkles, label: 'Chat AI' },
]

/**
 * Schermata di avvio: presenta l'app e a chi è rivolta. Dura almeno INTRO_MS; se i dati
 * non sono ancora pronti dopo la presentazione (`busy`) mostra anche un normale caricamento.
 */
export function StartupScreen({
  busy = false,
  ready = false,
  error,
}: {
  busy?: boolean
  ready?: boolean
  error?: string
}) {
  const season = useSeason()
  return (
    <div
      role="status"
      aria-label="Avvio di Dev Hub"
      className="grid h-full place-items-center overflow-hidden bg-canvas px-6 py-8 text-slate-300"
    >
      <div className="w-full max-w-xl space-y-6 text-center">
        <div className="mx-auto grid max-w-md grid-cols-3 gap-2">
          {TILES.map(({ icon: Icon, label }, i) => (
            <div
              key={label}
              className="splash-tile flex flex-col items-center gap-2 border border-slate-800 bg-panel px-2 py-3 text-xs"
              style={{ animationDelay: `${i * 180}ms` }}
            >
              <Icon size={20} className="text-emerald-400" />
              <span>{label}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-col items-center gap-3">
          {season && <SeasonArt id={season.id} />}
          <img src={appIcon} alt="" width={56} height={56} className="splash-logo" />
          <StartupMascot />
          <h1 className="font-semibold text-2xl text-slate-100">Dev Hub</h1>
          <p className="max-w-md text-slate-400 text-sm">
            Il tuo spazio da sviluppatore: task, progetti, calendario, note, documenti, codice, Git e Claude
            Code in un'unica app. Tutto resta sul tuo computer.
          </p>
          <p className="max-w-md text-slate-500 text-xs">
            Pensata per chi lavora su più progetti e vuole pianificare la settimana senza cambiare finestra.
          </p>
        </div>

        <div className="space-y-2">
          <div className="mx-auto h-0.5 w-64 bg-slate-800">
            <div
              className="splash-bar h-full bg-emerald-400"
              style={{ animationDuration: `${INTRO_MS}ms` }}
            />
          </div>
          {busy && !error && (
            <p className="flex items-center justify-center gap-2 text-slate-400 text-sm">
              <Loader2 size={14} className="animate-spin" /> Caricamento…
            </p>
          )}
          {ready && !error && <p className="text-emerald-300 text-sm">Pronto</p>}
          {error && <p className="text-red-300 text-sm">{error}</p>}
        </div>

        <p className="text-slate-500 text-xs">Realizzato da Maurizio Tolomeo</p>
      </div>
    </div>
  )
}
