# 🧰 Dev Hub

**La cassetta degli attrezzi di uno sviluppatore, in un'unica app desktop.**
Stime con l'AI, progetti e calendario, note, Git, API, SQL, terminale e un assistente che conosce i tuoi dati.
Pensata per Windows 11 e funzionante anche su Linux, con interfaccia in italiano, e costruita con Electron, React 19, Tailwind v4 e TypeScript.

Benvenuto! 👋 Questa pagina ti porta dal `git clone` alla tua prima modifica.

- [Cosa c'è dentro](#-cosa-cè-dentro)
- [Avvio rapido](#-avvio-rapido)
- [Com'è fatta](#-comè-fatta)
- [La tua prima funzione](#-la-tua-prima-funzione)
- [Convenzioni](#-convenzioni)
- [Test e verifiche](#-test-e-verifiche)
- [Dati e sicurezza](#-dati-e-sicurezza)
- [Pull request e release](#-pull-request-e-release)
- [Qualcosa non va?](#-qualcosa-non-va)

## 📦 Cosa c'è dentro

| Area              | Sezioni                                                                                                                                                                                                              |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 📊 Panoramica     | Dashboard, Bacheca                                                                                                                                                                                                   |
| 🗓️ Organizzazione | Stime e Analisi (con questionario per il cliente), Progetti e task (elenco e Kanban), Calendario (con import facoltativo da Google Calendar), Allarmi e countdown, Note adesive                                      |
| 📎 File           | Allegati e catture dello schermo, con lo spazio occupato                                                                                                                                                             |
| ✍️ Scrittura      | Email, Documenti                                                                                                                                                                                                     |
| 💻 Sviluppo       | Git e GitHub, Claude Code, IDE, Terminale, Browser, Planning                                                                                                                                                         |
| 🔧 Utilità        | Strumenti (JSON, conversione formati JSON/CSV/YAML/XML, validatori, colori, cronologia appunti, QR code, accesso remoto, musica, Node.js, Docker, Snippets, Prompt, API, SQL…), Backup                                                                      |
| ❓ Aiuto           | Guida dentro l’app: una sezione per ogni voce della barra laterale, con le funzioni divise per categoria. È fissa in fondo alla barra, sotto Strumenti.
| 🤖 Ovunque        | Assistente AI, ricerca `Ctrl+K` (anche nel codice della repo aperta), cartella di lavoro dalla barra laterale, menu veloce `Ctrl+Alt+N` (entrambe modificabili in Impostazioni → Scorciatoie), cattura dello schermo |

Per aggiungere una sezione o usare i componenti dell'interfaccia segui **[.claude/rules/style.md](.claude/rules/style.md)** (layout, stile quadrato, temi, componenti di `components/ui.tsx`).

## 🚀 Avvio rapido

### Cosa ti serve

| Strumento                     | Versione         | Quando                               |
| ----------------------------- | ---------------- | ------------------------------------ |
| [Node.js](https://nodejs.org) | 24 o superiore   | sempre                               |
| [pnpm](https://pnpm.io)       | 11               | sempre (`corepack enable` lo attiva) |
| [Git](https://git-scm.com)    | 2.30 o superiore | sezione Git e relativi test          |
| Chiave API Anthropic          |                  | solo per le funzioni AI              |
| Docker, Claude Code           |                  | solo per le sezioni omonime          |

### Tre comandi

```bash
git clone https://github.com/moris88/dev-hub.git
cd dev-hub
pnpm install
pnpm dev
```

Al primo avvio l'app ti chiede **dove salvare i dati**: durante lo sviluppo scegli una cartella di prova,
non quella che usi davvero. La chiave Anthropic si inserisce in _Impostazioni → Intelligenza artificiale_.

### Comandi di tutti i giorni

| Comando              | Cosa fa                                                            |
| -------------------- | ------------------------------------------------------------------ |
| `pnpm dev`           | avvia l'app con ricarica automatica e DevTools aperti              |
| `pnpm test`          | esegue i test (Vitest)                                             |
| `pnpm typecheck`     | controlla i tipi                                                   |
| `pnpm lint`          | controlla stile e problemi (Biome)                                 |
| `pnpm format`        | corregge ciò che Biome sa correggere                               |
| `pnpm build`         | typecheck e build in `out/`                                        |
| `pnpm start`         | avvia la build                                                     |
| `pnpm package`       | crea l'installer Windows in `release/`                             |
| `pnpm package:linux` | crea AppImage e `.deb` per Linux in `release/`                     |
| `pnpm site`          | avvia il sito (Express) su http://localhost:3000 e apre il browser |
| `pnpm icon`          | rigenera `build/icon.ico` e `icon.png` (`scripts/make-icon.mjs`)   |

> 💡 L'interfaccia si ricarica da sola; dopo una modifica a **main** o **preload** riavvia `pnpm dev`.

## 🧪 Dati di prova (`demo-dati/`)

La cartella `demo-dati/` contiene dati finti nel formato su disco dell'app: progetti, sprint, task, stime, note adesive, documenti, bozze email, calendario, rubrica, API, SQL, sveglie, countdown, diagrammi e riunioni.

Per provarla, apri Impostazioni → Dati e backup → Cartella dati → «Cambia cartella…» e scegli `demo-dati`. Usa una copia se non vuoi toccare i tuoi dati reali: l'app scrive nella cartella scelta. I percorsi di `sqlconn/` e `sqlcsv/` sono assoluti (`E:\Progetti\PERSONALI\dev-hub\demo-dati\sql\`): se sposti il progetto, aggiornali o modifica quelle connessioni.

## 🏗️ Com'è fatta

Un'app Electron ha mondi separati che si parlano con messaggi (IPC):

```mermaid
flowchart LR
  R["🖥️ Renderer<br/>React + Jotai"] -- window.desktop --> P["🌉 Preload<br/>ponte tipizzato"]
  P -- IPC --> M["⚙️ Main<br/>Node.js"]
  M --> D[("📁 File JSON")]
  M --> A["🤖 Anthropic"]
  M --> G["🐙 git, GitHub, shell, database"]
```

L'interfaccia **non** tocca direttamente disco, processi o chiave API: chiede al processo principale, che controlla
l'input e fa il lavoro.

```
src/
├── main/                 processo principale
│   ├── ipc/register.ts   tutti gli handler IPC
│   └── services/         il lavoro vero: dati, AI, Git, terminale, SQL, planning/…
├── preload/index.ts      espone window.desktop
├── renderer/src/         interfaccia
│   ├── modules/          una cartella per sezione
│   ├── components/       pezzi riusabili (parti da ui.tsx)
│   ├── store/            atomi Jotai e salvataggio (DataSync.tsx)
│   └── lib/              utilità dell'interfaccia
└── shared/               codice puro, usato da entrambi i lati (alias @shared)
test/                     test Vitest
```

**La regola che tiene tutto in ordine:** la logica sta in `shared/` (pura e testabile), gli effetti in
`main/services/`, la presentazione in `renderer/`.

## ✨ La tua prima funzione

Mettiamo di voler contare le note. È un esempio, non c'è nel codice: servono quattro passi.

```ts
// 1. src/shared/ipc.ts: il canale e il contratto
export const IPC = { notes: { count: 'notes:count' /* … */ } }
export interface DesktopApi {
  notes: { count(): Promise<number> /* … */ }
}

// 2. src/preload/index.ts: il ponte
//    notes: { count: () => ipcRenderer.invoke(IPC.notes.count), … }

// 3. src/main/ipc/register.ts: il lavoro (la logica non banale va in services/)
ipcMain.handle(IPC.notes.count, async () => (await getStorage().listNotes()).length)

// 4. nel renderer
const total = await window.desktop.notes.count()
```

Poi riavvia `pnpm dev`, aggiungi un test e passa le [verifiche](#-test-e-verifiche).

Altre ricette utili:

- **Nuovo campo in un dato salvato:** aggiungilo alla funzione che crea l'oggetto e alla normalizzazione in
  `services/storage.ts`, così i file vecchi continuano ad aprirsi.
- **Nuova chiamata AI:** passa da `services/ai.ts` e chiama `recordUsage` dopo ogni richiesta, altrimenti
  non compare nel consumo dei token.
- **Nuova sezione:** una cartella `modules/<sezione>/` con la vista `<Sezione>View.tsx`, la voce in `lib/nav.ts`
  (`NAV`, con l'icona) e il collegamento in `App.tsx`. Il layout è descritto in `.claude/rules/style.md`.

## 📐 Convenzioni

- **TypeScript strict**, formattazione e lint con **Biome**: apici singoli, niente punti e virgola, righe fino a 110.
- **Testi dell'interfaccia in italiano.**
- **Componenti condivisi:** pulsanti, campi, schede e conferme arrivano da `components/ui.tsx`.
  Niente `window.confirm`: si usano `askConfirm` e `showAlert`.
- **Tema personalizzato:** la modalità «Personalizzato» in Impostazioni → Aspetto usa un colore di sfondo scelto da una lista di sfondi predefiniti (`CUSTOM_BG_PRESETS`) o da un colore libero. `customPalette` in `src/shared/theme.ts` ricava da quel colore le variabili `--c-*` e la scala `--color-slate-*`; `applyTheme` in `src/renderer/src/lib/theme.ts` le scrive inline su `<html>` e le toglie quando si esce dalla modalità. Il tema è scuro o chiaro secondo la luminosità del colore.
- **Stile squadrato**, senza esadecimali nei componenti. `emerald-*` significa «colore primario»
  (cambia con il tema), non «verde».
- **Temi stagionali:** la logica dei periodi di festa è in `src/shared/seasons.ts` (date mobili di Pasqua e Carnevale calcolate ogni anno). Il colore primario cambia da solo nei periodi, l'interruttore sta in Impostazioni → Aspetto.
- **Il preload resta CommonJS:** non aggiungere `"type": "module"` al `package.json`.
- **Input del renderer = input non fidato:** il main valida percorsi, id e argomenti.

📖 Prima di mettere mano a un'area, leggi la voce corrispondente in **[CLAUDE.md](CLAUDE.md)**: raccoglie scelte,
vincoli e trappole di ogni parte del progetto. Vale per le persone e per gli assistenti AI.

## 🎞️ Movimento dell'interfaccia

Le sezioni, le liste, i popup, gli avvisi e i conteggi si animano quando compaiono o cambiano. Le animazioni sono solo CSS (`src/renderer/src/styles/index.css`, blocco «Movimento dell'interfaccia») e usano le classi già presenti in `components/ui.tsx`. Non c'è un interruttore nell'app: se il sistema operativo chiede di ridurre il movimento, le animazioni si fermano da sole. Per aggiungerne una, mettila nello stesso blocco e nel `prefers-reduced-motion`.

## ✅ Test e verifiche

Prima di aprire una pull request:

```bash
pnpm lint && pnpm test && pnpm build
```

- I test stanno in `test/`; quelli dell'interfaccia usano jsdom (`// @vitest-environment jsdom`).
- I test di Git creano repository vere in cartelle temporanee e si saltano se `git` manca.
- Alcuni test usano un finto gestore di pacchetti e su Windows vengono saltati.
- Le parti legate a Electron (cattura schermo, notifiche, terminale…) e l'aspetto grafico **vanno provati a mano**.
- Su macchine lente `test/smoke.test.tsx` può superare il timeout di 5 s: rilancialo con `pnpm vitest --run test/smoke.test.tsx --testTimeout=20000`.

### 🐧 Linux

L'app è pensata per girare anche su Linux. Serve un compilatore C++ (`build-essential`) perché
`node-pty` non ha binari pronti per Linux e si compila a `pnpm install`. La release Linux si compila su Ubuntu 22.04
(glibc 2.35) e lo step «Check node-pty glibc» blocca la release se il modulo nativo chiede una glibc più recente,
altrimenti l'AppImage non avvierebbe il terminale sulle distro più vecchie. Differenze rispetto a Windows:

- **Segreti**: chiave Anthropic, token GitHub, password della posta e URL di Google Calendar si cifrano con il
  portachiavi del desktop (GNOME Keyring/libsecret o KWallet). Senza portachiavi Electron userebbe `basic_text`
  (password fissa): Dev Hub lo considera «cifratura non disponibile» e non salva nulla.
- **Terminale integrato**: usa la shell di `$SHELL`; «Apri terminale» in Git prova `x-terminal-emulator`,
  poi gnome-terminal, konsole, xfce4-terminal e altri.
- **Node.js**: nvm per Linux è una funzione di shell; «in uso» è la versione `default`.
- **Notifiche e sveglie**: notifiche normali di sistema (niente toast Windows in stile sveglia).
- **Aggiornamenti automatici**: solo con l'AppImage; il `.deb` va aggiornato a mano.
- **Credenziali Git**: niente Git Credential Manager; per GitHub l'app usa il token di Impostazioni → Git.

## 🔐 Dati e sicurezza

Tutto resta sul tuo computer, in file JSON nella cartella scelta al primo avvio:

```
settings.json  ai-usage.json  projects.json  sprints.json  tasks.json  estimates.json
browser-history.json
notes/  documents/  chats/  emails/  contacts/  snippets/  prompts/  requests/  apicollections/
apienvs/  apiresponses/  apimocks/  sqlqueries/  sqlconn/  sqlcsv/  gitrepos/  analyses/
jobdiagnoses/  retroreports/  meetingprojects/  diagrams/  alarms/  timers/  calendar/
mailaccounts/  mailmessages/  browsersites/  browserbookmarks/  backups/  attachments/
```

Il browser interno salva cookie e cache nella partizione `persist:browser` di Electron (cartella dell'app, non dei
dati), separata dalla sessione di Dev Hub: i siti non vedono mai il preload dell'app.

> ⚠️ **Da sapere:** la chiave Anthropic, le credenziali delle richieste API e le password dei database sono salvate
> **in chiaro** in quella cartella (e nei backup). Non metterla in posti condivisi e non allegare quei file a una issue.

Il token GitHub fa eccezione: è cifrato dal sistema operativo e resta fuori dalla cartella dei dati.
Serve anche a fetch, pull, push e clone verso `https://github.com`: `services/git-run.ts` lo passa al solo processo
git con un credential helper dichiarato con `-c` (`shared/git-auth.ts`), mai negli argomenti né nei file di Git.
Nell'interfaccia la chiave Anthropic non arriva mai: sa solo se c'è.

Il backup dei dati (_Impostazioni_) esporta e importa uno ZIP. La sezione **Backup** è un'altra cosa:
crea archivi protetti da password dei tuoi progetti, con cifratura ZipCrypto, più debole di AES.

## 🚢 Pull request e release

**Pull request** verso `main`: GitHub Actions (`pullrequest.yml`, Node 24) esegue su Windows `pnpm audit`,
`pnpm lint`, `pnpm build` e `pnpm test`, e su Ubuntu (job `verify-linux`) `pnpm build` e `pnpm test`.

**Release:** crea il tag, poi pubblica la release su GitHub.

```bash
git tag v0.6.1 && git push origin v0.6.1
```

`release.yml` usa il tag come versione, verifica tutto, compila l'installer NSIS e allega
`Dev-Hub-Setup-<versione>.exe`, il `.blockmap` e `latest.yml`; un secondo job su Ubuntu allega
`Dev-Hub-<versione>-x86_64.AppImage`, il `.deb` e `latest-linux.yml`. Si può rilanciare da _Actions → Release → Run workflow_.

L'app installata si aggiorna da sola leggendo l'ultima release di `moris88/dev-hub`, che deve restare
**pubblico** (proprietario e repo si cambiano in `build.publish` nel `package.json`).

## 🆘 Qualcosa non va?

| Sintomo                                      | Prova così                                   |
| -------------------------------------------- | -------------------------------------------- |
| Electron non parte dopo l'installazione      | `pnpm electron:install`                      |
| Una modifica a main o preload non si vede    | riavvia `pnpm dev`                           |
| `window.desktop.…` non è una funzione        | controlla i quattro passi dell'IPC e riavvia |
| Le funzioni AI non rispondono                | verifica chiave e modello in Impostazioni    |
| Gli aggiornamenti non funzionano in sviluppo | è normale: valgono solo per l'app installata |

Buon lavoro! 🎉

## Aiuto (sezione)

La guida sta nella voce **Aiuto** in fondo alla barra laterale, sotto Strumenti, e non si sposta né si nasconde. A sinistra ci sono le sezioni (Primi passi, Chat AI, poi una per ogni voce della barra); a destra le categorie e le voci di ciascuna. Il testo è statico, scritto in `src/shared/help.ts` (con `helpSectionsStart.ts` e `helpSectionsApps.ts`): quando cambi una sezione dell'app, aggiorna anche la sua guida. `test/help.test.ts` controlla che ogni sezione abbia testo e che nessuna voce manchi.

## Presentazioni (sezione)

Ogni file `.md` della cartella di lavoro può diventare una presentazione. Le slide si separano con una riga `---`; le note del relatore vanno dopo `<!-- notes -->` (le vedi solo nella finestra del presentatore). Dalla sezione puoi modificare il file, presentarlo a schermo intero su uno schermo secondario, aprire la finestra dei commenti del team e chiedere all'AI di revisionare la presentazione, modificarla (la proposta si applica solo se la confermi con «Applica» e poi «Salva») o crearne una nuova da un argomento. Frecce, barra spaziatrice e PagSu/PagGiù cambiano slide; Esc termina la presentazione. I commenti restano nei dati dell'app, non nel file.

## Prompt (sezione)

Libreria di prompt con generatore a domande, variabili `{{nome}}`, prova, miglioramento, «Controlla» (voto e consigli, tool `submit_prompt_check`) e «Rigenera». Controlla, Rigenera e Migliora passano da `callToolWith` (API o Claude Code, secondo il motore predefinito). File coinvolti: `src/shared/prompts.ts` (tipi, variabili, normalizzazione), `src/shared/prompt-ai.ts` (prompt di sistema, tool `submit_prompt`/`submit_prompt_questions`/`submit_prompt_improve`, parser), `src/main/services/prompt-ai.ts` (chiamate AI, prova, contesto con oscuramento e filtri Git, `recordUsage('prompt')`), `src/main/services/storage.ts` (`prompts/<id>.json`), IPC `prompts:*`, UI `src/renderer/src/modules/prompts/PromptsView.tsx`. Test: `test/prompts.test.ts`, `test/prompt-service.test.ts`.

## Posta (sezione)

Caselle IMAP/SMTP generiche, lettura in sola lettura, email non lette (badge sulla scheda Posta e in barra laterale, grassetto in lista finché non si apre la conversazione; la prima sincronizzazione non le conta), segnalazioni, cestino (ripristino ed eliminazione definitiva), invio con conferma e bozza di risposta con l'AI (oscuramento scelto dall'utente, repo di contesto facoltativa, anteprima di ciò che parte). File coinvolti: `src/shared/mail.ts` (presets, validazione, normalizzazione, testi delle segnalazioni), `src/shared/types.ts` (`MailAccount`, `MailMessage`), `src/main/services/mail.ts` (IMAP con `imapflow`, parsing con `mailparser`, SMTP con `nodemailer`), `src/main/services/mail-secrets.ts` (password cifrate con `safeStorage`), storage `mailaccounts/` e `mailmessages/`, IPC `mail:*`, UI `src/renderer/src/modules/mail/MailView.tsx`. Bozza AI: `shared/mail.ts` (`MAIL_REPLY_SYSTEM`, `MAIL_REPLY_TOOL` = `submit_mail_reply`, `buildReplyPrompt`, `parseMailReply`), `services/mail.ts` (`mailReplyContext`, `mailReplyDraft`, con `createPrivacySession` solo se l'oscuramento è attivo e `aiBlocked` che blocca). Test: `test/mail.test.ts`, `test/mail-service.test.ts` (IMAP e SMTP simulati), `test/mail-reply.test.ts`.

## Browser (sezione)

Siti in schede e siti fissati come sezioni della sidebar, con cookie e cache persistenti. Ogni sito fissato ha un'icona scelta dal catalogo `src/shared/site-icons.ts` (nomi lucide con parole chiave in italiano, `normalizeSiteIcon`; la mappa al componente sta in `src/renderer/src/lib/site-icons.ts`, la scelta in `modules/browser/SiteIconPicker.tsx`). Le impostazioni del browser sono nella categoria «Browser», separata da «Sidebar». Niente iframe (la maggior parte dei siti li blocca con X-Frame-Options/CSP): ogni scheda è una `WebContentsView` del main nella partizione `persist:browser`, senza preload dell'app, con `sandbox`, `contextIsolation` e senza Node. Il renderer manda solo i bordi dell'area (`useBrowserSurface`) e i comandi. File coinvolti: `src/shared/browser.ts` (puro: `normalizeUrl`, `isWebUrl`, `normalizeBrowserSite`, `siteError`, `siteNavId`, `parseBounds`, `nextActiveTab`), `src/main/services/browser.ts` (schede, permessi, popup, download, pagine di errore con `loadErrorMessage`/`httpError`; la barra accetta `/search …` (Google) e `/ai …` (Assistente AI) con `parseBarCommand`; i download passano da `services/browser-download.ts`: file in una cartella temporanea, finestra nativa «Allegati dell'app / Scegli cartella… / Annulla» — nativa perché un popup React resterebbe sotto la `WebContentsView` — e notifica a fine download; logica pura in `src/shared/browser-download.ts`), storage `browsersites/`, IPC `browser:*`, UI `src/renderer/src/modules/browser/`. Cronologia e preferiti: `src/shared/browser-history.ts` (puro: `addVisit` una voce per URL, `pruneHistory` 90 giorni/5000 voci, `searchHistory`, `groupByDay`), `src/main/services/browser-history.ts` (scritture in coda su `browser-history.json`, registrate da `did-navigate` e dai titoli), preferiti in `browserbookmarks/`; UI `HistoryPage.tsx`, `BookmarksPage.tsx`, `BrowserToolbar.tsx` (barra completa nella sezione Browser, `SiteBar` senza indirizzo per i siti fissati). Test: `test/browser.test.ts`.

## Stime e Analisi (sezione)

Scheda **Analisi** (predefinita): questionario a clic per la call con il cliente. «Ambito del progetto» (frontend/backend/full-stack/script) apre i passi Frontend e Backend; le domande da fare al cliente stanno in `src/shared/client-questions.ts` (`CLIENT_QUESTIONS` per domanda e per voce) e si vedono con `ClientQuestions.tsx`. Logica pura in `src/shared/client-analysis.ts` (passi `ANALYSIS_STEPS` con domande condizionate `when`, `toggleAnswer`, `openQuestions`, `classify`, `analysisToMarkdown`/`analysisToRequirements`); salvataggio automatico in `analyses/<id>.json` (`normalizeAnalysis`, IPC `analyses:*`, incluso nel backup). UI `src/renderer/src/modules/estimator/` (`AnalysesPanel.tsx`, `ClientAnalysis.tsx`, `AnalysisStepper.tsx` che mostra solo i passi con domande visibili, `AnalysisNotes.tsx` = note a destra con la freccia che vi copia le domande, `AnalysisSummary.tsx` = riepilogo con punti aperti per passo (`openQuestionsByStep`)); alla fine documento con tag `analisi-cliente` o stima precompilata. «Rielabora con AI» (unica parte con AI, API o Claude Code secondo il motore predefinito): `src/shared/analysis-ai.ts` + `src/main/services/analysis-ai.ts`, IPC `ai:summarize-analysis`; il testo si salva in `ClientAnalysisRecord.summary` e sostituisce quello grezzo in documento e stima. Scheda **Stime**: stime AI e manuali (`src/shared/estimate-manual.ts`, `ManualEstimate.tsx`). Test: `test/client-analysis.test.ts`, `test/client-questions.test.ts`, `test/analysis-ai.test.ts`.

## IDE (sezione)

- **Repository** (in Documenti): elenca i file `.md` della cartella di lavoro e li modifica nel file stesso, separati dai documenti dell'app.
- **Cartelle dei documenti** (`modules/docs/DocFolders.tsx`, `store/documentFolders.ts`, logica pura in `shared/doc-folders.ts`): solo un modo di raggruppare la lista. Piatte, un file `docfolders/<id>.json` ciascuna (`DocFolder`, nel backup); `Doc.folderId` è null per i documenti senza cartella. Non creano né spostano nulla sul disco. Eliminare una cartella (`documents:folder-remove`) lascia i documenti senza cartella senza cambiare la loro data. La ricerca ignora il filtro per cartella.
- **Schermata di avvio** (`StartupScreen.tsx`): presentazione animata dell'app e del suo pubblico, firma dell'autore; durata minima in `lib/startup.ts`.
- **Cartella di lavoro** (`WorkFolderButton.tsx`, `store/workFolder.ts`): unica scelta di cartella, letta da IDE, Claude, Terminale, Git, Planning e Documenti (riga «Cartella attiva»). Il popup cerca per nome, descrizione e tag, e modifica descrizione, tag e progetto collegato della repo. Clone, creazione o aggiunta di una repo chiedono conferma per sostituirla.
- **Apri terminale** (`OpenInTerminal.tsx`): apre la sezione Terminale con la cartella di lavoro; il terminale non parte da solo.
- **Menu del tasto destro dell'albero**: vedi sotto, sezione «Menu».
- **Nuovo file / Nuova cartella** (`FileTree.tsx`, `NewEntryForm.tsx`): i pulsanti sopra l'albero creano nella cartella indicata (ultima cliccata, o radice). Il nome passa da `ideEntryName` (`shared/ide.ts`) e il main `ideCreate` (`services/ide.ts`, IPC `ide:create`) rifiuta nomi già presenti e percorsi fuori dalla radice; i file vuoti si aprono subito.
- **Ricerca nel codice** (Ctrl+K, gruppo «Codice», `useCodeHits.ts`): cerca nei file della repo aperta nella sezione corrente (IDE, Claude o Git) e apre il file nell'IDE alla riga (`pendingIdeOpenAtom`).
- **Nomi della sidebar** (Impostazioni → Sidebar): ogni sezione si può rinominare, solo su questo computer; il nome del sito del browser non cambia.
- **Strumenti nella barra laterale**: ogni strumento si sposta dal menu di Strumenti alla barra laterale e viceversa (pulsante in Impostazioni → Sidebar, o «Ordina e sposta» nel menu di Strumenti). Ordine e posizione restano su questo computer.
- **Rielabora con AI** nel form Task: titolo, descrizione e singoli sottotask si riscrivono con l'AI, con «Applica» o «Scarta».
- **Più terminali**: Terminale, Claude e il pannello dell'IDE aprono più schede indipendenti, ognuna con il suo processo.
- **Esploratore IDE**: si nasconde con un pulsante; «Torna alla radice» riporta le nuove cartelle alla radice del progetto.
- **Repo collegata ai progetti** (`shared/project-repo.ts`): un progetto può avere una cartella Git; i task la aprono in Git da Task, Progetti e Calendario («Apri repo»).
- **Link della call nei meeting** (`shared/meet-link.ts`): campo nel form Meeting e nell'editor dello slot; il link cliccabile apre il browser interno.

Editor per piccole correzioni, con suggerimenti in JavaScript/TypeScript (parole chiave, identificatori del file, membri dopo il punto; logica in `src/shared/ide-completion.ts`). Il main confina tutto nella cartella scelta (`src/main/services/ide.ts`: niente link simbolici, solo testo ≤ 1 MB, salvataggio rifiutato se il file è cambiato su disco). Editor `src/renderer/src/components/CodeEditor.tsx`: textarea trasparente sopra le righe colorate, a capo solo a video, righe memorizzate (si ridisegna solo quella cambiata), minimappa. Funzioni:

- **Script** del `package.json` nel terminale integrato (`IdeScripts.tsx`, IPC `ide:scripts|script`).
- **Cerca e sostituisci** nel file (`FindBar.tsx`) e nella cartella (`FolderSearch.tsx`); logica pura `src/shared/ide-search.ts`, IPC `ide:search|replace`.
- **Modifica con AI** (`IdeAiEdit.tsx`): API con il tool `submit_ide_edit` oppure Claude Code headless senza strumenti in una cartella temporanea (`src/main/services/ide-ai.ts`, `src/shared/ide-ai.ts`); diff prima di applicare, nulla su disco.
- **Apri in VS Code** (`ide:vscode`) e **Apri in Claude** (`OpenInClaude.tsx`); la sezione Claude torna all'IDE con `pendingIdeDirAtom`. **Apri in Git** (`OpenInGit.tsx`, IDE e Claude) passa la cartella con `pendingGitDirAtom`: la vista Git seleziona la repo che la contiene (`repoForFolder`).
- **Dettaglio a tutta area** (Modifiche, Cronologia, Stash): la lista è la sola colonna accanto alle sezioni; dopo il clic su una riga il dettaglio la sostituisce, con `BackToList` (`components/ui.tsx`) per tornare alla lista. Lo stato è `wide` in `ChangesTab`, `HistoryTab` e `StashTab`.
- **Messaggio di commit con AI**: il riepilogo prima dell'invio elenca cosa parte e cosa resta fuori. Vanno all'AI solo i file di codice in stage (JavaScript, TypeScript, HTML, CSS, Python, Java e altri linguaggi) (`commitAiExclude` in `src/shared/git-diff.ts`): lockfile, Markdown, JSON/YAML, documenti Office, database, `.env` e file di configurazione non vengono mai inviati. Durante l'analisi la pagina resta bloccata da un indicatore di attesa (`src/renderer/src/modules/git/AiBusyOverlay.tsx`). Test: `test/git-commit-ai-exclude.test.ts`.
- **Commit per tipo di file, senza AI**: il pulsante «Suggerisci senza AI» propone un commit per tipo (documentazione, configurazione, dipendenze, dati e risorse) con messaggi fissi, da creare con «Crea tutti i commit» (`src/shared/git-fixed-commits.ts`, `src/renderer/src/modules/git/FixedCommits.tsx`). Dopo un suggerimento AI, i file non di codice che l'AI non vede diventano commit proposti per tipo nello stesso elenco. Il codice e i file `.env` non entrano mai in questi commit. Test: `test/git-fixed-commits.test.ts`.
- **Modelli di commit guidati**: i modelli (Nuova funzione, Correzione…) inseriscono il testo come prima, e il pulsante «Guida alla scrittura» apre il popup «Componi il messaggio»: tipo, casella «Modifica incompatibile» (non spuntata di default, aggiunge `!`), ambito scelto da una lista (cartelle dei file in stage e ambiti tipici del tipo, con «Altro…»), titolo e descrizione, con una sezione «Come compilare il messaggio» richiudibile, con le regole Conventional Commits e un elenco di emoji da inserire nel titolo. Tutto resta modificabile; il messaggio entra nel campo solo con «Inserisci nel messaggio» (`src/shared/git-commit-compose.ts`, `src/renderer/src/modules/git/CommitComposer.tsx`). Test: `test/git-commit-compose.test.ts`.
- **Revisione AI → commento sulla PR**: «Commenta sulla PR» pubblica il report completo come commento generale sulla pull request aperta del ramo corrente (`src/renderer/src/modules/git/ReviewPrComment.tsx`, `githubPrForBranch` in `src/main/services/git-github.ts`). Mostra il testo esatto e chiede conferma; se il ramo non ha una PR aperta non invia nulla. Test: `test/github-find-pull.test.ts`.
- **Assegnatari della PR**: si scelgono tra i collaboratori della repo, sia nel form di creazione (`PullComposer.tsx`) sia nella schermata dedicata della scheda Pull request (`PullAssigneesPanel.tsx`, pulsante «Assegnatari» di ogni riga). Test: `test/github-assignees.test.ts`.
- **Commit AI divisi**: «Crea tutti i N commit» (`ChangesTab.commitAll`) per ogni gruppo fa unstage, stage dei suoi file e commit con il suo messaggio; si ferma al primo errore. Se gli hook non sono ancora approvati, chiede prima un commit normale.
- **Stash, file scelti**: `StashTab` manda a `git:stash-push` i percorsi non esclusi (`paths`; senza esclusioni resta `[]` = tutto); per i rinominati si passano anche i nomi precedenti.
- **Link nel browser interno**: `components/InAppLinks.tsx` intercetta i click su `a[href]` http(s) e apre una scheda con `useOpenInBrowser`; il main (`setWindowOpenHandler` in `window.ts`, `githubOpen`) usa `openInAppBrowser` (`services/browser.ts`) e il renderer segue l'evento `browserOpened` (`store/browser.ts`, che porta anche alla sezione Browser). `shell.openExternal` resta solo per le notifiche dei promemoria.

Test: `test/ide-search.test.ts`, `test/ide-ai.test.ts`.

## Strumenti → Cronologia appunti

Registra in automatico il testo che copi su questo computer (controllo ogni 0,8 secondi) e lo conserva in una lista cercabile: ogni voce mostra il tipo (testo, link o colore), con l'anteprima del colore. Un clic su una voce la rimette negli appunti; la icona della puntina la fissa in cima, la icona del cestino la rimuove. «Registrazione» mette in pausa; «Ignora le password» (attivo di default) non salva i testi con maiuscole, minuscole, cifre e simboli su una sola riga: è un'euristica, non una garanzia. «Voci da conservare» sceglie il limite (25, 50, 100 o 200) per le voci non fissate. La cronologia sta in `userData/clipboard-history.json`, fuori dalla cartella dati: niente backup né sincronizzazione. Per ora sono gestiti solo i testi (non le immagini). Logica pura in `src/shared/clipboard-history.ts`, servizio in `src/main/services/clipboard-history.ts`. Test: `test/clipboard-history.test.ts`.

## Barra di sistema

Con un brano in riproduzione, l'icona Musica mostra un equalizzatore animato (passando sopra, il titolo del brano).

Impostazioni → Barra: una striscia sottile ancorata a uno dei quattro bordi dello schermo scelto, o di tutti gli schermi, con i comandi che scegli nell'ordine che preferisci. Non sta sopra le altre finestre: così non copre la barra del titolo né i pulsanti delle app a tutto schermo. I comandi sono le azioni immediate (menu veloce, catture, nota adesiva, contagocce, musica) e i menu rapidi che si aprono accanto alla barra: cronologia appunti (copia, elimina, «Apri la cronologia appunti»), eventi di oggi, con l'orario in barra come modulo «Orologio», Git (commit, fetch, pull, push e «Apri la sezione Git»), notifiche del robottino (spente, di sistema o nel fumetto, con «Apri le impostazioni del robottino»). Le icone senza un vantaggio di velocità sono state tolte. Nuovi menu: «Cattura» (porzione, tutti gli schermi, apri le catture), «Musica» (brano in riproduzione e comandi) e «Timer rapido» (tempi pronti e countdown in corso). L'orologio mostra anche il prossimo evento di oggi, il menu del robottino elenca le ultime notifiche e la cronologia appunti ha la ricerca. Spessore sottile, normale o ampio. La barra è spenta di default. Logica pura in `src/shared/bar.ts` e `src/shared/bar-popovers.ts`, finestre e azioni in `src/main/services/bar.ts` e `src/main/services/bar-events.ts`, pannello in `src/renderer/src/modules/settings/BarSettingsPanel.tsx`. Test: `test/bar.test.ts`, `test/bar-popovers.test.ts`. Limite: Electron non riserva lo spazio della barra come le barre di Windows, quindi le finestre possono coprirla.

## Strumenti → Musica

Scegli una cartella: l'app elenca i suoi file `.mp3` (solo il primo livello, in ordine alfabetico) e li ascolta in background, anche cambiando sezione. Si può ripetere il brano corrente, tutta la playlist o nessuna delle due. Nel lettore: «indietro 10 s» e «avanti 10 s» spostano di 10 secondi a ogni tocco e scorrono se tenuti premuti; i pulsanti − e + regolano il volume (passi del 5%), accanto alla barra. I comandi precedente, play/pausa e successivo sono anche nel menu dell'icona nell'area di notifica (da attivare in Impostazioni → Generale). Logica pura in `src/shared/music.ts`; il lettore sta in `src/renderer/src/lib/music-engine.ts`; i brani si servono dal protocollo `devhub-music` in `src/main/services/music.ts`. Test: `test/music.test.ts`.

## Strumenti → Node.js

Versioni di Node (nvm, nvm-windows, fnm), installazione di pnpm e yarn dentro una versione scelta, controllo e aggiornamento facoltativo di npm/pnpm/yarn, all'avvio Dev Hub usa npm, pnpm e yarn della versione predefinita di nvm (su Windows quella attiva), su Windows «Aggiorna PATH» (rilegge il PATH dal registro senza riavviare), pacchetti npm globali con «Cerca su npm» nel browser dell'app (`GlobalPackages.tsx`, `useOpenInBrowser`) e **pulizia di node_modules** delle repo salvate in Git: `src/main/services/node-modules.ts` (solo `node_modules` della radice e mai se è un link, dimensione con `lstat` senza seguire i link di pnpm, `fs.rm` con retry), logica pura `src/shared/node-modules.ts`, IPC `node-packages:modules-*` (il renderer manda solo l'id della repo), UI `NodeModulesCleaner.tsx`. Eliminazione definitiva dopo conferma. Test: `test/node-modules.test.ts`.

## Menu del tasto destro

Stile unico in tutta l'app: il menu «Altro» (`components/MenuButton.tsx`) e il tasto destro (`components/ContextMenu.tsx`, hook `useContextMenu`, usato dall'albero dell'IDE) condividono `MenuGroupsList`, `menuPanelClass` e l'animazione `menu-in`. La finestra del menu di sistema (`mode=menu`) è scaldata all'avvio, riceve le voci insieme all'apertura e usa le stesse classi. `src/main/services/context-menu.ts` aggancia a ogni `webContents` (finestre e schede del browser) un menu con Taglia, Copia, Incolla, Seleziona tutto e Ispeziona; le voci attive le decide `contextItems` in `src/shared/context-menu.ts`. «Traduci…» e «Chiedi all'AI…» aprono una finestra a parte (`mode=assist`, `src/renderer/src/modules/assist/AssistWindow.tsx`; servizio `src/main/services/assist.ts`), perché un popup React resterebbe sotto le schede del browser; l'AI passa da `callToolWith` (`src/main/services/ai-engine-call.ts`: API o Claude Code). Niente viene salvato. Test: `test/context-menu.test.ts`, `test/assist.test.ts`.

## Git: motore AI

Le funzioni AI della sezione Git passano da `callToolWith` (`src/main/services/ai-engine-call.ts`), che sceglie il motore predefinito: con «API» è il normale `callTool`; con «Claude Code» lo stesso prompt va a `claude.exe` in modalità headless, in una cartella temporanea, senza strumenti né impostazioni del progetto, con lo schema del tool come `--json-schema`. Il motore si cambia solo in Impostazioni → Intelligenza artificiale. Test: `test/ai-engine.test.ts`.

## Git: vista, sezioni e nuova repo

`GitView.tsx` ha due livelli; il merge locale guidato (ramo locale → ramo locale o remoto, push della sola destinazione) sta in `LocalMergeTab.tsx` con `services/git-local-merge.ts` e la logica pura in `shared/git-local-merge.ts`; fetch, pull, push e strategia di pull sono nel menu «Sincronizza» (`SyncMenu` di `SyncBar.tsx`, stato in `useSync`, avanzamento ed errori in `SyncStatus`; l'operazione in corso si legge da `lib/hook-runs.ts` con `action`, quindi sopravvive al cambio di scheda e blocca un secondo fetch/pull/push; la voce «Visualizza operazione in corso» scorre a `SyncStatus` con id `git-sync-status`). I livelli sono l'elenco delle repo (`RepoList.tsx`) e la repo aperta a tutta larghezza. Le 15 sezioni della repo sono definite in `src/shared/git-sections.ts` (gruppi, descrizioni, parole chiave e `searchSections`, puro e testato in `test/git-sections.test.ts`) e mostrate da `RepoSections.tsx` come menu verticale con ricerca; una sezione nuova va aggiunta lì (con l'icona in `RepoSections.tsx`). «Nuova repo» (`NewRepoModal.tsx`) porta a `CloneModal`, `InitModal` (anche con creazione su GitHub) o `GithubCreate.tsx`; la creazione su GitHub passa da `github:repo-create` → `githubRepoCreate` → `POST /user/repos` (logica pura in `src/shared/github-create.ts`, test `test/github-create.test.ts`). Dalla scheda Issue, «Crea ramo e task» usa `useIssueFix.ts` e `IssueFixButton.tsx`: crea il ramo `fix/issue-N-…`, apre la bozza del task in `WorkView` (`newTaskDraftAtom`) e la pull request da quel ramo aggiunge «Closes #N» (`shared/git-issue-link.ts`, test `test/git-issue-link.test.ts`).

## Git: etichette della cronologia

Le etichette di rami e tag accanto ai commit (`RefBadges` in `src/renderer/src/modules/git/HistoryTab.tsx`) vengono da `src/shared/git-refs.ts` (puro): `classifyRef` riconosce HEAD, tag, remoti (prefisso `origin/` o `upstream/`, perché `git log %D` non distingue un ramo locale `feat/x` da un remoto) e rami locali; `refBadges` le ordina e ne mostra al massimo due, larghe almeno ~10 caratteri, con il nome intero nel `title` e le altre in «+N». Test: `test/git-refs.test.ts`.

## Calendario: Registra, retrospettiva e proposta AI

- **Eventi obbligatori** (`FixedBlock` in `settings.fixedBlocks`, editor `FixedBlocksEditor.tsx`): ogni blocco settimanale può avere un link permanente della call (`meetLink`, validato con `src/shared/meet-link.ts`). `frameEvents` in `src/shared/planner/scheduleEngine.ts` lo copia su ogni occorrenza; la finestra dell'evento lo mostra e il calendario lo rende cliccabile. Test: `test/fixed-meet-link.test.ts`.

- **Viste del calendario**: oltre alla Settimana ci sono Giorno (ore di lavoro con i blocchi), Mese (ore occupate e conteggio riunioni/task per giorno), Agenda (14 giorni con gli slot, senza celle vuote) e Ore per tipo (riepilogo della settimana per tipo, `shared/planner/views.ts`, `modules/planner/CalendarModeViews.tsx`). Il filtro Tutto / Riunioni / Task vale in tutte le viste; la data di riferimento sposta anche la settimana in uso. Esporta/Importa .ics stanno nella riga dei filtri.
- **Riunioni e task separati**: riunioni e task (Altro, progetti P1/P2/P3, emergenze) non possono coincidere. Una riunione spostata sopra un task sposta il task nel primo spazio libero; un task non va sopra una riunione. Il filtro «Tutto / Riunioni / Task» sopra il calendario mostra una sola famiglia alla volta: con «Riunioni» i task non compaiono, con «Task» i meeting restano come slot «Occupato» (senza titolo né call), non cliccabili e con lo spazio sotto non prenotabile (`schedule-event--muted`, `keepsKind` in `shared/planner/scheduler.ts`). Il filtro decide anche il tipo di slot che si può inserire da una cella libera (`openNew` in `PlannerView.tsx`); il pulsante Google sta nello stesso gruppo (`PlannerKindFilter.tsx`). Ogni evento si modifica ed elimina, anche se passato o di una settimana passata: non ci sono più settimane in sola lettura. Retrospettiva e totali si ricalcolano dagli eventi attuali.
- **Eventi obbligatori modificabili**: cliccando un obbligatorio si cambiano titolo, orari e link della call per quella sola settimana, senza cancellarlo; «Ripristina l'originale» annulla la modifica. Il blocco ricorrente in Impostazioni resta com'è.
- **Obbligatori ricorrenti modificabili nella schermata Meeting**: in «Eventi fissi/bloccati settimanali» la matita modifica titolo, giorno, orari e link del blocco (`FixedBlocksEditor.tsx`). Modificando o togliendo un blocco, le settimane passate già registrate ricevono una copia degli orari precedenti (`keepFixedHistory` in `src/shared/planner/fixed-history.ts`), così lo storico resta com'era. Test: `test/planner-fixed-history.test.ts`.
- **Meeting programmati modificabili nella schermata Meeting**: la matita nella lista «Programmati» apre il form del meeting (stesso della creazione) e salva con `rescheduleMeeting` (`shared/planner/meeting-schedule.ts`); vale per la settimana corrente e per le future. Test: `test/planner-meeting-edit.test.ts`.
- **Meeting programmati modificabili**: nella lista «Programmati» (Meeting) l'icona matita apre il form del meeting nella sua settimana; vale per la settimana corrente e per le future. Usa `editUpcoming` in `PlannerView.tsx` e il pulsante in `UpcomingList` di `ManagementViews.tsx`.
- **Registra** (fine giornata): `DayLogBar.tsx` + `LogTasksModal.tsx` sotto il calendario; `logTasks(day, items)` in `store/work.ts` aggiunge un intervallo al task e, con «terminato», lo chiude. Logica pura in `src/shared/planner/retro-stats.ts`.
- **Retrospettiva**: `RetroSection.tsx` (schede Settimana / Report salvati), stima vs reale con `compareEstimates`, «Salva report» in `retroreports/<id>.json` (IPC `retroReports:*`, nel backup), statistiche in `RetroReports.tsx`, «Crea documento» con `retroMarkdown`. Riassunto AI in `src/main/services/retrospective-ai.ts`.
- **Proponi la settimana con AI**: proposta in un riquadro sopra il calendario (`PlanWeekPanel.tsx`), `ai.planWeek(input)`.
- **Stima del task con AI**: `src/shared/task-estimate.ts` + `src/main/services/task-estimate.ts`, UI `TaskHoursFields.tsx`; la proposta è ridotta del 50% (`AI_ASSIST_FACTOR`).
- Test: `test/retro-stats.test.ts`, `test/task-estimate.test.ts`.

## Motore AI unico

Il motore (API Anthropic o Claude Code installato sul computer) si sceglie una sola volta in Impostazioni → Intelligenza artificiale, con «Motore AI». Il valore è salvato nel processo principale (`src/main/services/ai-engine-default.ts`, file `userData/ai-engine.json`) e il renderer lo legge con `src/renderer/src/lib/useAiEngine.ts`. Le funzioni AI non ricevono più un parametro `engine`: passano da `callToolWith` e `textWith` di `ai-engine-call.ts`, che usano `defaultEngine()`. Non ci sono interruttori nelle singole sezioni. Senza chiave API, con Claude Code i pulsanti AI restano attivi.

## Riunioni (sezione)

Le riunioni per progetto (eventi Meeting del Calendario e riunioni a mano) hanno i PDF di trascrizione, i riassunti AI con le azioni, gli avvisi sulle incongruenze e gli alias dei clienti. Dati in `meetingprojects/`, logica in `src/shared/meetings*.ts`, servizio `src/main/services/meetings.ts`, UI `src/renderer/src/modules/meetings/`.

La lista delle riunioni si filtra per progetto, testo, data e presenza di trascrizioni. Il filtro di data ha preimpostazioni (Oggi, Ieri, Questa settimana, Settimana scorsa, Ultimi 30 giorni, Questo mese, Mese scorso) oppure una data precisa. Di default mostra solo le riunioni con almeno una trascrizione, PDF o registrazione («Solo con trascrizione»). Logica in `src/shared/meeting-date.ts`.

Una riunione si può anche registrare con il pulsante **Registra** (microfono e audio di sistema, solo Windows). Mentre registri, la barra di sistema (se attiva) mostra un indicatore con il tempo, il tasto **Ferma** e il tasto **Vai alla riunione**; la registrazione continua anche se cambi sezione. **Ferma** conserva la registrazione senza trascriverla: la trascrizione parte solo con il pulsante **Trascrivi**, con un motore locale (whisper.cpp) che non invia l'audio a nessun servizio. Al primo uso l'app scarica motore e modello (circa 160 MB, una volta sola, dopo la tua conferma). In Impostazioni → Trascrizione si scelgono microfono (`microphoneId`, usato da `startAudioCapture` in `src/renderer/src/lib/audio-capture.ts`; elenco da `src/renderer/src/lib/useAudioInputs.ts`), modello (Base o Small, `WHISPER_MODEL_OPTIONS` in `src/shared/transcribe.ts`) e lingua (`TRANSCRIBE_LANGUAGES`, o rilevata automaticamente); impostazione `transcribe` in `settings.json`, letta dal main da `chosenSettings()` in `src/main/services/transcribe/engine.ts`. Durante il download compare una barra di avanzamento (`events:transcribe-progress`, `DownloadProgress.tsx`) e gli errori di rete sono in italiano. L'audio resta negli allegati (Impostazioni → Allegati) e si riproduce dalla trascrizione; eliminando la trascrizione si elimina anche il suo audio (`meetingsRemoveTranscript`). Logica in `src/shared/transcribe.ts`, servizi in `src/main/services/transcribe/`.
