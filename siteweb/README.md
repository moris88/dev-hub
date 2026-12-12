# Sito di Dev Hub

Pagina di presentazione dell'app con un piccolo server **Express**. È separata dall'app desktop:
è un progetto Node a sé, con le sue dipendenze (`package.json` e `package-lock.json`, gestiti con npm).

```
siteweb/
  public/        pagina statica: index.html, style.css, script.js, theme.js, assets/…
  src/app.js     server Express (esporta l'app: su Vercel diventa una funzione)
  src/release.js logica pura sull'ultima release di GitHub (testata in test/site-release.test.ts)
  local.js       avvio in locale
```

## In locale

Dalla radice della repo:

```bash
pnpm site
```

installa le dipendenze del sito, avvia il server su http://localhost:3000 e apre il browser.
Dalla cartella `siteweb` si può usare `npm run dev` (con browser) o `npm start` (senza).
Un'altra porta: `PORT=3001 npm start`.

## Cosa fa il server

- `GET /api/release`: versione, pagina e file dell'ultima release di `moris88/dev-hub` (Windows, AppImage,
  .deb). La risposta di GitHub resta in memoria 10 minuti e la CDN di Vercel la tiene in cache, così non si
  supera il limite di GitHub (60 chiamate l'ora senza token). Si accettano solo file delle release della repo.
- `GET /download/windows`, `/download/linux-appimage`, `/download/linux-deb`: rimandano al file dell'ultima
  release o, se manca o GitHub non risponde, alla pagina della release.
- Ogni altro indirizzo che non è un file di `public/`: pagina 404.

Nell'HTML il pulsante «Scarica» punta alla pagina delle release; `script.js` lo cambia in `/download/windows`
e scrive versione e dimensione solo se `/api/release` risponde. La pagina funziona anche senza server.

## Pubblicazione su Vercel

Vercel riconosce da solo un'app Express (`src/app.js` con `export default app`):

1. Nel progetto Vercel: _Settings → Build and Deployment → Root Directory_ = `siteweb`.
2. Framework: lascia il rilevamento automatico (Express). Install e build predefiniti (`npm install`).
3. Pubblica. I file di `public/` li serve la CDN; il resto passa da `src/app.js`.

Finché la Root Directory resta la radice, il `vercel.json` della radice pubblica solo `siteweb/public`
(sito statico: il pulsante porta alla pagina delle release). `.vercelignore`, nella radice, tiene fuori l'app.

## Motori di ricerca

L'indirizzo pubblico è `https://devhub.mauriziotolomeo.it`. È scritto in `public/index.html` (canonical,
Open Graph, dati strutturati), `public/robots.txt` e `public/sitemap.xml`: se cambia, va aggiornato in tutti
e tre. L'anteprima per i social è `public/assets/og.png` (1200×630).

## Contenuti

- Testi: `public/index.html` (l'app legge anche da qui «Novità e versioni»).
- Tema chiaro, scuro o di sistema: `public/theme.js` (la scelta resta nel browser); colori in cima a `public/style.css`.
- Versioni: sezione «Novità e versioni» in `public/index.html`, da aggiornare a ogni nuovo tag.
- Ricerca (`Ctrl+K`): in `public/script.js`, legge i testi direttamente dalla pagina.
- Anteprime delle sezioni: niente immagini. Ogni scheda di «Le sezioni dell’app» mostra la vista vera
  dell'app ricostruita in HTML e CSS con dati inventati (`<div class="mock" role="img" aria-label="…">`, classi
  `m-*` in `public/style.css`). Devono restare fedeli all'app, senza schermate inventate: stessi titoli e testi
  di `PageHeader`, pulsanti, schede, colonne e colori delle viste in `src/renderer/src/modules` e di
  `components/ui.tsx` (angoli vivi, scala slate, primario per le azioni; priorità, post-it, slot del calendario e
  serie dei grafici con i valori fissi dell'app, variabili `--prio-*`, `--note-*`, `--ev-*`, `--s-*`). Voci e
  ordine della barra laterale seguono `NAV` di `src/renderer/src/lib/nav.ts`. L'anteprima cresce col contenuto
  (niente tagli); su schermi stretti le colonne laterali si nascondono e kanban, diff e codice scorrono di lato.
  I testi descrittivi stanno fuori dalla finestra, in `.panel-texts` (`id="text-<sezione>"`, mostrati da
  `select()` in `script.js`, letti anche dalla ricerca). Una sezione nuova dell'app va aggiunta anche qui.
- Download: tre pulsanti (`data-download="windows|linux-appimage|linux-deb"`); `script.js` rende principale
  quello del sistema di chi visita e li fa passare da `/download/…` se il file c'è nell'ultima release.
- «Novità e versioni» ha un'altezza massima e scorre dentro il riquadro (`.releases`); l'app legge l'elenco con
  `parseReleases`, che accetta attributi in più su `<ol class="releases">`.
