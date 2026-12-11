// Regole pronte per i permessi di Claude Code: ognuna si assegna a consenti, chiedi o vieta.

export type PermissionList = 'allow' | 'ask' | 'deny'

export const PERMISSION_LISTS: {
  id: PermissionList
  label: string
  help: string
}[] = [
  { id: 'allow', label: 'Consenti', help: 'Claude la usa senza chiedere.' },
  { id: 'ask', label: 'Chiedi', help: 'Claude chiede conferma ogni volta.' },
  {
    id: 'deny',
    label: 'Vieta',
    help: 'Claude non può usarla, nemmeno se glielo chiedi.',
  },
]

export const PRESET_CATEGORIES = [
  { id: 'git', label: 'Git' },
  { id: 'github', label: 'GitHub CLI' },
  { id: 'node', label: 'npm, pnpm, Yarn' },
  { id: 'tools', label: 'Strumenti di sviluppo' },
  { id: 'files', label: 'File e segreti' },
  { id: 'claude', label: 'Strumenti di Claude' },
  { id: 'web', label: 'Rete' },
  { id: 'docker', label: 'Docker' },
  { id: 'cloud', label: 'Cloud' },
  { id: 'system', label: 'Sistema' },
] as const

export type PresetCategory = (typeof PRESET_CATEGORIES)[number]['id']

export interface PermissionPreset {
  id: string
  category: PresetCategory
  rule: string
  label: string
  help: string
  /** Lista consigliata, proposta come prima scelta. */
  suggested: PermissionList
}

type Row = [id: string, rule: string, label: string, help: string, suggested: PermissionList]

const group = (category: PresetCategory, rows: Row[]): PermissionPreset[] =>
  rows.map(([id, rule, label, help, suggested]) => ({
    id,
    category,
    rule,
    label,
    help,
    suggested,
  }))

export const PERMISSION_PRESETS: PermissionPreset[] = [
  ...group('git', [
    [
      'git-read',
      'Bash(git status *)',
      'Stato di git',
      'git status: file modificati e ramo corrente.',
      'allow',
    ],
    ['git-diff', 'Bash(git diff *)', 'Differenze', 'git diff: cosa è cambiato nei file.', 'allow'],
    ['git-log', 'Bash(git log *)', 'Cronologia', 'git log: elenco dei commit.', 'allow'],
    ['git-show', 'Bash(git show *)', 'Dettaglio di un commit', 'git show: contenuto di un commit.', 'allow'],
    [
      'git-branch',
      'Bash(git branch *)',
      'Elenco dei rami',
      'git branch: rami locali (anche crearli).',
      'allow',
    ],
    ['git-blame', 'Bash(git blame *)', 'Chi ha scritto cosa', 'git blame: autore di ogni riga.', 'allow'],
    ['git-add', 'Bash(git add *)', 'Mettere in stage', 'git add: prepara i file per il commit.', 'allow'],
    [
      'git-fetch',
      'Bash(git fetch *)',
      'Scaricare dal remoto',
      'git fetch: aggiorna i riferimenti remoti, non tocca i file.',
      'allow',
    ],
    ['git-switch', 'Bash(git switch *)', 'Cambiare ramo', 'git switch: passa a un altro ramo.', 'ask'],
    [
      'git-checkout',
      'Bash(git checkout *)',
      'Checkout',
      'git checkout: cambia ramo o ripristina file (può perdere modifiche).',
      'ask',
    ],
    ['git-stash', 'Bash(git stash *)', 'Stash', 'git stash: mette da parte le modifiche.', 'ask'],
    ['git-commit', 'Bash(git commit *)', 'Commit', 'git commit: registra le modifiche.', 'ask'],
    ['git-pull', 'Bash(git pull *)', 'Pull', 'git pull: scarica e unisce le modifiche remote.', 'ask'],
    ['git-merge', 'Bash(git merge *)', 'Merge', 'git merge: unisce un ramo nel corrente.', 'ask'],
    ['git-rebase', 'Bash(git rebase *)', 'Rebase', 'git rebase: riscrive la cronologia del ramo.', 'ask'],
    ['git-tag', 'Bash(git tag *)', 'Tag', 'git tag: crea o elimina etichette di versione.', 'ask'],
    ['git-push', 'Bash(git push *)', 'Push', 'git push: pubblica i commit sul remoto.', 'ask'],
    ['git-reset', 'Bash(git reset *)', 'Reset', 'git reset: sposta il ramo e può scartare lavoro.', 'ask'],
    [
      'deny-force',
      'Bash(git push --force *)',
      'Push forzato',
      'git push --force: sovrascrive la cronologia remota.',
      'deny',
    ],
    ['git-push-f', 'Bash(git push -f *)', 'Push forzato (-f)', 'Forma breve di --force.', 'deny'],
    [
      'git-reset-hard',
      'Bash(git reset --hard *)',
      'Reset --hard',
      'Scarta per sempre le modifiche non committate.',
      'deny',
    ],
    ['git-clean', 'Bash(git clean *)', 'git clean', 'Elimina i file non tracciati.', 'deny'],
  ]),
  ...group('github', [
    ['gh-view', 'Bash(gh pr view *)', 'Vedere una PR', 'gh pr view: dettagli di una pull request.', 'allow'],
    ['gh-list', 'Bash(gh pr list *)', 'Elenco delle PR', 'gh pr list.', 'allow'],
    ['gh-issue-view', 'Bash(gh issue view *)', 'Vedere una issue', 'gh issue view.', 'allow'],
    ['gh-checks', 'Bash(gh pr checks *)', 'Stato della CI', 'gh pr checks: esito dei controlli.', 'allow'],
    ['gh-run', 'Bash(gh run view *)', 'Log delle Actions', 'gh run view: esecuzioni dei workflow.', 'allow'],
    ['gh-pr-create', 'Bash(gh pr create *)', 'Aprire una PR', 'gh pr create.', 'ask'],
    ['gh-pr-merge', 'Bash(gh pr merge *)', 'Unire una PR', 'gh pr merge.', 'ask'],
    ['gh-issue-create', 'Bash(gh issue create *)', 'Aprire una issue', 'gh issue create.', 'ask'],
    ['gh-api', 'Bash(gh api *)', 'API di GitHub', 'gh api: qualsiasi chiamata, anche in scrittura.', 'ask'],
    [
      'gh-repo-delete',
      'Bash(gh repo delete *)',
      'Eliminare una repo',
      'gh repo delete: irreversibile.',
      'deny',
    ],
  ]),
  ...group('node', [
    ['npm-test', 'Bash(npm run test *)', 'npm: test', 'npm run test.', 'allow'],
    ['npm-lint', 'Bash(npm run lint *)', 'npm: lint', 'npm run lint.', 'allow'],
    ['npm-build', 'Bash(npm run build *)', 'npm: build', 'npm run build.', 'allow'],
    ['npm-typecheck', 'Bash(npm run typecheck *)', 'npm: typecheck', 'npm run typecheck.', 'allow'],
    ['npm-format', 'Bash(npm run format *)', 'npm: format', 'npm run format.', 'allow'],
    ['npm-run', 'Bash(npm run *)', 'npm: tutti gli script', 'Qualsiasi script di package.json.', 'ask'],
    ['npm-ls', 'Bash(npm ls *)', 'npm: elenco dipendenze', 'npm ls.', 'allow'],
    ['npm-audit', 'Bash(npm audit *)', 'npm: vulnerabilità', 'npm audit (senza fix).', 'allow'],
    [
      'npm-install',
      'Bash(npm install *)',
      'npm: installare',
      'npm install: aggiunge o aggiorna dipendenze.',
      'ask',
    ],
    ['npm-publish', 'Bash(npm publish *)', 'npm: pubblicare', 'npm publish: pubblica il pacchetto.', 'deny'],
    ['npx', 'Bash(npx *)', 'npx', 'Esegue pacchetti scaricati al volo.', 'ask'],
    ['pnpm-test', 'Bash(pnpm test *)', 'pnpm: test', 'pnpm test.', 'allow'],
    ['pnpm-lint', 'Bash(pnpm lint *)', 'pnpm: lint', 'pnpm lint.', 'allow'],
    ['pnpm-build', 'Bash(pnpm build *)', 'pnpm: build', 'pnpm build.', 'allow'],
    ['pnpm-typecheck', 'Bash(pnpm typecheck *)', 'pnpm: typecheck', 'pnpm typecheck.', 'allow'],
    ['pnpm-run', 'Bash(pnpm run *)', 'pnpm: tutti gli script', 'pnpm run <script>.', 'ask'],
    ['pnpm-add', 'Bash(pnpm add *)', 'pnpm: aggiungere pacchetti', 'pnpm add.', 'ask'],
    ['pnpm-install', 'Bash(pnpm install *)', 'pnpm: installare', 'pnpm install.', 'ask'],
    ['pnpm-dlx', 'Bash(pnpm dlx *)', 'pnpm dlx', 'Esegue pacchetti scaricati al volo.', 'ask'],
    ['pnpm-publish', 'Bash(pnpm publish *)', 'pnpm: pubblicare', 'pnpm publish.', 'deny'],
    ['yarn-test', 'Bash(yarn test *)', 'Yarn: test', 'yarn test.', 'allow'],
    ['yarn-lint', 'Bash(yarn lint *)', 'Yarn: lint', 'yarn lint.', 'allow'],
    ['yarn-build', 'Bash(yarn build *)', 'Yarn: build', 'yarn build.', 'allow'],
    ['yarn-add', 'Bash(yarn add *)', 'Yarn: aggiungere pacchetti', 'yarn add.', 'ask'],
    ['yarn-publish', 'Bash(yarn publish *)', 'Yarn: pubblicare', 'yarn publish.', 'deny'],
  ]),
  ...group('tools', [
    ['tsc', 'Bash(npx tsc *)', 'TypeScript (tsc)', 'Controllo dei tipi.', 'allow'],
    ['biome', 'Bash(npx biome *)', 'Biome', 'Lint e formattazione con Biome.', 'allow'],
    ['eslint', 'Bash(npx eslint *)', 'ESLint', 'Lint con ESLint.', 'allow'],
    ['prettier', 'Bash(npx prettier *)', 'Prettier', 'Formattazione con Prettier.', 'allow'],
    ['vitest', 'Bash(npx vitest *)', 'Vitest', 'Test con Vitest.', 'allow'],
    ['jest', 'Bash(npx jest *)', 'Jest', 'Test con Jest.', 'allow'],
    ['node', 'Bash(node *)', 'Node.js', 'Esegue script JavaScript.', 'ask'],
    ['python', 'Bash(python *)', 'Python', 'Esegue script Python.', 'ask'],
    ['pytest', 'Bash(pytest *)', 'pytest', 'Test Python.', 'allow'],
    ['make', 'Bash(make *)', 'make', 'Target del Makefile.', 'ask'],
    [
      'cdk-synth',
      'Bash(npx cdk synth *)',
      'CDK synth',
      'Genera il template CloudFormation, non pubblica.',
      'allow',
    ],
    [
      'cdk-diff',
      'Bash(npx cdk diff *)',
      'CDK diff',
      'Mostra le differenze con lo stack pubblicato.',
      'allow',
    ],
    ['cdk-deploy', 'Bash(npx cdk deploy *)', 'CDK deploy', 'Pubblica lo stack su AWS.', 'deny'],
    ['cdk-destroy', 'Bash(npx cdk destroy *)', 'CDK destroy', 'Elimina lo stack su AWS.', 'deny'],
    ['fdk', 'Bash(fdk *)', 'Freshworks FDK', 'fdk run, validate, pack…', 'ask'],
    ['zet', 'Bash(zet *)', 'Zoho zet', 'zet run, validate, pack…', 'ask'],
  ]),
  ...group('files', [
    ['deny-env', 'Read(./.env)', 'Leggere .env', 'Il file con le variabili segrete.', 'deny'],
    ['deny-env-all', 'Read(./.env.*)', 'Leggere .env.*', '.env.local, .env.production…', 'deny'],
    ['deny-env-edit', 'Edit(./.env*)', 'Modificare .env', 'Impedisce di scrivere nei file .env.', 'deny'],
    ['deny-secrets', 'Read(./secrets/**)', 'Leggere ./secrets', 'Cartella dei segreti.', 'deny'],
    ['deny-pem', 'Read(./**/*.pem)', 'Leggere certificati .pem', 'Chiavi e certificati.', 'deny'],
    ['deny-key', 'Read(./**/*.key)', 'Leggere file .key', 'Chiavi private.', 'deny'],
    ['deny-ssh', 'Read(~/.ssh/**)', 'Leggere ~/.ssh', 'Le tue chiavi SSH.', 'deny'],
    ['deny-aws', 'Read(~/.aws/**)', 'Leggere ~/.aws', 'Credenziali AWS.', 'deny'],
    ['deny-npmrc', 'Read(~/.npmrc)', 'Leggere ~/.npmrc', 'Può contenere token npm.', 'deny'],
    [
      'deny-lock-edit',
      'Edit(./pnpm-lock.yaml)',
      'Modificare il lockfile pnpm',
      'Il lockfile va cambiato solo dal gestore.',
      'deny',
    ],
    [
      'deny-pkglock-edit',
      'Edit(./package-lock.json)',
      'Modificare package-lock.json',
      'Il lockfile va cambiato solo da npm.',
      'deny',
    ],
    ['edit-src', 'Edit(./src/**)', 'Modificare src', 'Modifiche ai file sorgente senza chiedere.', 'allow'],
    ['edit-test', 'Edit(./test/**)', 'Modificare i test', 'Modifiche nella cartella test.', 'allow'],
    ['edit-ci', 'Edit(./.github/**)', 'Modificare .github', 'Workflow e configurazione di GitHub.', 'ask'],
  ]),
  ...group('claude', [
    ['tool-read', 'Read', 'Leggere i file', 'Lettura di qualunque file del progetto.', 'allow'],
    ['tool-glob', 'Glob', 'Cercare file per nome', 'Ricerca con schemi come **/*.ts.', 'allow'],
    ['tool-grep', 'Grep', 'Cercare nel testo', 'Ricerca nel contenuto dei file.', 'allow'],
    ['tool-edit', 'Edit', 'Modificare i file', 'Tutte le modifiche ai file.', 'ask'],
    ['tool-write', 'Write', 'Creare file', 'Creazione o sovrascrittura di file.', 'ask'],
    ['tool-bash', 'Bash', 'Qualsiasi comando', 'Ogni comando della shell: meglio regole precise.', 'ask'],
    ['tool-task', 'Agent', 'Subagent', 'Avvio di subagent.', 'allow'],
    ['tool-mcp', 'mcp__*', 'Server MCP', 'Tutti gli strumenti dei server MCP.', 'ask'],
  ]),
  ...group('web', [
    ['web-search', 'WebSearch', 'Ricerca sul web', 'Cerca informazioni online.', 'allow'],
    ['web-fetch', 'WebFetch', 'Aprire pagine web', 'Scarica qualsiasi pagina.', 'ask'],
    ['web-docs-github', 'WebFetch(domain:github.com)', 'Pagine di github.com', 'Solo github.com.', 'allow'],
    [
      'web-docs-npm',
      'WebFetch(domain:www.npmjs.com)',
      'Pagine di npmjs.com',
      'Documentazione dei pacchetti.',
      'allow',
    ],
    [
      'web-docs-mdn',
      'WebFetch(domain:developer.mozilla.org)',
      'Documentazione MDN',
      'developer.mozilla.org.',
      'allow',
    ],
    ['web-curl', 'Bash(curl *)', 'curl', 'Richieste HTTP dalla shell.', 'ask'],
    ['web-wget', 'Bash(wget *)', 'wget', 'Download dalla shell.', 'ask'],
    ['web-curl-sh', 'Bash(curl * | sh)', 'curl | sh', 'Esegue script scaricati: pericoloso.', 'deny'],
  ]),
  ...group('docker', [
    ['docker-ps', 'Bash(docker ps *)', 'Container attivi', 'docker ps.', 'allow'],
    ['docker-logs', 'Bash(docker logs *)', 'Log dei container', 'docker logs.', 'allow'],
    ['docker-build', 'Bash(docker build *)', 'Build di immagini', 'docker build.', 'ask'],
    ['docker-compose', 'Bash(docker compose *)', 'Docker Compose', 'Avvio e arresto dei servizi.', 'ask'],
    ['docker-run', 'Bash(docker run *)', 'Avviare container', 'docker run.', 'ask'],
    [
      'docker-prune',
      'Bash(docker system prune *)',
      'Pulizia di Docker',
      'Elimina immagini e volumi.',
      'deny',
    ],
  ]),
  ...group('cloud', [
    ['aws-read', 'Bash(aws * describe-*)', 'AWS: lettura', 'Comandi describe della CLI AWS.', 'allow'],
    ['aws-logs', 'Bash(aws logs *)', 'AWS: CloudWatch Logs', 'Lettura dei log.', 'allow'],
    ['aws-all', 'Bash(aws *)', 'AWS: tutti i comandi', 'Anche quelli che modificano le risorse.', 'ask'],
    ['aws-s3-rm', 'Bash(aws s3 rm *)', 'AWS: eliminare da S3', 'Cancellazione di oggetti S3.', 'deny'],
    ['terraform-plan', 'Bash(terraform plan *)', 'Terraform plan', 'Anteprima delle modifiche.', 'allow'],
    [
      'terraform-apply',
      'Bash(terraform apply *)',
      'Terraform apply',
      'Applica le modifiche all’infrastruttura.',
      'deny',
    ],
  ]),
  ...group('system', [
    ['sys-ls', 'Bash(ls *)', 'Elencare cartelle', 'ls.', 'allow'],
    ['sys-cat', 'Bash(cat *)', 'Mostrare file', 'cat.', 'allow'],
    ['sys-mkdir', 'Bash(mkdir *)', 'Creare cartelle', 'mkdir.', 'allow'],
    ['sys-mv', 'Bash(mv *)', 'Spostare file', 'mv.', 'ask'],
    ['sys-cp', 'Bash(cp *)', 'Copiare file', 'cp.', 'ask'],
    ['sys-rm', 'Bash(rm *)', 'Eliminare file', 'rm.', 'ask'],
    ['deny-rm', 'Bash(rm -rf *)', 'rm -rf', 'Cancellazioni ricorsive senza conferma.', 'deny'],
    ['sys-sudo', 'Bash(sudo *)', 'sudo', 'Comandi da amministratore.', 'deny'],
    ['sys-chmod', 'Bash(chmod *)', 'chmod', 'Cambia i permessi dei file.', 'ask'],
    ['sys-kill', 'Bash(kill *)', 'Terminare processi', 'kill.', 'ask'],
    [
      'sys-ps-remove',
      'Bash(Remove-Item *)',
      'PowerShell: Remove-Item',
      'Cancellazione di file in PowerShell.',
      'ask',
    ],
    ['sys-shutdown', 'Bash(shutdown *)', 'Spegnere il computer', 'shutdown.', 'deny'],
  ]),
]

export const PRESET_BY_ID = new Map(PERMISSION_PRESETS.map((p) => [p.id, p]))

/** Preset che corrispondono alla ricerca (etichetta, regola, descrizione) e alla categoria. */
export function filterPresets(query: string, category: PresetCategory | '' = ''): PermissionPreset[] {
  const q = query.trim().toLowerCase()
  return PERMISSION_PRESETS.filter(
    (p) =>
      (!category || p.category === category) &&
      (!q || `${p.label} ${p.rule} ${p.help}`.toLowerCase().includes(q)),
  )
}

const TOOL =
  /^(Bash|PowerShell|Read|Edit|Write|Glob|Grep|WebFetch|WebSearch|Agent|NotebookEdit|mcp__[\w*-]+)(\(.+\))?$/

/** Forma minima di una regola di permesso: `Strumento` oppure `Strumento(argomento)`. */
export const isPermissionRule = (rule: string): boolean => rule.length <= 300 && TOOL.test(rule.trim())
