# Dev Hub

App desktop (Windows 11) che riunisce in un'unica applicazione stime AI, progetti/sprint/task, calendario settimanale
e note adesive. Electron + React 19 + Tailwind v4 + TypeScript. Solo API Anthropic.

## Moduli

- **Dashboard**: KPI, task per settimana, ore tracciate, stimato vs reale, burndown dello sprint, distribuzioni per stato/priorità/scadenza/progetto.
- **Stime AI**: genera stime, task e sprint (anteprima modificabile), li affina con un prompt e li applica a un progetto. Allegati .md/.pdf come contesto dei campi di testo, stima PDF precedente molto simile da cui l'AI parte e fa il merge delle ore, testing/buffer/richieste attivabili con una casella e percentuale di AI che riduce le ore di sviluppo.
- **Documenti**: articoli per sviluppatori (commit convenzionali, SemVer, Agile, workflow GitHub, testing, tooling di qualità…) letti dai file `.md` della cartella `docs/`, con ricerca e anteprima.
- **Strumenti**: utility per sviluppatori in locale: JSON, Base64, URL, JWT, timestamp, UUID/password, hash, schedulazioni AWS (cron/rate/at), regex, colori (con **contagocce a tutto schermo** per prelevare un colore da qualsiasi punto del desktop: cattura una foto degli schermi, clic = scegli, Esc/clic destro = annulla), stili maiuscole/minuscole, confronto testi.
- **Progetti e task**: progetti (con tag; la priorità si assegna nel Calendario), sprint, task, sottotask, commenti, allegati anche sulle note (carosello immagini a schermo intero), cestino.
  Vista elenco e **Kanban**, **time tracking** (start/stop), **task ricorrenti**.
- **Calendario**: planner settimanale (call, meet, ferie, budget ore per progetto). Scheda **Priorità progetti**: per ogni settimana scegli quali progetti (o task singoli, in P3) vanno in P1/P2/P3 e il budget di ore; un progetto non può stare in due priorità nella stessa settimana. Ferie, emergenze e meeting si inseriscono anche per settimane successive; storico delle settimane passate in sola lettura. I task aperti diventano blocchi
  (priorità: Ferie/Permessi > Obbligatori/Meeting > Emergenza > P1 > P2 > P3 > Altro), con avviso di overflow,
  **«Proponi la settimana con AI»**, retrospettiva con ore per slot e PDF dei task completati, export/import .ics.
- **Note adesive**: note Markdown (con barra di formattazione, allegati e scadenza con notifica) anche come post-it sul desktop; «In task» con riscrittura AI opzionale.

## Funzioni trasversali

- **Ricerca globale** `Ctrl+K`: task, progetti, note, stime, nomi degli allegati.
- **Cattura rapida** `Ctrl+Alt+N` (configurabile): mini finestra per annotare al volo una nota o un task.
- **Promemoria** nativi di Windows per scadenze dei task («Avvisami») e call; attivi finché l'app è in esecuzione (anche nell'area di notifica).
- **Aggiornamenti automatici** dalle release GitHub (electron-updater): controllo all'avvio e ogni 6 ore, download in background, riavvio su conferma. Solo nell'app installata.
- **Esporta / Importa ZIP** di tutti i dati (allegati inclusi) da Impostazioni.

## Dati

Tutto in JSON nella cartella scelta al primo avvio:

```
settings.json  projects.json  sprints.json  tasks.json  estimates.json
notes/<id>.json   calendar/<lunedì>.json   attachments/<id>/…   backups/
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

## Release

Il workflow `.github/workflows/release.yml` parte quando **pubblichi una release** su GitHub: usa il tag (es. `v0.2.0`)
come versione, esegue typecheck/lint/test, compila l'installer NSIS per Windows e allega alla release
`Dev-Hub-Setup-<versione>.exe` (+ `.blockmap` e `latest.yml`). Si può rilanciare a mano da *Actions → Release → Run workflow*
indicando il tag.

L'app installata si aggiorna da sola leggendo `latest.yml` dall'ultima release (repo `moris88/dev-hub`, da tenere **pubblico**,
altrimenti serve un token; owner/repo si cambiano in `build.publish` del package.json).

```
git tag v0.2.0 && git push origin v0.2.0   # poi crea la release da quel tag su GitHub
```
