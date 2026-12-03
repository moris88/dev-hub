
## [alta] Vulnerabilità high in `tar` tramite electron-builder

- **Tipo:** report/notice
- **Descrizione:** `pnpm audit` (2026-12-03) segnala 18 vulnerabilità `high` in `tar` < 8.0.2, dipendenza transitiva di `electron-builder` (solo devDependency, usata in fase di packaging, non inclusa nell'app). La correzione richiede `tar` 8 (major): nessun fix non-breaking disponibile. Valutare un aggiornamento di `electron-builder` che adotti `tar` 8, oppure un `pnpm.overrides` dopo aver verificato `pnpm package`.
