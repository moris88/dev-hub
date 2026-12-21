# Come inserire l'AI in Dev Hub

Regola per ogni funzione che chiama un modello. Vale per tutto `src/main/services` e `src/shared`. Il motore è scelto dall'utente, non dalla singola funzione.

## Motore unico: API o Claude Code

- Il motore predefinito è scelto **solo** in Impostazioni → Intelligenza artificiale (`services/ai-engine-default.ts`, `defaultEngine()`, file `userData/ai-engine.json`).
- Valori: `api` (chiamata all'API Anthropic con la chiave) oppure `claude-code` (il `claude.exe` installato, senza chiave).
- Una funzione nuova **non** aggiunge interruttori, selettori o parametri `engine` nella sezione, nell'IPC o nel renderer. Il renderer può leggere il motore solo per mostrarlo (`lib/useAiEngine.ts`).

## Come chiamare il modello

1. **Output strutturato** (quasi sempre): definisci un tool con `name`, `description` e `input_schema` in `src/shared/<funzione>.ts`, poi chiama dal servizio:

   ```ts
   const { input } = await callToolWith(system, prompt, MY_TOOL, MAX_TOKENS, 'mia-feature')
   ```

   - `callToolWith` è in `services/ai-engine-call.ts`. Con `api` usa `callTool` (tool forzato); con `claude-code` lancia `claude.exe` in una cartella temporanea, con `--tools ""`, senza impostazioni del progetto e con `--json-schema` = `input_schema`.
   - Il parametro `feature` finisce nel consumo (`recordUsage`). Se manca si ricava dal nome del tool. Ogni chiamata deve registrare il consumo: non chiamare mai `client()` o l'SDK direttamente fuori da `services/ai.ts` e `ai-engine-call.ts`.
   - Il prompt di sistema personalizzato (Impostazioni → Intelligenza artificiale) viene già anteposto da `callToolWith` e da `callTool`: non duplicarlo.

2. **Testo libero** (chat, /compact, Planning): usa `textWith(feature, system, turns, maxTokens)`. Con Claude Code non c'è streaming e `truncated` è sempre falso.

3. **Mai** `callTool` o `client()` dentro un servizio nuovo: passa da `callToolWith`/`textWith`, altrimenti la funzione funziona solo con l'API e sparisce dal consumo.

## Dati prima dell'invio

- Testo libero dell'utente o di file: oscura con `createPrivacySession()` (`shared/email/redact.ts`), invia i segnaposto, ripristina nella risposta con `session.restore(...)`. Mostra il conteggio con `session.summary()` come fanno le altre sezioni.
- Repo Git: rifiuta se `GitRepo.aiBlocked`, escludi file riservati e segreti con `defaultExcludeReason`/`scanSecrets` (`shared/git-diff.ts`), come in `services/git-ai.ts`.
- Mai mandare credenziali, chiavi, `.env` o file esclusi: il controllo va nel servizio, non solo nell'interfaccia.

## Risposta

- Il risultato del tool va letto solo con un parser puro in `shared/` che scarta i campi malformati (`parseSlideDeck`, `parseSlideReview` come modello). Se la risposta non è utilizzabile, lancia un errore in italiano: non passare un `undefined` alla UI.
- Il modello **non scrive nulla**: il servizio restituisce una proposta, il renderer la mostra (diff o anteprima) e salva solo dopo il comando dell'utente («Applica», «Salva»).

## Renderer

- Le chiamate AI passano dall'IPC verso un servizio del main. La chiave API non arriva mai al renderer.
- Il pulsante AI resta attivo anche senza chiave se il motore è `claude-code`: non disabilitarlo solo per la chiave.
- Gli errori del motore si mostrano con `useToast` (`cleanError`), non con un `alert`.

## Test e mock

- Un test di servizio che simula l'AI mocka `ai-engine-call` (o `ai-engine-default`), non Electron: il consumo non deve caricare `app-config` nei test.
- Gli smoke test del renderer devono avere `ai.engine` nei mock (come già fatto per Git).
- Il parser puro si testa in `test/`; la chiamata reale all'API o a Claude Code non si testa automaticamente: va provata a mano con entrambi i motori.

## Checklist per una funzione AI nuova

- [ ] Tool e parser puri in `src/shared/`, con test.
- [ ] Servizio in `src/main/services/` che usa `callToolWith` o `textWith` e un nome di `feature`.
- [ ] Oscuramento dei dati e rifiuto per repo `aiBlocked` dove serve.
- [ ] Nessun selettore di motore nella UI; nessuna chiave nel renderer.
- [ ] Output proposto, mai salvato da solo.
- [ ] Mock dei test aggiornati; prova a mano con «API» e con «Claude Code».
