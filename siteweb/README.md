# Sito di Dev Hub

Pagina di presentazione dell'app in HTML, CSS e JavaScript puro: niente dipendenze e niente build.
È separata dall'app desktop.

## In locale

Apri `index.html` nel browser.

## Pubblicazione su Vercel

1. _Add New → Project_ e importa `moris88/dev-hub`.
2. Lascia **Root Directory** sulla radice della repo e non impostare altro: ci pensa `vercel.json`
   (nella radice), che salta installazione e build e pubblica la cartella `siteweb`.
3. Premi _Deploy_.

`.vercelignore`, sempre nella radice, tiene l'app desktop fuori dal deploy.

## Motori di ricerca

L'indirizzo pubblico è `https://devhub.mauriziotolomeo.it`. È scritto in `index.html` (canonical, Open
Graph, dati strutturati), `robots.txt` e `sitemap.xml`: se cambia, va aggiornato in tutti e tre.
L'anteprima per i social è `assets/og.png` (1200×630).

## Come funziona il download

Il pulsante chiede a GitHub l'ultima release di `moris88/dev-hub` e punta al suo installer `.exe`.
Se GitHub non risponde, porta alla pagina dell'ultima release.

## Contenuti

- Testi: `index.html`.
- Tema chiaro, scuro o di sistema: `theme.js` (la scelta resta nel browser); colori in cima a `style.css`.
- Versioni: sezione «Novità e versioni» in `index.html`, da aggiornare a ogni nuovo tag.
- Ricerca (`Ctrl+K`): in `script.js`, legge i testi direttamente dalla pagina.
- Schermate: `screenshots/` per il tema scuro e `screenshots/light/` per quello chiaro, con gli stessi
  nomi. Dopo averle aggiunte esegui dalla radice `python scripts/fit-screenshots.py` (richiede Pillow):
  le porta a 1680×960, la forma del riquadro.
