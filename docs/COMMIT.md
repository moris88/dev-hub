# Convenzioni per i commit e il versionamento dei tag delle release

## Il Commit: Non è un semplice "Salva", è una Foto di Gruppo

Ai junior viene naturale fare commit giganti a fine giornata con messaggi tipo "fatto cose" o "aggiornamento". Dobbiamo scardinare questa abitudine.

- La metafora: Pensa a un commit come a una storia medica del tuo codice. Se il progetto domani smette di funzionare, dobbiamo poter viaggiare nel tempo e capire esattamente quale modifica ha introdotto il bug.
- La regola atomica: Un commit deve fare una sola cosa e farla bene. Se stai fixando un bug sulla barra di ricerca e ti accorgi che c'è un refactor da fare sul footer, fermati. Fai il commit per la barra di ricerca, e poi aprine un altro per il footer.
- Il messaggio di commit (Conventional Commits): Spiega che non scriviamo messaggi a caso perché la nostra pipeline (o strumenti come commitlint) analizza i messaggi per capire cosa è successo. Usiamo lo standard internazionale:

```plaintext
feat(auth): aggiunto il login con Zoho OAuth
fix(search): corretto il crash quando la stringa è vuota
chore(deps): aggiornata la libreria pnpm
```

### Lista dei prefissi più comuni

- `feat`: Aggiunta di una nuova funzionalità
- `fix`: Correzione di un bug
- `docs`: Modifiche alla documentazione
- `style`: Modifiche che non influenzano il significato del codice (spazi, formattazione, ecc.)
- `refactor`: Modifiche al codice che non aggiungono funzionalità né correggono bug
- `test`: Aggiunta o modifica di test
- `chore`: Aggiornamenti di build, strumenti, librerie, ecc.
- `perf`: Modifiche al codice per migliorare le prestazioni
- `ci`: Modifiche ai file di configurazione e agli script di integrazione continua
- `revert`: Revert di un commit precedente
- `build`: Modifiche al sistema di build o alle dipendenze

Una modifica che rompe la retrocompatibilità non è un prefisso a sé: si segnala con il **`!`** dopo il tipo (`feat!:`) e/o con il footer `BREAKING CHANGE:` nel corpo del messaggio.

> Warning: non committare mai token, chiavi API o credenziali. Se per errore lo fai, **revoca subito la chiave e generane una nuova**: cancellare il commit non basta, perché il valore resta nello storico, nei fork e nelle copie già clonate. Si può riscrivere la storia con strumenti come `git filter-repo` o `BFG Repo-Cleaner`, ma serve solo a ripulire il repository: la chiave va comunque considerata compromessa.

---

## Il Versionamento Semantico (SemVer): Non è solo un numero, è una promessa

Quando il codice lascia il computer dello sviluppatore e va verso gli ambienti di test (Staging) o di produzione, non possiamo più chiamarlo "l'ultimo push". Dobbiamo dargli un'identità univoca usando il Semantic Versioning (SemVer).

La struttura standard è sempre composta da tre numeri: vMAJOR.MINOR.PATCH (es. v1.3.4).

| Numero | Nome              | Quando incrementarlo                                            | Esempio |
| ------ | ----------------- | --------------------------------------------------------------- | ------- |
| MAJOR  | Versione Maggiore | Quando fai cambiamenti incompatibili con le versioni precedenti | v2.0.0  |
| MINOR  | Versione Minore   | Quando aggiungi funzionalità in modo retrocompatibile           | v1.4.0  |
| PATCH  | Versione di Patch | Quando fai correzioni di bug in modo retrocompatibile           | v1.3.5  |

---

## I Tag su GitHub: Mettere una Bandierina sulla Storia

I rami (branches) si muovono continuamente. I tag invece sono immobili.

- Cos'è un tag? È un'etichetta indelebile applicata a un commit specifico. Se diciamo "La versione v1.0.0 è in produzione", intendiamo che quel preciso istante della storia del codice è stato sigillato.
- A cosa serve nella nostra CI/CD? Quando creiamo un tag su GitHub (es. facendo una Release), si attivano i nostri automatismi di DevSecOps. Il sistema legge il nome del tag, valida se la sintassi è corretta e compila i file.

## Il concetto di Pre-Release (Staging vs Production)

Prima di andare live, dobbiamo testare il codice in un ambiente sicuro (Staging). Per farlo, aggiungiamo un suffisso al SemVer:

- v1.0.0-beta.1 (Staging): Stiamo dicendo alla pipeline: "Questo codice è pronto per essere testato dal team di QA o dal cliente, ma non è ancora definitivo". La pipeline lo compilerà con le variabili di staging.
- v1.0.0 (Production): Il codice è approvato, stabile e pronto per il rilascio definitivo. La pipeline lo impacchetterà e lo pubblicherà come asset ufficiale.

---

## Approfondimento: Conventional Commits

### Formato

```
<tipo>(<ambito facoltativo>)<!>: <descrizione>

<corpo facoltativo>

<footer facoltativi>
```

Esempio:

```
feat(checkout): aggiungi pagamento con Apple Pay

Usa il Payment Request API; il fallback resta il form carta.

Closes #482
```

### Regole pratiche per la descrizione

- **Imperativo, minuscolo, senza punto finale**: «aggiungi filtro per data», non «aggiunto» né «aggiunge».
- Entro circa **72 caratteri** nella prima riga; il resto va nel corpo.
- Il corpo spiega il **perché**, non il come: il come lo mostra il diff.
- Un commit = **un cambiamento logico**. Se per descriverlo serve una «e», probabilmente sono due commit.

### Breaking change

Un cambiamento incompatibile si segnala in uno di due modi (o entrambi):

```
feat(api)!: rimuovi il parametro `legacy` da /orders

BREAKING CHANGE: /orders non accetta più `legacy`; usare `mode=classic`.
```

Il `!` dopo tipo/ambito e il footer `BREAKING CHANGE:` indicano che serve una versione **major** (vedi Versionamento semantico).

### Footer utili

- `Closes #123`, `Fixes #123`: chiudono l'issue al merge sul ramo principale.
- `Refs #123`: collegano senza chiudere.
- `Co-authored-by: Nome <email>`: attribuisce il lavoro a più persone.

### Strumenti

- **commitlint** verifica i messaggi (di solito in un hook `commit-msg` o in CI).
- **commitizen** guida la scrittura con un prompt.
- **release-please**, **semantic-release**, **changesets**: leggono i commit per generare changelog e versione.

### Errori comuni

| Evitare                                  | Preferire                                         |
| ---------------------------------------- | ------------------------------------------------- |
| `fix stuff`, `wip`, `update`             | `fix(auth): evita il logout al refresh del token` |
| un solo commit gigante «sistemato tutto» | commit piccoli e separati per ambito              |
| messaggio che ripete il diff             | messaggio che spiega l'intento                    |
| `feat` per un refactor                   | `refactor`                                        |

### Con le squash merge

Se il team fa _squash and merge_, ciò che conta è il **titolo della PR**: diventa il messaggio del commit sul ramo principale. Applicare la convenzione al titolo, e controllarla in CI, dà gli stessi benefici anche con commit intermedi disordinati.

---

## Approfondimento: SemVer

### Cos'è «l'API pubblica»

SemVer ha senso solo se si dichiara cosa è API: funzioni e tipi esportati, endpoint HTTP, flag della CLI, schema di configurazione, eventi emessi. Tutto il resto (file interni, nomi privati) può cambiare in un PATCH. Per un'applicazione finale (non una libreria) si adotta spesso lo stesso schema per comunicare la portata della release, oppure il versionamento a calendario (CalVer, es. `2026.12`).

### Versioni 0.x

Sotto `1.0.0` tutto può cambiare in qualsiasi momento. Per convenzione diffusa (anche in npm con `^`), nella 0.x un incremento di MINOR può già contenere breaking change.

### Pre-release

`1.0.0-alpha.1 < 1.0.0-beta.1 < 1.0.0-rc.1 < 1.0.0`. Si usano per far provare una versione prima del rilascio. Si pubblicano su un canale a parte (in npm con un _dist-tag_, es. `next`), così `npm install` non le installa per errore.

### Relazione con i commit

Con i Conventional Commits la versione si deduce:

| Commit                   | Incremento |
| ------------------------ | ---------- |
| `fix:`                   | PATCH      |
| `feat:`                  | MINOR      |
| `!` o `BREAKING CHANGE:` | MAJOR      |

### Intervalli di dipendenze (npm)

| Scrittura    | Significa                     |
| ------------ | ----------------------------- |
| `1.2.3`      | esattamente quella            |
| `^1.2.3`     | compatibile: `>=1.2.3 <2.0.0` |
| `~1.2.3`     | solo patch: `>=1.2.3 <1.3.0`  |
| `>=1.2.0 <2` | intervallo esplicito          |

Il **lockfile** (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`) fissa le versioni effettive: va sempre committato, e in CI si installa con `--frozen-lockfile` o `npm ci` per avere build riproducibili.

### Ciclo di rilascio consigliato

1. Il lavoro entra nel ramo principale con commit convenzionali.
2. Uno strumento (o una persona) calcola la nuova versione e il changelog.
3. Si crea un **tag** `vMAJOR.MINOR.PATCH` sul commit di rilascio.
4. La CI costruisce e pubblica gli artefatti a partire dal tag.
5. Una correzione urgente su una versione vecchia si fa da un ramo di manutenzione (`release/1.x`) e produce un PATCH.

### Errori comuni

- Considerare «solo un fix» un cambiamento che altera un comportamento su cui altri contano: è un breaking change.
- Riusare un numero di versione già pubblicato: una versione pubblicata è **immutabile**.
- Saltare il changelog: la versione dice _quanto_ è cambiato, il changelog dice _cosa_.
- Rimuovere una funzione senza prima **deprecarla** in una MINOR con un avviso.
