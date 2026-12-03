# Dev Hub

App desktop Windows (Electron + React 19 + Tailwind v4 + TypeScript strict, Jotai, Biome, Vitest, pnpm 11). UI in italiano, solo tema scuro, solo API Anthropic.

## Struttura

- `src/main` processo principale: `ipc/register.ts` (tutti gli handler), `services/` (storage, ai, backup, attachments, reminders, quick-capture, sticky-manager, docs, color-picker), `window.ts`, `tray.ts`.
- `src/preload/index.ts` espone `window.desktop` (contratto `DesktopApi` in `src/shared/ipc.ts`, canali in `IPC`). Nuova funzione = costante IPC + tipo `DesktopApi` + preload + handler.
- `src/renderer/src` UI: `modules/` (dashboard, estimator, work, planner, notes, tools, docs, quick, settings, trash), `components/`, `store/` (atoms Jotai, `DataSync.tsx` persiste, `work.ts` azioni sui task).
- `src/shared` codice puro condiviso (alias `@shared`) e testato: `types.ts`, `taskSlots.ts` (planner task→slot), `time.ts` (tracking/ricorrenze), `stats.ts`, `markdownEdit.ts`.
- `test/` vitest. `scripts/make-icon.py` genera l'icona. `.github/workflows/release.yml` builda e allega l'installer alle release.

## Regole

- Il renderer non vede mai la chiave API: le chiamate AI stanno in `services/ai.ts` (tool_use forzato con `callTool`); `PublicSettings` espone solo `hasKey`.
- Dati: JSON nella cartella scelta dall'utente (`services/storage.ts`), scritture atomiche, `readCollection` normalizza i campi nuovi. Un nuovo campo di `Task` va aggiunto a `newTask` e alla normalizzazione.
- Contagocce (`services/color-picker.ts` + `modules/tools/ColorPickerOverlay.tsx`, finestra `mode=picker`): non usa `EyeDropper` di Chromium, la cui lente si ferma ai bordi della finestra, ma una foto di ogni schermo (`desktopCapturer`) mostrata in finestre a tutto schermo; l'overlay può chiamare solo `shot`/`done` e il main verifica il mittente. Scelta voluta: non è live (video e animazioni restano fermi). Modifiche a main/preload richiedono il riavvio di `pnpm dev`.
- Il preload deve restare CommonJS (sandbox): non aggiungere `"type": "module"` al package.json.
- Il calendario deriva le assegnazioni task→slot al render (`planTasks`); `event.taskId` fissa un task e occupa tutto lo slot. Priorità da rispettare: Ferie/Permessi > Obbligatori/Meeting > Emergenza > P1 > P2 > P3 > Altro.
- Grafici: palette categorica scura, sempre con vista tabella (`components/charts.tsx`).
- Aggiornamenti: `services/updater.ts` (electron-updater, `build.publish` in package.json). Il riavvio per aggiornare usa `confirmQuit()` per saltare la conferma di uscita. Non funziona in dev (`app.isPackaged`).
- Non toccare le vecchie repo (AI-Project-Estimator, project-todolist, schedule-week-dev, sticky-notes).

- `docs/*.md` sono le guide del team per sviluppatori (COMMIT, ORGANIZE, TESTING, TOOLING scritte da Maurizio, più GIT e CICD), mostrati dalla sezione Documenti e inclusi nell'installer con `extraResources`. Non vi si descrive l'app: niente architettura o istruzioni di Dev Hub. Ordine alfabetico, titolo = primo `# …`; modificare con cura i file scritti a mano.
- Priorità P1/P2/P3 solo per settimana nel calendario, mai sul progetto. Campi nuovi: factory + normalizzazione in `storage.ts` + lettura difensiva nel renderer.

## Verifica

`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` (e `pnpm package` per l'installer). Non esiste un test visivo automatico: provare le modifiche UI con `pnpm dev`.
