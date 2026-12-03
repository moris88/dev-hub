## [alta] Vulnerabilità high in `tar` tramite electron-builder

- **Tipo:** report/notice
- **Descrizione:** `pnpm audit` (2026-12-03) segnala 18 vulnerabilità `high` in `tar` < 8.0.2, dipendenza transitiva di `electron-builder` (solo devDependency, usata in fase di packaging, non inclusa nell'app). La correzione richiede `tar` 8 (major): nessun fix non-breaking disponibile. Valutare un aggiornamento di `electron-builder` che adotti `tar` 8, oppure un `pnpm.overrides` dopo aver verificato `pnpm package`.

## [bassa] Countdown esclusi dal backup ZIP dei dati

- **Tipo:** bug
- **Descrizione:** `src/main/services/backup.ts` elenca le cartelle incluse nell'esportazione ZIP (es. `alarms`), ma non `timers`: i countdown salvati in `timers/<id>.json` non vengono esportati né reimportati. Fix proposto: aggiungere `{ dir: 'timers', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ }` come per `alarms`.
