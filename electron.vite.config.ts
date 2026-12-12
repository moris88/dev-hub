import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

// Alias comuni: il codice condiviso si importa sempre come @shared/...
const shared = resolve('src/shared')

// In sviluppo rimuove la CSP da index.html: il preamble di React Refresh è uno script inline
// che la CSP bloccherebbe, e il dev server usa WebSocket per l'HMR. In produzione la CSP resta.
const devWithoutCsp = {
  name: 'dev-without-csp',
  apply: 'serve' as const,
  transformIndexHtml: (html: string) =>
    html.replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/, ''),
}

// Momento della build (in sviluppo, dell'avvio): è la data mostrata in Impostazioni → Generale.
const buildDate = JSON.stringify(new Date().toISOString())

export default defineConfig({
  // build.externalizeDeps è attivo di default per main e preload
  main: {
    resolve: { alias: { '@shared': shared } },
    define: { __BUILD_DATE__: buildDate },
    build: {
      rollupOptions: {
        // Gli import dinamici nel main servono a non caricare Electron nei test (vitest non usa il bundle):
        // che nel bundle non creino un chunk a parte è previsto, quindi l'avviso si ignora.
        onLog(level, log, handler) {
          if (log.code === 'INEFFECTIVE_DYNAMIC_IMPORT') return
          handler(level, log)
        },
      },
    },
  },
  preload: {
    resolve: { alias: { '@shared': shared } },
  },
  renderer: {
    root: 'src/renderer',
    plugins: [react(), tailwindcss(), devWithoutCsp],
    // Secondo entry: la SPA servita ai dispositivi dell'Accesso remoto (services/remote-server.ts).
    build: {
      rollupOptions: {
        input: { index: resolve('src/renderer/index.html'), remote: resolve('src/renderer/remote.html') },
      },
    },
    resolve: {
      alias: {
        '@shared': shared,
        '@renderer': resolve('src/renderer/src'),
      },
    },
  },
})
