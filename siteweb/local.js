// Avvio in locale: file di `public/` più il server di `src/app.js`, come su Vercel.
// `npm start` avvia e basta; `npm run dev` (o `pnpm site` dalla radice) apre anche il browser.
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import app from './src/app.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const port = Number(process.env.PORT) || 3000
const url = `http://localhost:${port}`

/** Apre l'indirizzo (sempre questo, fisso) nel browser predefinito; se non riesce lo dice e basta. */
function openBrowser() {
  const [command, args] =
    process.platform === 'win32'
      ? ['cmd', ['/c', 'start', '""', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]]
  const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true })
  child.on('error', () => console.log(`Non riesco ad aprire il browser: vai su ${url}`))
  child.unref()
}

express()
  .disable('x-powered-by')
  .use(express.static(path.join(here, 'public')))
  .use(app)
  .listen(port, (error) => {
    if (error) {
      console.error(
        error.code === 'EADDRINUSE'
          ? `La porta ${port} è già occupata: chiudi l'altro server o usa PORT=3001.`
          : error.message,
      )
      process.exit(1)
    }
    console.log(`Sito di Dev Hub su ${url}`)
    if (process.argv.includes('--open')) openBrowser()
  })
