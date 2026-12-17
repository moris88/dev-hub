import { newDoc } from '@shared/factories'
import type { GitRepo } from '@shared/git'
import {
  type AuditReport,
  type AuditVuln,
  auditToMarkdown,
  SEVERITIES,
  SEVERITY_LABEL,
  type Severity,
} from '@shared/git-audit'
import { Copy, ExternalLink, FileText, ShieldAlert, Sparkles, Wrench } from 'lucide-react'
import { useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { askConfirm, btnDanger, btnPrimary, btnSecondary, Empty, Modal, useToast } from '../../components/ui'
import { useDocs } from '../../store/documents'
import { cleanError } from './HistoryTab'
import { useHookOutput } from './HookOutput'

// produzione = finisce nell'app distribuita (attenzione); sviluppo = solo build e test
const SCOPE_LABEL: Record<NonNullable<AuditVuln['scope']>, string> = {
  prod: 'Produzione',
  dev: 'Sviluppo',
}

const SCOPE_TONE: Record<NonNullable<AuditVuln['scope']>, string> = {
  prod: 'border-amber-400/50 bg-amber-500/10 text-amber-200',
  dev: 'border-slate-700 bg-slate-900 text-slate-400',
}

const TONE: Record<Severity, string> = {
  critical: 'border-red-400/60 bg-red-500/10 text-red-200',
  high: 'border-orange-400/60 bg-orange-500/10 text-orange-200',
  moderate: 'border-amber-400/50 bg-amber-500/10 text-amber-200',
  low: 'border-slate-600 bg-slate-800 text-slate-300',
  info: 'border-slate-700 bg-slate-900 text-slate-400',
}

const FIX_TEXT: Record<AuditVuln['fix'], string> = {
  none: 'Nessuna correzione',
  safe: 'Correzione compatibile',
  major: 'Serve una versione maggiore',
  unknown: 'Correzione non indicata',
}

const today = () => new Date().toLocaleDateString('it-IT')

/** Scheda «Vulnerabilità»: audit delle dipendenze, correzione automatica, report nei documenti e guida di migrazione con l'AI. */
export function AuditTab({ repo, onChanged }: { repo: GitRepo; onChanged: () => void | Promise<void> }) {
  const toast = useToast()
  const { save } = useDocs()
  const { live, begin } = useHookOutput()
  const [report, setReport] = useState<AuditReport | null>(null)
  const [lockfile, setLockfile] = useState('')
  const [fixAvailable, setFixAvailable] = useState(false)
  const [busy, setBusy] = useState<'audit' | 'fix' | null>(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<Severity | ''>('')
  const [fixNote, setFixNote] = useState('')
  const [migrating, setMigrating] = useState<{
    vuln: AuditVuln
    guide: string | null
  } | null>(null)

  const run = async () => {
    setBusy('audit')
    setError('')
    setFixNote('')
    try {
      const r = await window.desktop.git.audit.run(repo.id)
      setReport(r.report)
      setLockfile(r.lockfile)
      setFixAvailable(r.fixAvailable)
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(null)
    }
  }

  const fix = async (force = false) => {
    const ok = await askConfirm({
      title: force ? 'Correzione forzata' : 'Correzione automatica',
      text: force
        ? 'Ammetto anche salti di versione maggiore, che possono rompere la compatibilità. Con npm eseguo «audit fix --force»; con pnpm e Yarn 1 porto all’ultima versione le dipendenze dirette vulnerabili. Modifica package.json e il lockfile e installa i pacchetti (con gli script di installazione). Le modifiche restano non committate: provale prima di committare.'
        : 'Aggiorno le dipendenze vulnerabili senza salti di versione maggiore. Il gestore modifica package.json e il lockfile e installa i pacchetti, eseguendo gli script di installazione come in una normale installazione. Le modifiche restano non committate nella scheda Modifiche.',
      confirmLabel: force ? 'Correggi con --force' : 'Correggi',
    })
    if (!ok) return
    setBusy('fix')
    setError('')
    try {
      const r = await window.desktop.git.audit.fix(repo.id, begin(), force)
      if (r.after) setReport(r.after)
      setFixNote(r.note)
      toast(
        r.ok ? 'success' : 'error',
        r.ok
          ? `Vulnerabilità: da ${r.before.total} a ${r.after?.total ?? '?'}.`
          : 'La correzione non è riuscita del tutto: guarda l’output.',
      )
      await onChanged()
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(null)
    }
  }

  const markdown = () => (report ? auditToMarkdown(report, { repo: repo.name, date: today() }) : '')

  const saveDoc = async (title: string, content: string, tag: string) => {
    try {
      await save(newDoc({ title, content, tags: [tag] }))
      toast('success', `Salvato nei documenti con il tag «${tag}».`)
    } catch {
      toast('error', 'Salvataggio non riuscito.')
    }
  }

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast('success', 'Copiato.')
    } catch {
      toast('error', 'Copia non riuscita.')
    }
  }

  const migrate = async (vuln: AuditVuln) => {
    setMigrating({ vuln, guide: null })
    try {
      const r = await window.desktop.git.audit.migrate(repo.id, {
        name: vuln.name,
        from: vuln.installed,
        to: vuln.fixVersion,
        title: vuln.title,
        direct: vuln.direct,
      })
      setMigrating({ vuln, guide: r.guide })
    } catch (e) {
      setMigrating(null)
      toast('error', cleanError(e))
    }
  }

  const shown = useMemo(
    () => (report ? report.vulns.filter((v) => !filter || v.severity === filter) : []),
    [report, filter],
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btnPrimary} disabled={busy !== null} onClick={() => void run()}>
          <ShieldAlert size={14} />{' '}
          {busy === 'audit' ? 'Controllo…' : report ? 'Ricontrolla' : 'Controlla le dipendenze'}
        </button>
        {report && fixAvailable && report.total > 0 && (
          <button
            type="button"
            className={btnSecondary}
            disabled={busy !== null}
            onClick={() => void fix(false)}
          >
            <Wrench size={14} /> {busy === 'fix' ? 'Correggo…' : 'Correggi automaticamente'}
          </button>
        )}
        {report && fixAvailable && report.vulns.some((v) => v.fix === 'major' || v.fix === 'unknown') && (
          <button type="button" className={btnDanger} disabled={busy !== null} onClick={() => void fix(true)}>
            <Wrench size={14} /> Correzione forzata
          </button>
        )}
        {report && (
          <>
            <button
              type="button"
              className={btnSecondary}
              onClick={() =>
                void saveDoc(`Vulnerabilità: ${repo.name} (${today()})`, markdown(), 'audit-vulnerabilita')
              }
            >
              <FileText size={14} /> Salva nei documenti
            </button>
            <button type="button" className={btnSecondary} onClick={() => void copy(markdown())}>
              <Copy size={14} /> Copia Markdown
            </button>
          </>
        )}
      </div>
      <p className="text-slate-500 text-xs">
        Usa l’audit del gestore di pacchetti della repo (rilevato dal lockfile) e ha bisogno della rete. Non
        modifica nulla finché non premi «Correggi automaticamente» o «Correzione forzata».
      </p>
      {error && (
        <p role="alert" className="text-red-300 text-sm">
          {error}
        </p>
      )}
      {live.audit && (
        <section aria-label="Output della correzione">
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap border border-slate-800 bg-slate-950 p-2 font-mono text-slate-300 text-xs">
            {live.audit}
          </pre>
        </section>
      )}
      {fixNote && <p className="text-amber-200 text-sm">{fixNote}</p>}
      {!report && !error && busy !== 'audit' && (
        <Empty>Premi «Controlla le dipendenze» per cercare le vulnerabilità note.</Empty>
      )}
      {report && (
        <>
          <p className="text-slate-400 text-xs">
            Gestore: {report.pm}
            {report.berry ? ' (Yarn 2+: formato dell’audit non verificato)' : ''} · lockfile {lockfile} ·{' '}
            {report.total === 0 ? 'nessuna vulnerabilità nota' : `${report.total} pacchetti vulnerabili`}
          </p>
          {report.total > 0 && (
            <div role="group" aria-label="Filtra per gravità" className="flex flex-wrap gap-1.5">
              <button
                type="button"
                aria-pressed={filter === ''}
                className={filter === '' ? btnPrimary : btnSecondary}
                onClick={() => setFilter('')}
              >
                Tutte ({report.vulns.length})
              </button>
              {SEVERITIES.filter((s) => report.counts[s] > 0).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={filter === s}
                  className={filter === s ? btnPrimary : btnSecondary}
                  onClick={() => setFilter(filter === s ? '' : s)}
                >
                  {SEVERITY_LABEL[s]} ({report.counts[s]})
                </button>
              ))}
            </div>
          )}
          <ul aria-label="Vulnerabilità" className="flex flex-col gap-2">
            {shown.map((v) => (
              <li key={v.name} className="border border-slate-800 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`border px-1.5 py-0.5 text-xs ${TONE[v.severity]}`}>
                    {SEVERITY_LABEL[v.severity]}
                  </span>
                  <span className="font-mono">
                    {v.name}
                    {v.installed ? ` ${v.installed}` : ''}
                  </span>
                  {v.scope && (
                    <span className={`border px-1.5 py-0.5 text-xs ${SCOPE_TONE[v.scope]}`}>
                      {SCOPE_LABEL[v.scope]}
                    </span>
                  )}
                  <span className="text-slate-500 text-xs">
                    {v.direct === null ? '' : v.direct ? 'diretta' : 'indiretta'}
                    {v.advisories > 1 ? ` · ${v.advisories} avvisi` : ''}
                  </span>
                </div>
                <p className="mt-1 text-slate-300">{v.title}</p>
                <p className="mt-1 text-slate-500 text-xs">
                  {FIX_TEXT[v.fix]}
                  {v.fixVersion ? ` (${v.fixVersion})` : ''}
                  {v.range ? ` · versioni vulnerabili ${v.range}` : ''}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {v.url && (
                    <button
                      type="button"
                      className={btnSecondary}
                      onClick={() =>
                        void window.desktop.git.github.open(v.url).catch((e) => toast('error', cleanError(e)))
                      }
                    >
                      <ExternalLink size={14} /> Dettagli
                    </button>
                  )}
                  {(v.fix === 'major' || v.fix === 'unknown') && (
                    <button type="button" className={btnSecondary} onClick={() => void migrate(v)}>
                      <Sparkles size={14} /> Guida alla migrazione
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {migrating && (
        <Modal title={`Migrazione di ${migrating.vuln.name}`} onClose={() => setMigrating(null)}>
          {migrating.guide === null ? (
            <p className="text-slate-400 text-sm">
              Preparo la guida… All’AI vanno solo il nome del pacchetto e le righe che lo importano.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="md max-h-[60vh] overflow-auto">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{migrating.guide}</ReactMarkdown>
              </div>
              <p className="text-slate-500 text-xs">
                Scritta dall’AI senza leggere le note di rilascio: verificale prima di applicare. Non è stato
                modificato nulla.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => void copy(migrating.guide ?? '')}
                >
                  <Copy size={14} /> Copia
                </button>
                <button
                  type="button"
                  className={btnPrimary}
                  onClick={() =>
                    void saveDoc(
                      `Migrazione di ${migrating.vuln.name}: ${repo.name}`,
                      migrating.guide ?? '',
                      'migrazione',
                    )
                  }
                >
                  <FileText size={14} /> Salva nei documenti
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
