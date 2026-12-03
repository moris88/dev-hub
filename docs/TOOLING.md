# Tooling di qualità: Husky, Commitlint, Secretlint, Vitest e Claude Code

Guida per capire **a cosa servono**, **perché sono importanti** e **come integrarli** in progetti esistenti che ne sono sprovvisti.
Gli esempi usano **pnpm** (Node >= 22) e la configurazione di questo template come riferimento.

---

## Panoramica

| Strumento       | Cosa fa                                                   | Quando interviene      | Problema che risolve                                |
| --------------- | --------------------------------------------------------- | ---------------------- | --------------------------------------------------- |
| **Husky**       | Esegue script sui git hook                                | `commit`, `push`       | Controlli dimenticati / saltati                     |
| **lint-staged** | Lancia lint/format solo sui file in stage                 | `pre-commit`           | Hook lenti su tutto il repo                         |
| **Commitlint**  | Valida il messaggio di commit (Conventional Commits)      | `commit-msg`           | Storia git illeggibile, changelog impossibili       |
| **Secretlint**  | Blocca token, chiavi, password nel codice                 | `pre-commit` + CI      | Segreti finiti su GitHub                            |
| **Vitest**      | Test unitari/componenti + coverage                        | locale, `pre-push`, CI | Regressioni, refactor senza rete di sicurezza       |
| **Claude Code** | Assistente AI con regole di progetto e permessi espliciti | durante lo sviluppo    | AI che ignora le convenzioni o legge file sensibili |

Flusso complessivo:

```
git commit ─► pre-commit  (lint-staged: eslint + prettier + secretlint)
           ─► commit-msg  (commitlint)
git push   ─► pre-push    (audit + build + test:coverage)
PR         ─► GitHub Actions (stessi controlli, non aggirabili con --no-verify)
```

---

## 1. Husky (+ lint-staged)

### A cosa serve

Husky installa i **git hook** dentro il repository (cartella `.husky/`), versionati e condivisi da tutto il team. Senza Husky gli hook vivono in `.git/hooks`, che non è versionato: ognuno ha i suoi (o nessuno).

**lint-staged** fa girare i controlli **solo sui file modificati in stage**, quindi il pre-commit resta veloce anche su repo grandi.

### Perché è importante

- Gli errori vengono intercettati **prima** che arrivino in PR → meno giri di review.
- Formattazione uniforme senza discussioni.
- È il "collante" che attiva commitlint, secretlint e i test in automatico.

### Installazione

```bash
pnpm add -D husky lint-staged
pnpm exec husky init
```

`husky init` crea `.husky/pre-commit` e aggiunge in `package.json`:

```json
"scripts": {
  "prepare": "husky"
}
```

`prepare` gira a ogni `pnpm install`: chi clona il repo ha gli hook attivi senza fare nulla.

### Configurazione

`.husky/pre-commit`

```sh
#!/usr/bin/env sh
pnpm exec lint-staged
```

`.husky/pre-push`

```sh
#!/usr/bin/env sh
pnpm audit --audit-level high
pnpm build
pnpm test:coverage
```

`package.json`

```json
"lint-staged": {
  "*.{ts,tsx,mts,mjs,cjs,js,jsx}": ["eslint --fix", "prettier --write"],
  "src/**/*.{ts,tsx}": "vitest related --run",
  "*.{json,yml,yaml,md,css}": "prettier --write",
  "*": ["secretlint --maskSecrets"]
}
```

- `vitest related --run`: esegue solo i test collegati ai file in stage (veloce), così le regressioni emergono al commit e non solo al push.
- `--maskSecrets`: se Secretlint trova un segreto non lo stampa in chiaro nel terminale.

> Su Windows assicurarsi che i file in `.husky/` abbiano fine riga **LF** (es. `.gitattributes` con `.husky/* text eol=lf`).

---

## 2. Commitlint

### A cosa serve

Verifica che ogni messaggio di commit segua le **Conventional Commits**:

```txt
<tipo>(<scope opzionale>): <descrizione>

feat(auth): aggiungi login con Zoho OAuth
fix(wrapper): gestisci init Desk mancante
docs: aggiorna README
```

Tipi principali: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `ci`, `perf`, `build`.

### Perché è importante

- Storia git **leggibile e ricercabile** (`git log --grep "^fix"`).
- Permette **changelog e versioning automatici** (semantic-release, release-please).
- Rende evidente l'impatto di un commit già dal titolo (feature vs bugfix vs breaking change `feat!:`).

### Installazione

```bash
pnpm add -D @commitlint/cli @commitlint/config-conventional
```

`commitlint.config.mjs`

```js
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [1, 'always', ['app', 'pages', 'components', 'hooks', '...']],
    'scope-case': [1, 'always', 'lower-case'],
    'references-empty': [1, 'never'],
  },
}
```

Le regole aggiuntive sono **warning** (livello `1`): non bloccano il commit ma segnalano:

- `scope-enum`: scope fuori dalla lista concordata (lista completa in `commitlint.config.mjs`; es. `workflows`, non `workflow`).
- `scope-case`: scope non in minuscolo (`tests`, non `Tests`).
- `references-empty`: commit senza riferimento a una issue (`Refs #123`), coerente con i branch `feature/issue-123-...`.

> Se il progetto **non** ha `"type": "module"` in `package.json`, usare `commitlint.config.cjs` con `module.exports = { ... }`.

`.husky/commit-msg`

```sh
#!/usr/bin/env sh
pnpm exec commitlint --edit "$1"
```

Test rapido:

```bash
echo "aggiornato roba" | pnpm exec commitlint   # ✖ fallisce
echo "fix: corregge init CRM" | pnpm exec commitlint   # ✔ passa
```

Dettagli sulle regole del team: [COMMIT.md](COMMIT.md).

---

## 3. Secretlint

### A cosa serve

Analizza i file alla ricerca di **segreti**: token GitHub/AWS/GCP/Slack, chiavi private, basic auth negli URL, client secret, ecc.

### Perché è importante

- Un segreto pushato su GitHub va considerato **compromesso** anche se rimosso subito: resta nella history, nei fork e viene scansionato dai bot in pochi minuti.
- Nei widget Zoho è facile incollare `client_secret`, refresh token o API key per un test veloce.
- Costo di prevenzione ≈ zero; costo di un leak = rotazione credenziali, riscrittura history, possibile incidente cliente.

### Installazione

```bash
pnpm add -D secretlint @secretlint/secretlint-rule-preset-recommend @secretlint/secretlint-rule-pattern
```

`.secretlintrc.json`: il preset `recommend` non conosce i formati Zoho, quindi `secretlint-rule-pattern` aggiunge pattern dedicati (configurazione completa nel file):

| Pattern                  | Esempio di formato rilevato               |
| ------------------------ | ----------------------------------------- |
| Token OAuth Zoho         | `1000.<32 hex>.<32 hex>` (access/refresh) |
| Client ID OAuth Zoho     | `1000.<30 caratteri maiuscoli/numeri>`    |
| Client secret OAuth Zoho | `client_secret = "<40-44 hex>"`           |
| URL MCP Zoho con chiave  | `...zohomcp.com/...?key=...`              |

`.secretlintignore`

```text
node_modules/
app/
dist/
coverage/
pnpm-lock.yaml
**/*.{png,jpg,jpeg,gif,webp,ico,svg,woff,woff2,ttf,zip}
```

Script e uso:

```json
"scripts": { "secretlint": "secretlint \"**/*\"" }
```

```bash
pnpm secretlint      # scansione completa (utile al primo inserimento su un repo vecchio)
```

In pre-commit gira già tramite lint-staged (`"*": ["secretlint --maskSecrets"]`).

> **Repo legacy:** alla prima scansione completa, se trova segreti già committati, **ruotarli** subito. Cancellarli dal file non basta.

---

## 4. Vitest

### A cosa serve

Framework di test nativo per Vite: stessa configurazione, alias e trasformazioni del progetto, API compatibile con Jest, veloce e con watch mode. Con **Testing Library** si testano i componenti React come li usa l'utente.

### Perché è importante

- **Rete di sicurezza** per refactor e aggiornamenti di dipendenze.
- La **coverage minima (80%)** in CI impedisce che il codice nuovo entri senza test.
- I widget Zoho girano solo dentro Zoho: con un **mock dell'SDK** (`tests/lib/zohoMock.ts`) si può testare la logica senza caricare il widget ogni volta.

### Installazione

```bash
pnpm add -D vitest @vitest/coverage-v8 jsdom \
  @testing-library/react @testing-library/dom \
  @testing-library/jest-dom @testing-library/user-event
```

`vitest.config.mts`

```ts
import path from 'path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['tests/vitest.setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      include: ['src/**/*'],
      exclude: ['src/index.tsx', 'src/**/index.ts', 'src/**/*.d.ts'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
})
```

`tests/vitest.setup.ts`

```ts
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => cleanup())
```

`tsconfig` → aggiungere `"types": ["vitest/globals", "@testing-library/jest-dom"]`.

`package.json`

```json
"scripts": {
  "test": "vitest --run",
  "test:coverage": "vitest --run --coverage"
}
```

Esempio minimo `tests/components/Button.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Button from '@/components/UI/Button'

it('chiama onClick al click', async () => {
  const onClick = vi.fn()
  render(<Button onClick={onClick}>Salva</Button>)
  await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
  expect(onClick).toHaveBeenCalledOnce()
})
```

> **Repo legacy senza test:** non imporre subito l'80%. Partire con soglie basse (o pari alla coverage attuale) e alzarle gradualmente; iniziare da `utils/` e `services/` (logica pura, più facile da testare). Vedi anche [TESTING.md](TESTING.md).

---

## 5. Claude Code: `CLAUDE.md` e `.claude/settings.json`

### A cosa servono

- **`CLAUDE.md`** (root del repo): istruzioni di progetto caricate automaticamente da Claude Code a ogni sessione. Contiene comandi, architettura, convenzioni. È la "onboarding doc" per l'AI (e utile anche alle persone).
- **`.claude/rules/*.md`**: regole specifiche per cartella (componenti, hooks, services, stores, utils, test), tutte in un unico posto. Il frontmatter `paths` (glob) fa sì che Claude carichi una regola solo quando lavora su file corrispondenti. Si modificano qui, non con `CLAUDE.md` nelle singole cartelle.
- **`.claude/skills/`, `.claude/agents/`, `.claude/hooks/`, `.mcp.json`**: skill richiamabili (vedi [Skill del progetto](#skill-del-progetto)), subagent (`code-reviewer`, `a11y-auditor`), hook automatici (protezione file generati/segreti, formattazione dopo ogni modifica) e server MCP condivisi (Figma). Dettagli nel `CLAUDE.md` di root.
- **`.claude/settings.json`**: configurazione condivisa e versionata — **permessi** (cosa Claude può/non può leggere, modificare, eseguire), hook, variabili d'ambiente.
- **`.claude/settings.local.json`**: override personali, **non** versionato (aggiungerlo a `.gitignore`).

### Perché è importante

- Senza contesto l'AI "indovina": usa npm invece di pnpm, mette i test nel posto sbagliato, ignora le convenzioni.
- Con `CLAUDE.md` tutto il team ottiene **risposte coerenti con il progetto**, senza ripetere le stesse istruzioni.
- Con le regole `deny` si impedisce all'AI di **leggere segreti** (`.env`, chiavi) o modificare cartelle generate — complementare a Secretlint.

### Installazione

```bash
npm install -g @anthropic-ai/claude-code   # oppure estensione VS Code / JetBrains
cd <progetto>
claude
> /init            # genera un CLAUDE.md analizzando il codebase
```

Rivedere e correggere il `CLAUDE.md` generato: è un file del team, va in review come il codice.

### `CLAUDE.md` — struttura consigliata

```md
# CLAUDE.md

## Project

Cosa fa il progetto, stack, package manager, lingua di docs/codice.

## Commands

pnpm dev / build / lint / test / test:coverage, come lanciare un singolo test.

## Architecture

Entry point, file di configurazione chiave, come aggiungere una pagina, integrazione Zoho.

## Testing

Dove stanno i test, mock disponibili, soglie di coverage.

## Code conventions

Regole che l'AI deve rispettare (no `any`, max righe per componente, naming...).

## Git

Conventional Commits, GitHub Flow, mai commit su main.
```

Regola pratica: scrivere ciò che **non si deduce leggendo il codice** (convenzioni, gotcha, comandi). Tenerlo breve.

### `.claude/settings.json` — esempio

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "permissions": {
    "allow": ["Bash(pnpm lint)", "Bash(pnpm test*)", "Bash(pnpm tsc --noEmit)"],
    "deny": [
      "Read(./.env*)",
      "Read(./**/.env*)",
      "Read(./.npmrc)",
      "Read(./**/*.pem)",
      "Read(./**/*.key)",
      "Read(./**/secrets/**)",
      "Read(./**/credentials.*)",
      "Edit(./.git/**)",
      "Edit(./node_modules/**)",
      "Edit(./app/**)",
      "Edit(./dist/**)",
      "Edit(./coverage/**)"
    ]
  }
}
```

- `allow`: comandi sicuri eseguibili senza conferma (meno interruzioni).
- `deny`: sempre bloccati, anche se l'utente approva per errore.
- Attenzione: le regole `Read(...)`/`Edit(...)` valgono per gli strumenti di file di Claude Code. Un comando di shell (`cat .env`) è un'altra strada: se serve chiuderla si aggiungono regole `Bash(...)` in `deny` o si usa il sandbox. Considera `deny` una cintura di sicurezza, non l'unica difesa: la difesa vera è non tenere segreti reali nel repository né nella cartella di lavoro.

### Skill del progetto

Le skill sono procedure ripetibili in `.claude/skills/<nome>/SKILL.md`. Si richiamano scrivendo `/<nome>` nella chat di Claude Code; Claude può anche usarle da solo quando la richiesta corrisponde alla loro descrizione.

| Skill          | Cosa fa                                                                                                                                                               | Output         |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `/verify`      | Esegue lint, format check, type check, test con coverage, build e `pnpm audit`, poi propone il messaggio di commit (Conventional Commits) e attende conferma.         | Report in chat |
| `/new-page`    | Aggiunge la route in `widget.config.json`, crea la pagina in `src/pages/`, l'export in `index.ts` e il test in `tests/pages/`.                                        | File nuovi     |
| `/new-feature` | Crea una funzionalità completa a strati: types → service → hook → componente, con i relativi test, seguendo le regole in `.claude/rules/`.                            | File nuovi     |
| `/commit`      | Divide tutte le modifiche (staged, non staged e nuovi file) in commit logici Conventional Commits, propone il piano e, dopo conferma, crea i commit. Mai push.        | Commit git     |
| `/review`      | Analizza il diff (`main...HEAD` + modifiche non committate) tramite il subagent `code-reviewer` e scrive la review in italiano con esito sul merge.                   | `REVIEW.md`    |
| `/bugs`        | Cerca possibili bug e li elenca per priorità (URGENTE, ALTA, MEDIA, BASSA) con titolo, tipo, file:riga, descrizione, codice e soluzione proposta. Non corregge nulla. | `BUGS.md`      |

Esempi:

```text
/review                     # review del diff corrente
/bugs                       # bug nel diff corrente
/bugs all                   # bug in tutto src/
/bugs src/services          # bug solo in una cartella
/new-page Offerte           # nuova pagina "Offerte"
```

Per aggiungere una skill: creare `.claude/skills/<nome>/SKILL.md` con frontmatter `name` e `description` (la descrizione dice a Claude quando usarla) e aggiornare questa tabella e il `CLAUDE.md` di root.

---

## 6. Integrazione in un progetto legacy — checklist

Lavorare su un branch dedicato (`chore/tooling-setup`) e procedere **un passo per PR** se il progetto è grande.

1. **Prerequisiti**
   - Node >= 22, pnpm (`corepack enable`), repo git pulito.
   - Se il progetto usa npm/yarn: `pnpm import` per convertire il lockfile.
2. **Secretlint per primo**
   - Installare e lanciare `pnpm secretlint` su tutto il repo.
   - Ruotare eventuali segreti trovati, spostarli in variabili d'ambiente / Zoho connections.
3. **Husky + lint-staged**
   - `pnpm add -D husky lint-staged && pnpm exec husky init`.
   - Opzionale: un commit unico `style: format codebase` con `prettier --write .` per non sporcare i diff successivi (aggiungerne l'hash in `.git-blame-ignore-revs`).
4. **Commitlint**
   - Installare, creare config e hook `commit-msg`. Vale solo per i commit nuovi, la history non va toccata.
5. **Vitest**
   - Installare, configurare, scrivere i primi test sulla logica pura.
   - Soglie di coverage iniziali basse, poi alzarle a ogni sprint.
   - Aggiungere `pre-push` con build + test.
6. **CI (GitHub Actions)**
   - Replicare i controlli in `.github/workflows/pull-request.yml`: gli hook locali si aggirano con `--no-verify`, la CI no.
7. **Claude Code**
   - `/init` per generare `CLAUDE.md`, rivederlo, aggiungere `.claude/settings.json` con i `deny` sui segreti.
   - Aggiungere `.claude/settings.local.json` a `.gitignore`.
8. **Comunicare al team**
   - Dopo il merge tutti devono rifare `pnpm install` (attiva gli hook tramite `prepare`).

### Comando "tutto in uno"

```bash
pnpm add -D husky lint-staged \
  @commitlint/cli @commitlint/config-conventional \
  secretlint @secretlint/secretlint-rule-preset-recommend \
  vitest @vitest/coverage-v8 jsdom \
  @testing-library/react @testing-library/dom @testing-library/jest-dom @testing-library/user-event
pnpm exec husky init
```

Poi copiare dal template: `.husky/`, `commitlint.config.mjs`, `.secretlintrc.json`, `.secretlintignore`, `vitest.config.mts`, `tests/vitest.setup.ts`, blocco `lint-staged` di `package.json`, `.claude/settings.json`, `CLAUDE.md` (da adattare).

---

## 7. FAQ / obiezioni tipiche

- **"Gli hook rallentano i commit."** → lint-staged lavora solo sui file in stage: pochi secondi. I controlli pesanti sono nel `pre-push`.
- **"Posso saltarli?"** → `git commit --no-verify` esiste per le emergenze, ma la CI ripete tutto: la PR non passa comunque.
- **"Scrivere test costa tempo."** → Meno del debug in produzione su un widget installato da un cliente. Si parte dalla logica critica.
- **"L'AI ha accesso ai nostri segreti?"** → Non se sono in `deny` in `.claude/settings.json`; e Secretlint impedisce che finiscano nel codice.

---

## 8. Completare il quadro: formatter, linter, tipi, CI, sicurezza

Husky, Commitlint, Secretlint e Vitest sono il nucleo. Questi pezzi chiudono il cerchio (gli esempi sopra usano già ESLint e Prettier nel `lint-staged`).

### Formattazione

Una sola formattazione automatica elimina le discussioni di stile.

- **Prettier**: formatter opinionated per JS/TS/CSS/MD/JSON.
- **Biome**: formatter e linter in un unico binario molto veloce, compatibile in larga parte con Prettier.
- **EditorConfig** (`.editorconfig`): indentazione, fine riga e charset uguali in ogni editor.
- Regola: il formatter **scrive**, non si discute; in CI si usa la modalità _check_.

### Linting

Il linter trova errori e cattive pratiche con analisi statica.

- **ESLint**: lo standard per JS/TS; plugin per React (`react-hooks`), accessibilità (`jsx-a11y`), import, sicurezza, ecc.
- **typescript-eslint**: regole che usano i tipi (es. promise non attese).
- **Biome**: alternativa tutto-in-uno.
- **Stylelint** per CSS, **markdownlint** per i `.md`.
- Politica: gli _errori_ bloccano la CI, i _warning_ si riducono nel tempo; ogni `// eslint-disable` richiede un motivo.

### Controllo dei tipi

- **TypeScript** con `"strict": true`: il compilatore diventa un test gratuito.
- `tsc --noEmit` in CI per controllare senza generare file.
- Opzioni che valgono la pena: `noUncheckedIndexedAccess`, `noImplicitOverride`, `exactOptionalPropertyTypes`.
- Ai confini (API, JSON, form) i tipi non bastano: validare a runtime con **Zod**, Valibot o simili e derivare il tipo dallo schema.

### Integrazione continua con pnpm

Gli hook locali si possono saltare con `--no-verify`: la CI è il controllo vincolante. Esempio di `.github/workflows/pull-request.yml`:

```yaml
name: Pull request
on:
  pull_request:
concurrency:
  group: pr-${{ github.ref }}
  cancel-in-progress: true
permissions:
  contents: read
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint
      - run: pnpm exec tsc --noEmit
      - run: pnpm test:coverage
      - run: pnpm build
      - run: pnpm secretlint
```

Il campo `packageManager` nel `package.json` (es. `"packageManager": "pnpm@10.x"`) fissa la versione di pnpm per tutti, in locale e in CI. Ogni controllo ha un solo script nel `package.json`, uguale in locale e in CI.

### Sicurezza e dipendenze

- `npm audit` / `pnpm audit`: vulnerabilità note nelle dipendenze.
- **Dependabot** o **Renovate**: aggiornamenti automatici in PR piccole.
- **CodeQL**, **Semgrep**: analisi statica di sicurezza.
- **Secret scanning** e **gitleaks**: individuare chiavi finite nel repo (se una chiave è stata committata, **va ruotata**, non solo rimossa).
- **SBOM** e controllo delle licenze per progetti commerciali.
- Principio: poche dipendenze, mantenute, con lockfile committato.

### Qualità e manutenibilità del codice

- **SonarQube/SonarCloud**: bug, vulnerabilità, _code smell_, duplicazioni, debito tecnico, quality gate.
- **Complessità ciclomatica** e funzioni lunghe: segnali per il refactoring.
- **knip** / **ts-prune**: trovare file, export e dipendenze inutilizzati.
- **madge** / **dependency-cruiser**: cicli e dipendenze non volute tra moduli.
- **size-limit** / **bundlewatch**: tenere sotto controllo la dimensione del bundle.

### Qualità frontend

- **Lighthouse CI**: prestazioni, accessibilità, SEO come soglie in CI.
- **axe** / `jsx-a11y`: accessibilità automatica (copre solo una parte dei problemi: serve anche test manuale).
- **Storybook** + test visivi per i componenti.
- **Web Vitals** (LCP, INP, CLS) misurati sul campo.

Per il flusso dei rami, delle PR e delle protezioni: [ORGANIZE.md](ORGANIZE.md). Per rilasci e pipeline di deploy: [CICD.md](CICD.md).
