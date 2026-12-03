# Dev Hub

App desktop (Windows 11) che riunisce in un'unica applicazione stime AI, progetti/sprint/task, calendario settimanale
e note adesive. Electron + React 19 + Tailwind v4 + TypeScript. Solo API Anthropic.

## Moduli

- **Dashboard**: KPI, task per settimana, ore tracciate, stimato vs reale, burndown dello sprint, distribuzioni per stato/priorità/scadenza/progetto.
- **Stime AI**: genera stime, task e sprint (anteprima modificabile), li affina con un prompt e li applica a un progetto.
- **Progetti e task**: progetti (priorità P1/P2/P3), sprint, task, sottotask, commenti, allegati anche sulle note (carosello immagini a schermo intero), cestino.
  Vista elenco e **Kanban**, **time tracking** (start/stop), **task ricorrenti**.
- **Calendario**: planner settimanale (call, meet, ferie, budget ore per progetto). Più progetti P1/P2/P3 a settimana, con un massimo per priorità (Impostazioni → Calendario) e budget P1/P2 condiviso; storico delle settimane passate in sola lettura, settimane future pianificabili. I task aperti diventano blocchi
  (priorità: Ferie/Permessi > Obbligatori/Meeting > Emergenza > P1 > P2 > P3 > Altro), con avviso di overflow,
  **«Proponi la settimana con AI»**, retrospettiva con ore per slot e PDF dei task completati, export/import .ics.
- **Note adesive**: note Markdown (con barra di formattazione) anche come post-it sul desktop; «In task» con riscrittura AI opzionale.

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
notes/<id>.json   calendar/<lunedì>.json   attachments/<taskId>/…   backups/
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
`Dev-Hub-Setup-<versione>.exe` (+ `.blockmap` e `latest.yml`). Si può rilanciare a mano da _Actions → Release → Run workflow_
indicando il tag.

L'app installata si aggiorna da sola leggendo `latest.yml` dall'ultima release (repo `moris88/dev-hub`, da tenere **pubblico**,
altrimenti serve un token; owner/repo si cambiano in `build.publish` del package.json).

```
git tag v0.2.0 && git push origin v0.2.0   # poi crea la release da quel tag su GitHub
```
