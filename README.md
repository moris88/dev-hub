# Dev Hub

App desktop (Windows 11) che riunisce in un'unica applicazione stime AI, progetti/sprint/task, calendario settimanale
e note adesive. Electron + React 19 + Tailwind v4 + TypeScript. Solo API Anthropic.

## Moduli

- **Dashboard**: KPI, task per settimana, ore tracciate, stimato vs reale, burndown dello sprint, distribuzioni per stato/priorità/scadenza/progetto.
- **Stime AI**: genera stime, task e sprint (anteprima modificabile), li affina con un prompt e li applica a un progetto. Allegati .md/.pdf come contesto dei campi di testo, stima PDF precedente molto simile da cui l'AI parte e fa il merge delle ore, testing/buffer/richieste attivabili con una casella e percentuale di AI che riduce le ore di sviluppo.
- **Assistente AI**: più conversazioni (elenco a sinistra, nuova, elimina; la vecchia chat unica viene migrata da sola) in una chat che conosce progetti, sprint, task, note, documenti, email e stime (letti da disco a ogni domanda, sola lettura) e risponde in base ai tuoi dati. Cronologia salvata in `chat.json`. Comandi: `/clear` cancella tutto, `/compact [istruzioni]` la riassume per liberare contesto, `/fork` la clona in una conversazione nuova e separata (stessi messaggi e contesto), `/rename titolo`, `/undo` (toglie l'ultima domanda), `/retry` (rigenera l'ultima risposta), `/usage` (token per gruppo di dati), `/export` (salva la conversazione in Documenti), `/task titolo` e `/note testo` (creano un task o una nota), `/email bozza` (rifinisce una bozza e la salva nella sezione Email), `/help`. Con «Dati nel contesto» scegli quali gruppi di dati includere (per conversazione) e, con «Scegli», anche i singoli elementi (certi task, sprint, note, email, documenti…) o tutti quelli con un certo tag, progetto o sprint: meno dati, meno token. Tra i dati ci sono anche gli snippet di **Codice**, le richieste **API** (senza autenticazione né header o parametri sensibili) e **SQL** (query salvate, connessioni senza password, file CSV). Con la graffetta allegano **PDF e Markdown** (max 5 per conversazione, 100.000 caratteri di testo ciascuno; i PDF scansionati senza testo non si leggono): il testo entra nel contesto finché non li rimuovi e viene inviato così com'è, senza oscuramento. Un indicatore mostra quanto contesto è occupato (stima) e, oltre il 60%, suggerisce di compattare.
- **Email**: rifinisci una bozza o scrivi una risposta da zero con l'AI di Anthropic (la stessa chiave e lo stesso modello delle altre sezioni). Incolli l'email ricevuta, scegli chi scrivi, tono, dettaglio, lingua e struttura; puoi generare l'oggetto, chiedere modifiche con annulla, controllare il testo (controlli locali + suggerimenti AI), copiarlo (HTML o testo) o aprirlo nel client di posta. Prima dell'invio ad Anthropic email, telefoni, IBAN, codici fiscali, P.IVA, carte e chiavi diventano segnaposto e vengono rimessi nella risposta. Le bozze vanno nel Cestino, nella ricerca globale e nel contesto dell'Assistente AI (sempre oscurate); testo aggiuntivo e termini vietati sono in Impostazioni → Email.
- **Documenti**: i tuoi documenti in Markdown. Li scrivi o importi da file `.md`, li cerchi (anche per tag), li modifichi e li elimini (prima nel Cestino). Da Impostazioni puoi salvarli come file `.md` in una cartella a scelta. Sono letti anche dall'Assistente AI. Con i pulsanti **Riscrivi meglio** e **Riassumi** (e indicazioni facoltative) l'AI lavora sul documento o, in modifica, sulla parte selezionata: il risultato si può sostituire nella bozza, aggiungere in fondo o salvare come nuovo documento. Anche qui i dati personali sono oscurati prima dell'invio.
- **Codice**: un piccolo IDE per snippet JavaScript, graficamente come i Documenti. L'editor colora la sintassi come VS Code (parole chiave, stringhe, numeri, funzioni, variabili…), ha i numeri di riga e il pulsante _Formatta_ (Prettier, Maiusc+Alt+F). Incolli o scrivi il codice, premi _Esegui_ (Ctrl+Invio) e vedi l'output (stdout/stderr) e il codice di uscita, come con `node file.js` da terminale. Usa il Node incluso in Dev Hub (stessa versione di Electron), CommonJS di default, ES module se il codice usa `import`/`export`/`await` in cima. Limiti: 30 s di tempo massimo, 1 MB di output, nessun input da tastiera, cartella di lavoro temporanea. _Interrompi_ ferma il processo.
- **API**: client HTTP stile Postman. Scegli metodo e URL, aggiungi parametri, header, body (JSON, testo o form) e autenticazione (Bearer/Basic), invia e leggi stato, tempi, dimensione, header e corpo (JSON formattato). _Copia cURL_, redirect e timeout configurabili. Le richieste partono dal tuo computer; risposta massima 5 MB. Le credenziali sono salvate **in chiaro** nella cartella dei dati (e nel backup) e non vanno mai all'Assistente AI (che vede solo metodo, URL ripulito e header non sensibili).
- **SQL**: carica uno o più file **CSV** (separatore riconosciuto da solo, tipi dedotti, nomi di colonna ripuliti) e interrogali con SQL, anche con JOIN tra file: ogni CSV è una tabella della sorgente «CSV» (SQLite in memoria; il file originale non cambia e viene riletto se lo modifichi). Oppure collegati a un database **SQLite** (file), **PostgreSQL**, **MySQL/MariaDB** o **SQL Server**. Pannello dello schema (tabelle e colonne, clic per inserire un `SELECT`), esecuzione con Ctrl+Invio (solo del testo selezionato, se c'è), risultati in tabella comprimibile e «Copia CSV», query salvate. Una sola istruzione per volta; `INSERT/UPDATE/DELETE/DDL` chiedono **sempre conferma** (e il main le rifiuta senza). Limiti: 5000 righe di risultato, 60 s, CSV fino a 100 MB; le query su CSV/SQLite girano nel processo principale, quindi una query molto pesante può bloccare l'app per qualche secondo. Le password delle connessioni sono salvate **in chiaro** nella cartella dei dati (e nel backup).
- **Backup**: crea archivi **ZIP protetti da password** dalle cartelle dei tuoi progetti (porta in Dev Hub l'app backup-cli). Scegli la cartella, spunta le voci da includere e le _opzioni per sviluppatori_ (`.env`, chiavi, file AI, `.github`, Docker, editor, `.git`, `node_modules`, build, log; di default restano fuori `.git`, `.next`, `node_modules`, build e log; gli altri `.zip` e le cartelle `backup_*` sono sempre esclusi). La password è casuale (14 caratteri, generatore crittografico), si vede **una sola volta** e non viene salvata: il riquadro non si chiude finché non confermi di averla copiata, e resta anche se cambi sezione durante il lavoro. **Estrai**: scegli ZIP, destinazione e password; i file vanno in una cartella nuova `extracted_<nome>_<data>` (niente sovrascritture; con password errata la cartella viene tolta; i percorsi che uscirebbero dalla cartella sono rifiutati). Nota: la cifratura è lo ZIP standard (ZipCrypto), compatibile con 7-Zip, Windows ed `extract` di backup-cli, ma più debole di AES: per dati molto sensibili usa un archivio cifrato con AES (es. 7-Zip).
- **Strumenti**: utility per sviluppatori in locale: JSON (con vista ad albero: oggetti e array si aprono e chiudono, «Espandi/Comprimi tutto»), Base64, URL, JWT, timestamp, UUID/password, hash, schedulazioni AWS (cron/rate/at), regex, colori (con **contagocce a tutto schermo** per prelevare un colore da qualsiasi punto del desktop: cattura una foto degli schermi, clic = scegli, Esc/clic destro = annulla), stili maiuscole/minuscole, confronto testi, **validatori** di YAML, XML, HTML e SQL (MySQL, MariaDB, PostgreSQL, SQLite, SQL Server) con riga e colonna degli errori, avvisi (id doppi, `alt` mancante…) e versione formattata per YAML e XML, **generatore di testo** segnaposto (latino o italiano) a parole, frasi o paragrafi, anche in HTML.
- **Progetti e task**: progetti (con tag; la priorità si assegna nel Calendario), sprint, task, sottotask, commenti, allegati anche sulle note (carosello immagini a schermo intero), cestino.
  Vista elenco e **Kanban**, **time tracking** (start/stop), **task ricorrenti**.
- **Calendario**: planner settimanale (call, meet, ferie, budget ore per progetto). Scheda **Priorità progetti**: per ogni settimana scegli quali progetti (o task singoli, in P3) vanno in P1/P2/P3 e il budget di ore; un progetto non può stare in due priorità nella stessa settimana. Ferie, emergenze e meeting si inseriscono anche per settimane successive; storico delle settimane passate in sola lettura. I task aperti diventano blocchi
  (priorità: Ferie/Permessi > Obbligatori/Meeting > Emergenza > P1 > P2 > P3 > Altro), con avviso di overflow,
  **«Proponi la settimana con AI»**, retrospettiva con ore per slot e PDF dei task completati, export/import .ics.
- **Note adesive**: note Markdown (con barra di formattazione, allegati e scadenza con notifica) anche come post-it sul desktop; «In task» con riscrittura AI opzionale.

## Funzioni trasversali

- **Ricerca globale** `Ctrl+K`: task, progetti, note, stime, nomi degli allegati.
- **Git** (terza fase di un piano a otto): elenco delle tue repo locali con i percorsi salvati, per passare da una all'altra con un clic (ricordata l'ultima usata; se una cartella viene spostata c'è _Ricollega_). Per ogni repo: **Modifiche** (in stage, modificati, non tracciati, conflitti, ramo corrente, avanti/indietro rispetto all'upstream, avviso di merge/rebase a metà; per file _metti/togli dallo stage_ e _scarta_ con conferma, diff del file selezionato, **commit** con verifica delle Conventional Commits e output in diretta dei comandi) e **Cronologia** (commit con rami e tag, ricerca nei messaggi, filtro per ramo, dettaglio con file, righe aggiunte/tolte e diff colorato). Usa il `git` installato (serve la versione 2.30 o successiva); il flag _Blocca AI_ segna le repo i cui dati non devono mai andare all'AI (usato dalle fasi successive). **Clona**: incolla l'indirizzo (https, ssh, `utente@host:percorso`), scegli la cartella e il nome e la repo viene clonata e aggiunta all'elenco, con l'avanzamento in diretta; se imposti una cartella predefinita in Impostazioni → Git non te la chiede ogni volta. **Hook**: per ogni repo scegli i comandi da eseguire su _pre-commit_, _commit-msg_ (con `{msgFile}`) e _pre-push_; girano solo da Dev Hub, in una shell nella cartella della repo, con timeout, bloccanti o solo avviso, e vanno approvati la prima volta e a ogni modifica. In Impostazioni → Git: lingua predefinita dei messaggi (italiano), verifica delle Conventional Commits ed elenco delle repo da non inviare mai all'AI. **Messaggio con AI**: «Suggerisci con AI» legge il diff in stage e propone un messaggio in Conventional Commits (lingua predefinita italiano, nessuna riga `Co-Authored-By`), copiando lo stile degli ultimi commit e le regole di `CONTRIBUTING.md`/`CLAUDE.md`/commitlint e le note che scrivi per la repo; la prima volta per repo vedi un riepilogo di cosa parte (file inviati ed esclusi, stima dei token). Lockfile, `.env`, chiavi, file generati e binari non vengono mai inviati, più i glob che aggiungi per repo; se nel diff compare un possibile segreto (chiavi, token, password) il file va escluso per proseguire. Se le modifiche mescolano più argomenti l'AI propone di dividerle in commit separati (_Prepara il commit_ lascia in stage solo quei file). Una repo segnata _Non inviare all'AI_ non invia mai nulla. Push/pull, rami, stash, PR e issue arrivano nelle fasi successive.
- **Allarmi**: sveglie con notifica di Windows in stile sveglia (resta a schermo, suona e offre Posticipa/Ignora di sistema), singole o ricorrenti (ogni giorno, Lun–Ven, weekend o giorni a scelta), con interruttore on/off, suono facoltativo e pulsante _Prova_. Suonano anche con la finestra chiusa, finché Dev Hub resta in esecuzione nell'area di notifica; una sveglia mancata per più di 10 minuti non suona. Include i **countdown**: tempi pronti (1, 5, 10, 15, 20, 30, 45, 60, 90 min, 2 ore) o durata a scelta, con display a cifre in stile tabellone dei treni, pausa, +1 min, riavvia e notifica di Windows allo scadere.
- **Cattura rapida** `Ctrl+Alt+N` (configurabile): mini finestra (aperta anche dal «+» della sidebar e dal menu dell'icona nell'area di notifica) per aggiungere al volo una nota, un task, un documento, uno snippet di codice, una richiesta API, una bozza email o fare una domanda all'AI (Tab cambia tipo; documento, codice, API, email e domanda aprono la finestra principale sull'elemento).
- **Promemoria** nativi di Windows per scadenze dei task («Avvisami») e call; attivi finché l'app è in esecuzione (anche nell'area di notifica).
- **Aggiornamenti automatici** dalle release GitHub (electron-updater): controllo all'avvio e ogni 6 ore, download in background, riavvio su conferma. Solo nell'app installata.
- **Impostazioni per categorie** (Aspetto, Generale, Intelligenza artificiale (chiave, modello e istruzioni di sistema personalizzate inviate a ogni richiesta AI), Dati e backup, Notifiche, Calendario). In **Aspetto**: tema scuro, chiaro o come Windows, e colore primario (preset o colore libero) per bottoni, schede attive e link; la scelta vale per questo computer.
- **Esporta / Importa ZIP** di tutti i dati (allegati inclusi) da Impostazioni.

## Dati

Tutto in JSON nella cartella scelta al primo avvio:

```
settings.json  projects.json  sprints.json  tasks.json  estimates.json  chats/<id>.json
notes/<id>.json   alarms/<id>.json   timers/<id>.json   documents/<id>.json   emails/<id>.json   snippets/<id>.json   gitrepos/<id>.json   requests/<id>.json   sqlconn/<id>.json   sqlcsv/<id>.json   sqlqueries/<id>.json   calendar/<lunedì>.json   attachments/<id>/…   backups/
```

La chiave Anthropic è in `settings.json` (in chiaro, scelta voluta): non lasciarla in cartelle sincronizzate o condivise.

## Sviluppo

```
pnpm install
pnpm dev                    # sviluppo
pnpm test                   # vitest
pnpm typecheck && pnpm lint
pnpm package                # installer Windows in release/
python3 scripts/make-icon.py   # rigenera build/icon.ico e icon.png (serve Pillow)
```

Requisiti: Node ≥ 24, pnpm 11.

## Pull request

Il workflow `.github/workflows/pullrequest.yml` parte su ogni pull request verso `main` (runner Windows, Node 24): `pnpm lint` (Biome), `pnpm test` e `pnpm build` (che include il typecheck). Un nuovo push sulla stessa PR annulla la verifica precedente.

## Release

Il workflow `.github/workflows/release.yml` parte quando **pubblichi una release** su GitHub: usa il tag (es. `v0.2.0`)
come versione, esegue typecheck/lint/test, compila l'installer NSIS per Windows e allega alla release
`Dev-Hub-Setup-<versione>.exe` (+ `.blockmap` e `latest.yml`). Si può rilanciare a mano da _Actions → Release → Run workflow_
indicando il tag.

L'app installata si aggiorna da sola leggendo `latest.yml` dall'ultima release (repo `moris88/dev-hub`, da tenere **pubblico**,
altrimenti serve un token; owner/repo si cambiano in `build.publish` del package.json).

```
git tag v0.2.0 && git push origin v0.2.0   # poi crea la release da quel tag su GitHub
```
