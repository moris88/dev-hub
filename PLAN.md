# Piano: sezione Git

Nuova sezione **Git** in Dev Hub per lavorare sulle repo locali senza uscire dall'app, con l'AI di Anthropic già integrata (stesso modello e system prompt delle Impostazioni).

> Stato: proposta da approvare. Nessun codice scritto. Branch: `docs/piano-sezione-git` (da `main`). Le scelte non ovvie sono in **Decisioni** e le domande ancora aperte in fondo.

## 1. Obiettivi e fuori ambito

Funzioni richieste, in ordine di fase (vedi §9):

| # | Funzione | Fase |
|---|---|---|
| 1 | Scelta repo e salvataggio dei path per spostarsi tra le repo | 0 |
| 2 | Status e log con interfaccia dedicata | 0 |
| 3 | Stage, diff e commit manuale | 1 |
| 4 | Hook `pre-commit`, `commit-msg`, `pre-push` con i comandi scelti dall'utente, per repo | 1 |
| 5 | Commit assistito dall'AI (vede il diff, propone il messaggio secondo le convenzioni) | 2 |
| 6 | Fetch, pull, push | 3 |
| 7 | Branch: crea, cambia, elimina | 3 |
| 8 | Stash: accantona e ripristina per spostarsi su altri branch | 3 |
| 9 | Cronologia con grafo (`git log --graph --decorate`) | 4 |
| 10 | Revisione AI: accessibilità, vulnerabilità, refactoring, bug, miglioramenti | 5 |
| 11 | Creazione PR GitHub con titolo e descrizione suggeriti | 6 |
| 12 | Gestione issue GitHub: crea e cambia stato | 6 |
| 13 | Rebase interattivo guidato dall'AI | 7 |

**Fuori ambito (per ora):** GitLab/Bitbucket/Azure DevOps (solo GitHub), risoluzione grafica dei conflitti (si mostrano i file e si apre l'editor dell'utente), submodule e worktree, LFS, firma GPG dei commit, `git bisect`, clone di repo nuove (si aggiungono repo già presenti su disco), git incluso nell'installer (si usa quello di Windows).

## 2. Decisioni di progetto

1. **Si usa il `git` installato, non una libreria.** Un `spawn('git', args)` dal main process, senza shell, con `windowsHide`, timeout e tetto all'output. Così si ottiene lo stesso comportamento del terminale (hook nativi, credential manager, config). Se `git` non si trova si mostra un avviso con campo "percorso di git.exe" nelle impostazioni della sezione. Non si aggiungono dipendenze npm per git.
2. **Il renderer non esegue mai comandi.** Il contratto IPC espone operazioni tipizzate (`git:status`, `git:commit`, `git:push`…), non un "esegui argomenti". Il main costruisce gli argomenti, e accetta solo repo presenti nell'elenco salvato. Unica esecuzione libera: i comandi degli hook, scritti dall'utente (§4.3).
3. **Hook a livello app, non scritti in `.git/hooks`.** I comandi scelti dall'utente stanno nei dati di Dev Hub (per repo) e girano quando si committa/pusha *da Dev Hub*. Pro: nessun file nascosto nella repo, niente da versionare, funziona su tutte le repo. Contro: non scattano dal terminale. In più, gli hook nativi già presenti in `.git/hooks` continuano a girare perché i comandi `git commit/push` li eseguono (si mostra il loro output). Opzione futura: "installa come hook nativo" (fuori fase 1).
4. **L'AI propone, l'utente conferma.** Coerente con la regola già in `CLAUDE.md` (azioni mai decise dall'AI): messaggio di commit, PR, issue, piano di rebase si vedono in anteprima modificabile; niente commit/push/rebase automatici. "Procede con il commit" = un clic su *Committa* dopo l'anteprima.
5. **GitHub via API REST con token personale, non `gh`.** Non richiede la CLI installata. Il token (fine-grained: Pull requests R/W, Issues R/W, Contents R, Metadata R) **non va nella cartella dati** né nel backup ZIP (che può stare su un drive sincronizzato): si salva con `safeStorage` di Electron in `userData`. Nota: la chiave Anthropic oggi sta in chiaro in `settings.json`; non si tocca in questo piano, ma si può migrare nello stesso modo in un secondo momento.
6. **Stato lato main, UI senza atomi.** Come la sezione SQL: dati via IPC, niente `DataSync`. Solo l'elenco repo è persistito (JSON per elemento).
7. **Una coda di operazioni per repo.** Evita `index.lock` e corse tra operazioni (es. fetch automatico durante un commit).

## 3. Architettura

Segue lo schema esistente (costante IPC + tipo `DesktopApi` + preload + handler).

```
src/shared/
  git.ts            tipi (GitRepo, FileChange, Commit, Branch, Stash, HookCommand…) e normalizzatori
  git-parse.ts      parser puri: status porcelain v2 -z, log, branch, stash, remote URL → owner/repo
  git-graph.ts      calcolo delle corsie del grafo dai commit (genitori)  ← testabile
  git-commit.ts     validazione Conventional Commits, inferenza dello stile dalla cronologia
  git-diff.ts       divisione del diff per file, esclusioni, troncamento a budget, scan segreti
  git-rebase.ts     modello del todo (pick/reword/squash/fixup/drop) e validazione del piano
src/main/services/
  git-run.ts        runner: spawn, coda per repo, timeout, kill dell'albero (taskkill), env
  git-repos.ts      elenco repo salvate (storage), verifica path
  git.ts            operazioni: status, diff, stage, commit, fetch/pull/push, branch, stash, log
  git-hooks.ts      esecuzione hook configurati con stream dell'output
  git-rebase.ts     rebase guidato (GIT_SEQUENCE_EDITOR), stato, continue/skip/abort
  git-ai.ts         messaggio di commit, revisione, PR, issue, piano di rebase (usa callTool)
  github.ts         client REST (fetch/undici come http.ts), token in safeStorage
src/renderer/src/modules/git/
  GitView.tsx       contenitore: selettore repo in alto + Tabs
  RepoPicker.tsx    elenco/aggiunta/rimozione repo
  ChangesTab.tsx    status, stage/unstage, diff, commit (+ AI)
  HistoryTab.tsx    log + grafo + dettaglio commit
  BranchesTab.tsx   branch locali/remoti
  StashTab.tsx      accantonamenti
  ReviewTab.tsx     revisione AI
  PullRequestTab.tsx, IssuesTab.tsx
  RebaseTab.tsx
  HooksModal.tsx    comandi hook della repo
```

Cambiamenti trasversali: `View` in `store/atoms.ts` + voce di menu (icona `GitBranch`) in `App.tsx`; `IPC.git.*` e `DesktopApi.git`; eventi `events:git-output` (stream degli hook e dei comandi lunghi) e `events:git-changed` (ricarica dopo un'operazione); cartella `gitrepos/` creata in `DataStorage.init()` e aggiunta a `NESTED` in `backup.ts`; aggiornare `CLAUDE.md` e README. `callTool` in `ai.ts` va esportata (oggi è privata).

### Modello dati (`gitrepos/<id>.json`)

```ts
interface GitRepo {
  id: string
  name: string                 // di default il nome della cartella
  path: string                 // assoluto; verificato a ogni apertura
  lastOpenedAt: string | null
  commitInstructions: string   // note per l'AI (lingua, scope ammessi, ticket…)
  aiExclude: string[]          // glob in più da non inviare all'AI
  hooks: { preCommit: HookCommand[]; commitMsg: HookCommand[]; prePush: HookCommand[] }
  createdAt: string; updatedAt: string
}
interface HookCommand {
  id: string
  label: string                // es. "Lint"
  command: string              // es. "pnpm biome check"
  enabled: boolean
  blocking: boolean            // se fallisce, ferma l'operazione (altrimenti solo avviso)
  timeoutSec: number           // default 120
}
```

Nel backup ZIP finiscono i path: su un'altra macchina una repo mancante si mostra come "non trovata" con il pulsante *Ricollega*.

## 4. Funzioni nel dettaglio

### 4.1 Repo (fase 0)
- *Aggiungi repo*: dialog cartella nel main (come gli altri), poi `git rev-parse --show-toplevel` per salvare la radice anche se si sceglie una sottocartella; rifiuto se non è una repo. Evita duplicati per path normalizzato (Windows: maiuscole/minuscole, `\` e `/`).
- Selettore in alto con ricerca, ultima usata in cima, indicatore ramo/modifiche per ciascuna; scorciatoia per cambiare repo. Rimuovere dall'elenco non tocca la cartella. Apri nella cartella / nel terminale (`shell.openPath`).
- Errori da tradurre in italiano: "dubious ownership" (`safe.directory`), cartella spostata, `git` non trovato.

### 4.2 Status, log, diff (fase 0–1)
- Status da `git status --porcelain=v2 --branch -z`: gruppi *In stage*, *Modificati*, *Non tracciati*, *Conflitti*, con ahead/behind rispetto all'upstream. Aggiornamento al focus della finestra e dopo ogni operazione (watcher su `.git/index` e `HEAD` come ottimizzazione opzionale).
- Diff per file in vista unificata con colori Prism già presenti; file binari/enormi segnalati, non caricati. Stage/unstage per file (fase 1) e per blocco (`git apply --cached`, fase 1b); scarta modifiche con conferma (popup `askConfirm`).
- Log: elenco paginato (`git log --format` con separatori `\x1f`), filtri per testo (`--grep`), autore, percorso, ramo; dettaglio commit con file e diff (`git show`).

### 4.3 Hook (fase 1)
- Per ogni repo, tre elenchi di comandi (`pre-commit`, `commit-msg`, `pre-push`) con abilita/blocca/timeout, riordinabili. Preset suggeriti dall'utente, mai applicati da soli: es. `pnpm biome check`, `pnpm tsc --noEmit`, `pnpm test`.
- Esecuzione: `spawn` con shell (necessaria per `pnpm …`), cwd = radice repo, output in streaming nel pannello *Hook* con esito per comando; kill dell'albero al timeout o all'annulla (stesso metodo di `snippets-run.ts`).
- **Quando girano:** `pre-commit` prima di `git commit` (sui file in stage, nello stato attuale dell'albero di lavoro — niente stash nascosti); `commit-msg` dopo aver scritto il messaggio, con segnaposto `{msgFile}` (file temporaneo) e controllo integrato opzionale "Conventional Commits" (`shared/git-commit.ts`, regole Conventional Commits); `pre-push` prima di `git push`. Un hook bloccante che fallisce interrompe l'operazione e mostra l'output; un'opzione esplicita *Salta gli hook* (come `--no-verify`) richiede conferma.
- **Sicurezza:** i comandi sono scritti a mano dall'utente; l'AI non li propone né li modifica. Si salva un hash dell'elenco: se cambia (es. importando un backup) la prima esecuzione chiede di rivederli (idea "trust on change"). Si mostra sempre il comando esatto che parte.

### 4.4 Commit con l'AI (fase 2)
Flusso: scegli/controlla i file in stage → *Suggerisci messaggio* → anteprima modificabile → hook → commit.
1. Il main raccoglie `git diff --staged` (o il diff completo se nulla è in stage, chiedendo prima cosa includere), con `-U3`.
2. `shared/git-diff.ts` filtra (lockfile, `dist/`, `out/`, immagini, file generati, `aiExclude`), tronca a un budget di token (stima ≈3,5 caratteri/token come in chat) tenendo almeno intestazione e statistiche di ogni file; dice all'utente cosa è stato omesso.
3. **Scan segreti** prima dell'invio (chiavi, token, `.env`, PEM, password in URL): se c'è un sospetto si ferma e chiede se escludere il file. Vedi anche l'invio all'AI in §6.
4. Convenzioni: lo stile si ricava dagli ultimi ~30 messaggi (`inferCommitStyle`: Conventional Commits sì/no, lingua, scope ricorrenti, uso del corpo, lunghezza), da `commitlint.config.*` se presente, da `CLAUDE.md`/`CONTRIBUTING.md` e da eventuali documenti sui commit della repo se esistono e dalle `commitInstructions` della repo. Il prompt li riceve come regole; il risultato è validato in locale (`validateConventional`) e, se non conforme, si rigenera una volta.
5. Tool forzato `submit_commit_message`: `{ type, scope, subject (≤72), body, breaking, notes, split: [{ files, message, motivo }] }`. Se il diff mescola più cose, l'AI **suggerisce di dividere** in commit atomici (commit atomici: una modifica, un commit) e l'interfaccia propone di farli in sequenza (stage dei file indicati → commit), sempre con conferma.
6. Co-autore AI: opzione disattivata di default.

### 4.5 Fetch, pull, push (fase 3)
- Fetch con `--prune`; pull con strategia scelta per repo (default `--ff-only`, alternative `--rebase` e merge); push con `--set-upstream` automatico se il ramo non ha upstream.
- Mai `--force`; con storia riscritta si offre solo `--force-with-lease` con popup di conferma rosso e rifiuto su `main`/`master`/ramo predefinito.
- Prima di pull/checkout con albero sporco: scelta tra annulla, accantona e riapplica (§4.7), o continua se i file non si sovrappongono.
- Credenziali: `GIT_TERMINAL_PROMPT=0` per non restare appesi; se serve autenticazione si spiega di fare un primo push dal terminale/Credential Manager. Fetch periodico opzionale (ogni N minuti, solo repo aperta e finestra visibile).
- Pre-push: esegue gli hook `pre-push`, poi il push; progresso in streaming.

### 4.6 Branch (fase 3)
- Elenco locali e remoti con ultimo commit, ahead/behind, upstream, "già integrato in <default>".
- Crea da ramo corrente o da un altro (nome validato con `git check-ref-format --branch`; suggerimento opzionale `feat/<slug>` da un task di Dev Hub); cambia (`git switch`, con gestione albero sporco); rinomina.
- Elimina: `-d` di default, `-D` solo con conferma esplicita e avviso sui commit non integrati; mai il ramo corrente né il predefinito; eliminazione del remoto come azione separata con conferma.

### 4.7 Stash (fase 3)
- Elenco con messaggio, ramo di origine, data; *Accantona* (messaggio, includi non tracciati `-u`, solo alcuni file) ; *Applica*, *Ripristina e rimuovi* (pop), *Elimina*, anteprima del diff, *Crea ramo dallo stash*.
- Azione rapida **"Cambia ramo accantonando"**: stash con messaggio automatico → switch → opzione di riapplicare. Su conflitto durante pop lo stash resta salvo e lo si dice chiaramente.

### 4.8 Cronologia con grafo (fase 4)
- Equivalente di `git log --all --decorate --oneline --graph`. Si leggono i commit con i genitori e si calcolano le corsie in `shared/git-graph.ts` (puro e testato), poi si disegna un SVG per riga con etichette di ramo/tag/HEAD. Caricamento a pagine, ricerca, filtro per ramo, clic per il dettaglio, azioni dal menu del commit (copia hash, crea ramo qui, cherry-pick, revert, `reset` escluso).

### 4.9 Revisione AI (fase 5)
- Ambito a scelta: modifiche in stage, tutte le modifiche, un commit, o il ramo rispetto alla base (`base...HEAD`).
- Input: diff con più contesto (`-U10`), elenco file, e opzionalmente il contenuto intero dei file modificati entro un budget. Diff grandi: una chiamata per gruppo di file e sintesi finale.
- Tool `submit_review`: `findings[]` con `categoria` (accessibilità, sicurezza/vulnerabilità, bug, refactoring, prestazioni, miglioramenti, test), `gravità` (alta/media/bassa), `file`, `riga`, `titolo`, `spiegazione`, `suggerimento` (con esempio di codice) + un riepilogo e un giudizio sintetico.
- Taglio per il frontend: per accessibilità controlli su ARIA, etichette, ruoli, tastiera/focus, contrasto, `alt`, semantica HTML (WCAG 2.2); per sicurezza injection/XSS, segreti, input non validato, dipendenze nuove sospette (OWASP). Ogni segnalazione è un suggerimento, non un verdetto: l'AI può sbagliare e lo si dice in testa al report.
- Risultato filtrabile per categoria/gravità, clic sul file apre il diff alla riga; esportabile come Doc (tag `revisione-ai`, come `/export` della chat). Non blocca commit o push.

### 4.10 Pull request GitHub (fase 6)
- Prerequisiti: ramo pubblicato, remote `origin` GitHub (parsing di URL https/ssh in `shared/git-parse.ts`), token valido.
- Flusso: base (default dal repo GitHub) → l'app raccoglie commit e diff `base...HEAD` → l'AI propone **titolo e descrizione** (rispettando `.github/pull_request_template.md` se c'è; sezioni tipiche: cosa/perché, come testare, note) → anteprima Markdown modificabile → crea (anche *bozza*), eventuali etichette e revisori → apre la PR nel browser (`shell.openExternal` solo su host `github.com`).
- Visualizzazione elenco PR aperte della repo in sola lettura (utile e poco costoso); merge/approva restano su GitHub.

### 4.11 Issue GitHub (fase 6)
- Elenco con filtri (aperte/chiuse, etichetta, assegnatario, testo), dettaglio con commenti, **crea** (titolo, corpo Markdown, etichette, assegnatari, milestone caricati dall'API) e **cambia stato** (chiudi come *completata* / *non pianificata*, riapri), aggiungi commento.
- Aiuto AI opzionale: bozza di issue da un testo libero (stesso schema di titolo+corpo), con anteprima. Integrazione facoltativa con i task di Dev Hub ("crea issue da task").
- Gestione di paginazione, rate limit (messaggio con orario di reset) e ETag per non rileggere tutto.

### 4.12 Rebase interattivo con l'AI (fase 7)
È la parte più delicata: va fatta per ultima.
- **Ambito sicuro:** di default solo i commit **non ancora pubblicati** (`@{u}..HEAD`) o un intervallo scelto; commit già pubblicati → avviso e necessità di force-with-lease. Rifiuto di intervalli con merge commit nella v1.
- **Editor del piano:** lista dei commit con azione (`pick`, `reword`, `squash`, `fixup`, `drop`) e riordino con trascinamento; anteprima del risultato (commit finali e messaggi).
- **AI:** *Proponi riordino* analizza messaggi e diff e restituisce, con tool forzato, un piano `[{ sha, azione, nuovoMessaggio?, dopo? }]` con motivazione (unire i "wip/fix typo", raggruppare per argomento, riscrivere i messaggi secondo le convenzioni della repo). L'utente modifica o scarta.
- **Esecuzione senza editor interattivo:** il main scrive il todo in un file temporaneo e lancia `git rebase -i` con `GIT_SEQUENCE_EDITOR` che lo copia al posto del todo; i `reword` diventano `pick` + `exec git commit --amend -F <file>` per non dipendere da un secondo editor. Una sola operazione alla volta, albero pulito (o accantonamento con conferma).
- **Rete di sicurezza:** prima di partire si crea un ramo/ref di backup (`refs/devhub/backup/<ramo>-<timestamp>`) e si mostra come tornare indietro (`git reset --hard <backup>`); *Annulla* chiama `git rebase --abort`.
- **Stato "rebase in corso":** rilevato da `.git/rebase-merge`; banner con conflitti elencati, *Continua*, *Salta*, *Annulla*; la risoluzione dei file avviene nell'editor dell'utente (si apre con `shell.openPath`).

## 5. UI

- Voce **Git** nel menu, con scorciatoia; il selettore repo è sempre visibile in alto, accanto a ramo corrente, ahead/behind e pulsanti *Fetch / Pull / Push*.
- Tab: **Modifiche · Cronologia · Branch · Stash · Revisione AI · Pull request · Issue · Rebase** (le ultime tre compaiono dalle fasi 6–7). Hook e impostazioni della repo in un popup dedicato.
- Popup di conferma con `askConfirm` (stile unificato), avvisi con toast, azioni distruttive in rosso. Tutto operabile da tastiera e con etichette accessibili (regole Biome già attive). Tema chiaro/scuro come il resto dell'app; il diff usa i colori della palette esistente.
- Operazioni lunghe: barra di avanzamento + output in streaming, pulsante *Annulla*.

## 6. Sicurezza, privacy e Windows

- **Cosa va all'AI:** solo diff e metadati della repo selezionata, mai file interi salvo nella revisione e mai senza mostrare il riepilogo (file inclusi/esclusi, stima token) prima del primo invio per repo. Esclusioni predefinite: `.env*`, chiavi, lockfile, binari, `dist/`, `out/`, `node_modules/`, più `aiExclude`. Scan dei segreti con modelli semplici (`AKIA…`, `ghp_…`, `sk-…`, blocchi PEM, `password=`); il riuso di `shared/email/redact.ts` va valutato per i casi comuni.
- **Token GitHub:** mai nel renderer, mai nei log, mai nel backup; `safeStorage` (DPAPI su Windows). Se `safeStorage` non è disponibile si rifiuta di salvarlo invece di scrivere in chiaro.
- **Comandi:** niente interpolazione di input utente in stringhe di shell; `spawn` con array di argomenti; separatore `--` prima dei percorsi; percorsi verificati dentro la radice della repo.
- **Windows:** percorsi con spazi e Unicode, `core.quotepath=off`, avvisi CRLF/`autocrlf` non trattati come errori, `index.lock` residuo spiegato (senza cancellarlo da soli), percorsi lunghi, `git` non nel PATH (percorso manuale), output in UTF-8 (`-c i18n.logOutputEncoding=UTF-8`, `LC_ALL=C` per parsare messaggi stabili).
- **Errori:** ogni errore di git viene tradotto in italiano con la causa probabile e cosa fare; l'output grezzo resta consultabile.

## 7. Test

- **Unit (vitest, codice puro in `shared/`):** parser status/log/branch/stash con fixture reali (inclusi nomi con spazi/accenti, rinominati, conflitti, upstream assente); `git-graph` (merge, rami paralleli, octopus); `validateConventional` e `inferCommitStyle`; filtro/troncamento/scan segreti del diff; costruzione del todo del rebase e validazione del piano; parsing URL remote (https/ssh/`.git`/porte).
- **Integrazione del servizio con repo temporanee reali** (`git init` in una cartella temp, runner vero): status/stage/commit, branch, stash, pull/push contro un remote locale `--bare`, hook bloccanti, rebase con reword/squash/drop, annullamento e conflitto. Saltati con avviso se `git` non è installato nel CI.
- **Mock:** `callTool`/Anthropic e `fetch` di GitHub, con verifica di cosa viene inviato (esclusioni, segreti, budget).
- **Smoke UI (testing-library):** selettore repo, albero sporco → conferma, anteprima commit AI, hook che fallisce, popup di conferma, rebase in corso.
- Manuali su Windows reale (non testabili nel mio ambiente): credential manager, percorsi con spazi, `taskkill`, `safeStorage`.

## 8. Rischi

| Rischio | Mitigazione |
|---|---|
| Perdita di lavoro (reset, rebase, stash, delete branch) | conferme esplicite, backup ref prima del rebase, mai `reset --hard`/force senza conferma, stash non eliminato su conflitto |
| Invio di segreti o codice riservato all'AI | esclusioni predefinite, scan, riepilogo prima dell'invio, per-repo opt-out (`aiExclude`) |
| Esecuzione di comandi non voluti (hook) | comandi scritti solo dall'utente, mostrati per intero, "trust on change" |
| Diff enormi (costo e limiti del modello) | budget, troncamento dichiarato, revisione a gruppi |
| Differenze di comportamento tra versioni di git | parser su formati stabili (`porcelain=v2`, `-z`), versione minima richiesta (≥ 2.30) verificata all'avvio |
| Credenziali che bloccano il processo | `GIT_TERMINAL_PROMPT=0`, timeout, messaggio guida |
| Rebase complesso e fragile | ultima fase, ambito limitato ai commit non pubblicati, niente merge commit nella v1 |

## 9. Fasi e consegne

**Flusso di lavoro del repo:** si lavora solo sul repo `dev-hub` e **mai su `master`**. Ogni fase (e ogni funzione staccabile) ha un **branch separato creato da `main`**, con PR verso `main`: `feature/git-0-fondamenta`, `feature/git-1-commit-hook`, `feature/git-2-commit-ai`, `feature/git-3-sync-branch-stash`, `feature/git-4-cronologia`, `feature/git-5-revisione-ai`, `feature/git-6-github`, `feature/git-7-rebase`. Un branch parte sempre dall'ultimo `main` aggiornato (dopo il merge della fase precedente) e si apre la PR solo con test, `tsc` e Biome verdi, come richiede il workflow CI già presente.

Ogni fase si chiude con test verdi, `tsc`/Biome puliti, README/`CLAUDE.md` aggiornati e una PR.

| Fase | Contenuto | Dimensione |
|---|---|---|
| **0 Fondamenta** | runner git, elenco repo salvato e selettore, voce di menu, status e log in sola lettura, traduzione errori | M |
| **1 Modifiche e commit** | stage/unstage (file, poi blocchi), diff, commit manuale, hook `pre-commit`/`commit-msg` con popup hook | M–L |
| **2 Commit con AI** | raccolta e filtro diff, scan segreti, stile dalla cronologia, messaggio e suggerimento di split | M |
| **3 Sincronizzazione e rami** | fetch/pull/push (+ hook `pre-push`), branch, stash, "cambia ramo accantonando" | L |
| **4 Cronologia** | grafo, ricerca, dettaglio commit, azioni sul commit | M |
| **5 Revisione AI** | ambiti, tool strutturato, report filtrabile, export Doc | M |
| **6 GitHub** | token, PR con titolo/descrizione AI, issue (crea/stato/commenti) | L |
| **7 Rebase con AI** | editor del piano, proposta AI, esecuzione sicura, stato "in corso" | L |

Ordine consigliato: 0 → 1 → 2 (già utile ogni giorno), poi 3, 4, 5, 6, 7. Le fasi 4 e 5 sono indipendenti tra loro.

## 10. Domande aperte

1. **Hook**: va bene che girino solo da Dev Hub (decisione 3), o vuoi anche l'installazione come hook nativi di git (valgono pure dal terminale ma vanno scritti nella repo)?
2. **GitHub**: confermi solo GitHub.com con token personale (o serve anche GitHub Enterprise / altro host)?
3. **Messaggi di commit**: lingua di default dei messaggi (italiano o inglese) e se applicare sempre Conventional Commits o solo quando la repo lo usa già (è il comportamento previsto).
4. **Firma/co-autore**: aggiungere la riga `Co-Authored-By` quando il messaggio è scritto dall'AI? Previsto spento.
5. **Privacy**: vuoi un elenco di repo "mai inviare all'AI" (per i progetti dei clienti)? Previsto come impostazione per repo.
