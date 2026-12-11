// Guida alla creazione dei file di Claude Code: cos'è, quando si carica, come si scrive, un esempio.
import type { ClaudeKind } from './git-claude'

export interface ClaudeGuideEntry {
  what: string
  when: string
  steps: string[]
  example: string
  tips: string[]
}

export const CLAUDE_GUIDE: Partial<Record<ClaudeKind, ClaudeGuideEntry>> = {
  'claude-md': {
    what: 'Le istruzioni che Claude legge all’inizio di ogni sessione: come si lavora in questo progetto.',
    when: 'Sempre, in ogni conversazione. Quello generale vale per tutte le repo, quello della repo si aggiunge.',
    steps: [
      'Una riga sul progetto: cosa fa e con quale stack.',
      'I comandi: installare, avviare, test, lint, build.',
      'La struttura delle cartelle principali.',
      'Le convenzioni: stile, nomi, lingua, commit.',
      'Le regole da non violare mai (segreti, file da non toccare).',
    ],
    example: `# Progetto\n\nApp React + TypeScript, pnpm.\n\n## Comandi\n- \`pnpm dev\` avvia\n- \`pnpm test\` test\n\n## Regole\n- Niente \`any\`.\n- Commit in Conventional Commits.`,
    tips: [
      'Breve e concreto: ogni riga occupa contesto in ogni sessione.',
      'Elenchi puntati invece di paragrafi.',
      'Le procedure lunghe vanno in una skill, non qui.',
    ],
  },
  settings: {
    what: 'Permessi, hook e variabili d’ambiente condivisi con chi lavora sulla repo.',
    when: 'All’avvio di Claude Code in questa cartella. Va nel repository.',
    steps: [
      'Scegli la modalità predefinita.',
      'Consenti i comandi di sola lettura e di verifica (test, lint, build).',
      'Metti in «Chiedi» commit, push e installazioni.',
      'Vieta segreti, cancellazioni e deploy.',
      'Facoltativo: il formattatore dopo ogni modifica.',
    ],
    example: `{\n  "permissions": {\n    "allow": ["Bash(pnpm test *)"],\n    "ask": ["Bash(git push *)"],\n    "deny": ["Read(./.env)"]\n  }\n}`,
    tips: [
      'Mai segreti qui: il file si committa.',
      'Regole precise sono meglio di «Bash» intero.',
      'Vieta vince sempre su Consenti.',
    ],
  },
  'settings-local': {
    what: 'Le tue impostazioni personali per questa repo, non condivise.',
    when: 'All’avvio, sopra a settings.json. Non va committato (git lo ignora).',
    steps: ['Aggiungi i permessi che vuoi solo tu.', 'Metti qui eventuali variabili personali.'],
    example: `{\n  "permissions": {\n    "allow": ["Bash(docker compose *)"]\n  }\n}`,
    tips: [
      'Prevale su settings.json a parità di regola.',
      'Adatto a preferenze e percorsi della tua macchina.',
    ],
  },
  mcp: {
    what: 'I server MCP del progetto: strumenti esterni (GitHub, browser, database, documentazione…) che Claude può usare.',
    when: 'All’avvio di Claude Code nella repo. La prima volta Claude chiede se fidarsi dei server del file. Va nel repository.',
    steps: [
      'Aggiungi un server pronto oppure uno vuoto.',
      'Locale (stdio): comando e argomenti, es. npx -y pacchetto.',
      'Remoto (HTTP): l’indirizzo del servizio.',
      // biome-ignore lint/suspicious/noTemplateCurlyInString: ${VARIABILE} è la sintassi letterale di Claude Code
      'Token e password come ${VARIABILE}: il valore vero sta nelle variabili del tuo sistema.',
      'Salva, poi in Claude Code usa /mcp per controllare la connessione.',
    ],
    example: `{\n  "mcpServers": {\n    "playwright": {\n      "type": "stdio",\n      "command": "npx",\n      "args": ["-y", "@playwright/mcp@latest"]\n    }\n  }\n}`,
    tips: [
      'Mai segreti in chiaro: il file si committa.',
      'Pochi server: ognuno aggiunge strumenti e occupa contesto.',
      'I server per tutte le repo si aggiungono con «claude mcp add --scope user».',
    ],
  },
  skill: {
    what: 'Una procedura che Claude carica solo quando serve (es. «crea una release», «aggiungi una pagina»).',
    when: 'Claude legge sempre nome e descrizione; il resto solo quando la richiesta corrisponde, o con /nome.',
    steps: [
      'Frontmatter con name e description: la descrizione decide quando si attiva.',
      'Scrivi i passi in ordine, all’imperativo.',
      'Indica file, comandi e controlli finali.',
    ],
    example: `---\nname: release\ndescription: Prepara una release: changelog, versione e tag. Usala quando chiedo di rilasciare.\n---\n\n1. Leggi i commit dall'ultimo tag.\n2. Aggiorna CHANGELOG.md.\n3. Proponi il tag e aspetta conferma.`,
    tips: [
      'La descrizione dice COSA fa e QUANDO usarla.',
      'Una skill, un compito.',
      'Si possono aggiungere file accanto a SKILL.md.',
    ],
  },
  rule: {
    what: 'Istruzioni su un tema, anche limitate a certi file (es. regole per i test o per le API).',
    when: 'Con paths nel frontmatter, solo quando Claude lavora su quei file; senza, sempre.',
    steps: ['Facoltativo: paths con i glob dei file interessati.', 'Elenca le regole del tema, brevi.'],
    example: `---\npaths:\n  - "src/**/*.test.ts"\n---\n\n- Usa vitest, mai jest.\n- Un describe per file.`,
    tips: ['Utile per non appesantire CLAUDE.md.', 'Un tema per file.'],
  },
  agent: {
    what: 'Un assistente specializzato con istruzioni e strumenti propri (es. revisore, tester).',
    when: 'Quando Claude delega un compito che corrisponde alla descrizione, o se lo chiedi per nome.',
    steps: [
      'Frontmatter: name, description, e se vuoi tools e model.',
      'Descrivi il ruolo e come deve lavorare.',
      'Indica il formato del risultato.',
    ],
    example: `---\nname: reviewer\ndescription: Revisiona il diff corrente. Usalo dopo una modifica.\ntools: Read, Grep, Glob\n---\n\nSei un revisore. Cerca bug e rischi, rispondi con un elenco per gravità.`,
    tips: [
      'Limita tools al minimo necessario.',
      'Lavora in un contesto separato: dagli tutto ciò che gli serve.',
    ],
  },
  command: {
    what: 'Un comando con la barra (/nome) che inserisce un prompt pronto.',
    when: 'Solo quando lo scrivi tu.',
    steps: [
      'Facoltativo: description e argument-hint nel frontmatter.',
      'Scrivi il prompt; $ARGUMENTS è il testo dopo il comando.',
    ],
    example: `---\ndescription: Spiega un file\nargument-hint: <percorso>\n---\n\nSpiega cosa fa $ARGUMENTS, in italiano e in breve.`,
    tips: ['Per procedure che Claude deve scegliere da solo usa una skill.'],
  },
}
