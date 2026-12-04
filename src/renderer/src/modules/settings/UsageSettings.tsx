import {
  budgetStatus,
  formatTokens,
  PERIOD_LABEL,
  spent,
  summarize,
  type UsageData,
  type UsagePeriod,
  usageToCsv,
} from '@shared/ai-usage'
import { useAtom } from 'jotai'
import { Download, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  field,
  Label,
  SectionTitle,
  useToast,
} from '../../components/ui'
import { settingsAtom } from '../../store/atoms'

const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const PERIODS = Object.keys(PERIOD_LABEL) as UsagePeriod[]
const MAX_BARS = 62
const fmt = (n: number) => n.toLocaleString('it-IT')
const dayLabel = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })

/** Impostazioni → AI → Utilizzo token: consumo registrato dalle chiamate AI di Dev Hub e tetto mensile (solo avviso). */
export function UsageSettings() {
  const toast = useToast()
  const [settings, setSettings] = useAtom(settingsAtom)
  const [data, setData] = useState<UsageData | null>(null)
  const [period, setPeriod] = useState<UsagePeriod>('month')
  const [budgetDraft, setBudgetDraft] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await window.desktop.ai.usage())
    } catch (e) {
      const why = (e instanceof Error ? e.message : String(e)).replace(
        /^Error invoking remote method '[^']+': (Error: )?/,
        '',
      )
      toast('error', `Impossibile leggere il consumo di token: ${why}`)
    }
  }, [toast])
  useEffect(() => {
    void load()
  }, [load])

  const today = localDay()
  const summary = useMemo(() => (data ? summarize(data, period, today) : null), [data, period, today])
  const budget = data ? budgetStatus(data, settings.ai.monthlyTokenBudget, today) : null
  const peak = summary ? Math.max(1, ...summary.byDay.map((d) => spent(d.total))) : 1
  const bars = summary ? summary.byDay.slice(-MAX_BARS) : []
  const empty = !summary || summary.total.calls === 0

  const saveBudget = async () => {
    const n = Number(budgetDraft?.replace(/[.\s]/g, '') || 0)
    if (!Number.isFinite(n) || n < 0)
      return toast('error', 'Inserisci un numero di token valido (0 = nessun tetto).')
    try {
      setSettings(await window.desktop.data.saveSettings({ aiMonthlyTokenBudget: n }))
      setBudgetDraft(null)
      toast('success', n > 0 ? 'Tetto mensile salvato.' : 'Tetto mensile rimosso.')
    } catch {
      toast('error', 'Salvataggio non riuscito.')
    }
  }

  const exportCsv = async () => {
    if (!data) return
    try {
      if (await window.desktop.files.saveText(`token-${today}.csv`, usageToCsv(data), 'File CSV', 'csv'))
        toast('success', 'Esportato.')
    } catch {
      toast('error', 'Esportazione non riuscita.')
    }
  }

  const reset = async () => {
    const ok = await askConfirm({
      title: 'Azzera il consumo',
      text: 'Cancello tutto lo storico dei token registrati da Dev Hub. Non si può annullare.',
      confirmLabel: 'Azzera',
      danger: true,
    })
    if (!ok) return
    try {
      await window.desktop.ai.resetUsage()
      await load()
      toast('success', 'Storico azzerato.')
    } catch {
      toast('error', 'Operazione non riuscita.')
    }
  }

  return (
    <section className="space-y-4" aria-label="Utilizzo token">
      <SectionTitle>Utilizzo token</SectionTitle>
      <p className="text-slate-400 text-sm">
        Conta i token delle chiamate AI fatte da Dev Hub (stime, assistente, documenti, email, Git…), come li
        riporta Anthropic. Non include l’uso su claude.ai o in altri strumenti, né lo storico precedente a
        questa funzione. «Usati» = input + output + scrittura in cache; la lettura dalla cache costa molto
        meno ed è mostrata a parte. I dati restano in <code>ai-usage.json</code>, senza testi né chiavi.
      </p>

      <div role="group" aria-label="Periodo" className="flex flex-wrap gap-1.5">
        {PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={period === p}
            className={period === p ? btnPrimary : btnSecondary}
            onClick={() => setPeriod(p)}
          >
            {PERIOD_LABEL[p]}
          </button>
        ))}
        <button type="button" className={btnSecondary} onClick={() => void load()}>
          <RefreshCw size={14} /> Aggiorna
        </button>
      </div>

      {summary && (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Totali del periodo">
          {[
            ['Token usati', formatTokens(spent(summary.total))],
            ['Chiamate', fmt(summary.total.calls)],
            ['Input', formatTokens(summary.total.input + summary.total.cacheWrite)],
            ['Output', formatTokens(summary.total.output)],
            ['Letti da cache', formatTokens(summary.total.cacheRead)],
          ].map(([k, v]) => (
            <div key={k} className="border border-slate-800 bg-slate-900 p-2">
              <dt className="text-slate-500 text-xs">{k}</dt>
              <dd className="font-semibold text-lg text-slate-100">{v}</dd>
            </div>
          ))}
        </dl>
      )}

      {empty && data && (
        <p className="text-slate-500 text-sm">Nessuna chiamata AI registrata in questo periodo.</p>
      )}

      {summary && !empty && (
        <>
          <div>
            <p className="mb-1 text-slate-400 text-xs">Token usati per giorno (il picco è {fmt(peak)})</p>
            <div
              className="flex h-24 items-end gap-px border-slate-800 border-b"
              role="img"
              aria-label="Token usati per giorno"
            >
              {bars.map((d) => {
                const n = spent(d.total)
                return (
                  <div
                    key={d.day}
                    title={`${dayLabel(d.day)}: ${fmt(n)} token, ${d.total.calls} chiamate`}
                    className="min-w-px flex-1 rounded-t-[2px] bg-sky-500/80 hover:bg-sky-400"
                    style={{ height: `${n > 0 ? Math.max(3, (n / peak) * 100) : 0}%` }}
                  />
                )
              })}
            </div>
            <div className="mt-1 flex justify-between text-slate-500 text-xs">
              <span>{bars[0] ? dayLabel(bars[0].day) : ''}</span>
              <span>{bars.length ? dayLabel(bars[bars.length - 1]?.day ?? today) : ''}</span>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                ['Per funzione', summary.byFeature],
                ['Per modello', summary.byModel],
              ] as const
            ).map(([title, rows]) => (
              <table key={title} className="w-full text-left text-sm">
                <caption className="pb-1 text-left font-medium text-slate-300">{title}</caption>
                <thead className="text-slate-500 text-xs">
                  <tr>
                    <th scope="col" className="font-normal">
                      Nome
                    </th>
                    <th scope="col" className="text-right font-normal">
                      Chiamate
                    </th>
                    <th scope="col" className="text-right font-normal">
                      Token
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key} className="border-slate-800 border-t">
                      <td className="py-1 pr-2 text-slate-200">{r.label}</td>
                      <td className="py-1 text-right text-slate-400">{fmt(r.counts.calls)}</td>
                      <td className="py-1 text-right text-slate-200">{formatTokens(spent(r.counts))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
        </>
      )}

      <div className="space-y-2 border-slate-800 border-t pt-4">
        <Label text="Tetto mensile di token (0 = nessun tetto)">
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              className={`${field} max-w-48`}
              value={
                budgetDraft ?? (settings.ai.monthlyTokenBudget ? String(settings.ai.monthlyTokenBudget) : '')
              }
              placeholder="es. 2000000"
              onChange={(e) => setBudgetDraft(e.target.value)}
            />
            <button
              type="button"
              className={btnSecondary}
              disabled={budgetDraft === null}
              onClick={() => void saveBudget()}
            >
              Salva tetto
            </button>
          </div>
        </Label>
        <p className="text-slate-500 text-xs">
          È solo un avviso: le richieste non vengono bloccate. Si calcola sul mese corrente.
        </p>
        {budget && budget.level !== 'none' && (
          <div>
            <div
              role="progressbar"
              aria-label="Consumo del mese rispetto al tetto"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, Math.round(budget.ratio * 100))}
              className="h-2 w-full overflow-hidden bg-slate-800"
            >
              <div
                className={`h-full ${budget.level === 'over' ? 'bg-red-500' : budget.level === 'warn' ? 'bg-amber-500' : 'bg-emerald-600'}`}
                style={{ width: `${Math.min(100, budget.ratio * 100)}%` }}
              />
            </div>
            <p
              className={`mt-1 text-sm ${budget.level === 'over' ? 'text-red-300' : budget.level === 'warn' ? 'text-amber-200' : 'text-slate-400'}`}
            >
              {fmt(budget.used)} di {fmt(budget.budget)} token questo mese ({Math.round(budget.ratio * 100)}%)
              {budget.level === 'over'
                ? ': tetto superato'
                : budget.level === 'warn'
                  ? ': vicino al tetto'
                  : ''}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={btnSecondary}
          disabled={empty && !data}
          onClick={() => void exportCsv()}
        >
          <Download size={14} /> Esporta CSV
        </button>
        <button type="button" className={btnSecondary} onClick={() => void reset()}>
          <Trash2 size={14} /> Azzera storico
        </button>
      </div>
    </section>
  )
}
