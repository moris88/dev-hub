import {
  type CommandDef,
  type CommandName,
  filterByLabel,
  findCommand,
  parseCommandInput,
  parseThemeArg,
  parseTimerMinutes,
  suggestCommands,
  THEME_ARGS,
} from '@shared/commands'
import type { QuickCreateInput } from '@shared/ipc'
import { startTimer, TIMER_MAX_SEC } from '@shared/timers'
import { useSetAtom } from 'jotai'
import { ChevronRight, Command } from 'lucide-react'
import { useMemo } from 'react'
import { useNavItems } from '../lib/nav'
import { applyTheme, loadTheme, saveTheme } from '../lib/theme'
import { cleanError } from '../modules/git/HistoryTab'
import { viewAtom } from '../store/atoms'
import { browserSiteAtom } from '../store/browser'
import type { Hit } from './searchTypes'
import { askConfirm, useToast } from './ui'
import { useOpenInBrowser } from './useOpenInBrowser'

const GIT_REPO_KEY = 'devhub.git.repo'
const CREATE: Partial<Record<CommandName, { kind: QuickCreateInput['kind']; empty: string }>> = {
  doc: { kind: 'doc', empty: 'new-doc' },
  snippet: { kind: 'code', empty: 'new-code' },
  api: { kind: 'api', empty: 'new-api' },
  email: { kind: 'email', empty: 'new-email' },
}

/** Risultati per un testo che inizia con «/»: suggerimenti dei comandi o il comando pronto da eseguire. */
export function useCommandHits(query: string): Hit[] {
  const nav = useNavItems()
  const setView = useSetAtom(viewAtom)
  const setSite = useSetAtom(browserSiteAtom)
  const toast = useToast()
  const openInBrowser = useOpenInBrowser()

  // biome-ignore lint/correctness/useExhaustiveDependencies: le azioni usano setter stabili e toast
  return useMemo(() => {
    const parsed = parseCommandInput(query)
    if (!parsed) return []
    const fail = (e: unknown) => toast('error', cleanError(e))
    const quick = (id: string) => void window.desktop.quick.run(id).catch(fail)

    const git = async (name: 'fetch' | 'pull' | 'push') => {
      const id = localStorage.getItem(GIT_REPO_KEY) ?? ''
      const repo = (await window.desktop.git.repos.list()).find((r) => r.id === id)
      if (!repo) return toast('error', 'Nessuna repo aperta: apri prima una repo nella sezione Git.')
      const ok = await askConfirm({
        title: `Git ${name}`,
        text: `Eseguire «git ${name}» sulla repo «${repo.name}»?`,
        confirmLabel: name[0].toUpperCase() + name.slice(1),
      })
      if (!ok) return
      const runId = crypto.randomUUID()
      const sync = window.desktop.git.sync
      const out =
        name === 'fetch'
          ? await sync.fetch(repo.id, runId)
          : name === 'pull'
            ? await sync.pull(repo.id, { autostash: false, runId })
            : await sync.push(repo.id, {
                forceWithLease: false,
                skipHooks: false,
                runId,
              })
      toast(out.ok ? 'success' : 'error', out.message || (out.ok ? 'Fatto.' : 'Operazione non riuscita.'))
    }

    const hit = (
      cmd: CommandDef,
      key: string,
      title: string,
      go: () => unknown,
      detail = cmd.label,
    ): Hit => ({
      key: `cmd-${cmd.name}-${key}`,
      group: 'Comandi',
      title,
      detail,
      icon: ChevronRight,
      go: () => void Promise.resolve(go()).catch(fail),
    })

    // Nome ancora incompleto: elenco dei comandi che iniziano così.
    if (!parsed.complete)
      return suggestCommands(parsed).map((c) => ({
        key: `cmd-${c.name}`,
        group: `Comandi · ${c.group}`,
        title: `/${c.name}${c.usage ? ` ${c.usage}` : ''}`,
        detail: c.label,
        icon: Command,
        // Scelto senza argomento: se ne serve uno lo si scrive, altrimenti si esegue.
        go: () => undefined,
        fill: `/${c.name} `,
      }))

    const cmd = findCommand(parsed.name)
    if (!cmd) return []
    const args = parsed.args
    const need = (text: string): Hit[] => [{ ...hit(cmd, 'need', text, () => undefined), fill: query }]

    switch (cmd.name) {
      case 'apri':
        return filterByLabel(
          nav.ids.flatMap((id) => nav.byId[id] ?? []),
          args,
        ).map((n) =>
          hit(cmd, n.id, `Apri ${n.label}`, () => {
            setSite(n.view === 'browser' ? n.siteId : null)
            setView(n.view)
          }),
        )
      case 'task':
        return [
          args
            ? hit(cmd, 'go', `Crea il task «${args}»`, async () => {
                await window.desktop.quick.saveTask(args, '')
                setView('work')
                toast('success', `Task «${args}» creato.`)
              })
            : hit(cmd, 'go', 'Apri Progetti e task', () => setView('work')),
        ]
      case 'nota':
        return [
          args
            ? hit(cmd, 'go', `Crea la nota «${args}»`, async () => {
                await window.desktop.quick.saveNote(args)
                toast('success', 'Nota adesiva creata.')
              })
            : hit(cmd, 'go', 'Nuova nota adesiva', () => quick('new-note')),
        ]
      case 'doc':
      case 'snippet':
      case 'api':
      case 'email': {
        const c = CREATE[cmd.name]
        if (!c) return []
        return [
          hit(cmd, 'go', args ? `${cmd.label}: «${args}»` : cmd.label, () =>
            args ? window.desktop.quick.create({ kind: c.kind, text: args }) : quick(c.empty),
          ),
        ]
      }
      case 'timer': {
        const min = parseTimerMinutes(args, TIMER_MAX_SEC / 60)
        if (min === null) return need(`Scrivi i minuti, da 1 a ${TIMER_MAX_SEC / 60}: /timer 25`)
        return [
          hit(cmd, 'go', `Avvia un timer di ${min} minuti`, async () => {
            await window.desktop.timers.save(startTimer(min * 60, '', new Date()))
            toast('success', `Timer di ${min} minuti avviato.`)
          }),
        ]
      }
      case 'cattura':
        return [
          hit(cmd, 'region', 'Cattura una porzione dello schermo', () => quick('capture-region')),
          hit(cmd, 'all', 'Cattura tutti gli schermi', () => quick('capture-all')),
        ].filter((h) => !/^tutt/i.test(args) || h.key.endsWith('all'))
      case 'chiedi':
        if (!args) return need('Scrivi la domanda: /chiedi come si fa un rebase?')
        return [hit(cmd, 'go', `Chiedi all’AI: «${args}»`, () => window.desktop.quick.ask(args))]
      case 'web':
        if (!args) return need('Scrivi un indirizzo: /web react.dev')
        return [
          hit(cmd, 'go', `Apri ${args} nel browser`, async () => {
            if (!(await openInBrowser(args)))
              toast('error', 'Indirizzo non valido: scrivi un sito http o https.')
          }),
        ]
      case 'tema': {
        const mode = parseThemeArg(args)
        const options = filterByLabel(
          Object.entries(THEME_ARGS).map(([label, value]) => ({
            label,
            value,
          })),
          mode ? '' : args,
        ).filter((o) => !mode || o.value === mode)
        return options.map((o) =>
          hit(cmd, o.value, `Tema ${o.label}`, () => {
            const prefs = { ...loadTheme(), mode: o.value }
            saveTheme(prefs)
            applyTheme(prefs, true)
          }),
        )
      }
      case 'fetch':
      case 'pull':
      case 'push': {
        const name = cmd.name
        return [hit(cmd, 'go', `git ${name} sulla repo aperta`, () => git(name), 'Chiede conferma prima')]
      }
    }
  }, [query, nav])
}
