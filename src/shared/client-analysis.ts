import type { Scope } from './types'

/** Questionario «Analisi con il cliente» (sezione Stime): solo scelte, testo libero facoltativo. */

export interface AnalysisOption {
  id: string
  label: string
}

export interface AnalysisQuestion {
  id: string
  label: string
  /** Spiegazione da leggere durante la call. */
  hint: string
  /** single = una sola voce, multi = più voci. */
  kind: 'single' | 'multi'
  options: AnalysisOption[]
  /** Domanda mostrata solo se un'altra ha una certa risposta. */
  when?: { question: string; anyOf: string[] }
}

export interface AnalysisStep {
  id: string
  title: string
  description: string
  questions: AnalysisQuestion[]
}

/** Risposte: id domanda → id delle voci scelte. «unknown» = da chiarire. */
export type AnalysisAnswers = Record<string, string[]>

export const UNKNOWN = 'unknown'

const o = (id: string, label: string): AnalysisOption => ({ id, label })
const FRONTEND = { question: 'layer', anyOf: ['frontend', 'fullstack'] }
const BACKEND = { question: 'layer', anyOf: ['backend', 'fullstack', 'script'] }
const INTEGRATED = {
  question: 'kind',
  anyOf: ['integration', 'sync', 'migration'],
}

export const ANALYSIS_STEPS: AnalysisStep[] = [
  {
    id: 'context',
    title: 'Contesto',
    description:
      'Inquadra la richiesta: che tipo di lavoro è, se si parte da zero e quali sistemi sono coinvolti. Da qui dipendono le domande dei passi successivi.',
    questions: [
      {
        id: 'kind',
        label: 'Cosa chiede il cliente?',
        hint: "Il tipo di richiesta. Puoi scegliere più voci se il progetto ne combina diverse (es. integrazione + report). Le voci di integrazione, sincronizzazione e migrazione attivano il passo «Integrazione»; quella sull'AI apre una domanda di dettaglio.",
        kind: 'multi',
        options: [
          o('integration', 'Integrazione tra sistemi'),
          o('sync', 'Sincronizzazione dati'),
          o('migration', 'Migrazione dati una tantum'),
          o('app', 'Applicazione / gestionale'),
          o('widget', 'Widget dentro una piattaforma'),
          o('automation', 'Automazione di processi / workflow'),
          o('ai', 'Funzionalità AI / prompt engineering'),
          o('ui-change', 'Modifica di interfacce esistenti'),
          o('report', 'Report / dashboard'),
          o('fix', 'Modifica o correzione di qualcosa che esiste'),
        ],
      },
      {
        id: 'project',
        label: 'Il progetto è',
        hint: "Un sistema esistente richiede tempo per studiare codice, configurazioni e vincoli già presenti: va considerato nella stima. Chiedi se c'è documentazione e chi l'ha sviluppato.",
        kind: 'single',
        options: [o('new', 'Nuovo'), o('existing', 'Su codice o sistema esistente')],
      },
      {
        id: 'systems',
        label: 'Sistemi coinvolti',
        hint: 'Tutti i software che si scambiano dati o vanno toccati. Per ognuno è utile sapere la versione, se è in cloud o installato e se esiste un ambiente di test.',
        kind: 'multi',
        options: [
          o('crm', 'CRM'),
          o('helpdesk', 'Helpdesk / ticketing'),
          o('marketing', 'Marketing / newsletter'),
          o('saas', 'Altro servizio SaaS'),
          o('erp', 'ERP / gestionale'),
          o('ecommerce', 'E-commerce'),
          o('accounting', 'Contabilità / fatturazione'),
          o('custom', 'Software proprietario del cliente'),
          o('files', 'File (Excel, CSV, FTP, SFTP)'),
          o('email', 'Email'),
        ],
      },
    ],
  },
  {
    id: 'type',
    title: 'Tipo di sviluppo',
    description:
      "Capisci dove si concentra lo sviluppo (frontend, backend, script), se serve un'interfaccia e dove verrà eseguito il software.",
    questions: [
      {
        id: 'layer',
        label: 'Ambito del progetto',
        hint: "Frontend = ciò che l'utente vede e usa. Backend = logica, dati e integrazioni lato server. Full-stack = entrambi. Script / serverless = funzioni piccole e isolate che girano su evento o a orario. Dalla scelta dipendono i passi «Frontend» e «Backend».",
        kind: 'single',
        options: [
          o('frontend', 'Frontend'),
          o('backend', 'Backend'),
          o('fullstack', 'Full-stack (frontend + backend)'),
          o('script', 'Script / funzione serverless'),
        ],
      },
      {
        id: 'ui',
        label: "Serve un'interfaccia grafica?",
        hint: 'Se gli utenti devono vedere o fare qualcosa. Un widget vive dentro una piattaforma esistente, una web app è separata; il pannello serve solo a configurare. Log ed email coprono i casi senza vera interfaccia.',
        kind: 'single',
        options: [
          o('none', 'No'),
          o('embedded', 'Sì, dentro la piattaforma (widget)'),
          o('web', 'Sì, web app separata'),
          o('admin', 'Solo pannello di configurazione'),
          o('logs', 'Solo log / registro attività consultabile'),
          o('email', 'No, solo esiti e report via email'),
        ],
      },
      {
        id: 'users',
        label: 'Chi la usa',
        hint: "Chi userà l'interfaccia. Clienti finali significano più attenzione a usabilità, accessibilità, sicurezza e assistenza; operatori interni tollerano interfacce più essenziali.",
        kind: 'multi',
        when: { question: 'ui', anyOf: ['embedded', 'web', 'admin'] },
        options: [
          o('internal', 'Operatori interni'),
          o('customers', 'Clienti finali'),
          o('admins', 'Amministratori'),
        ],
      },
      {
        id: 'aiUse',
        label: "Cosa deve fare l'AI",
        hint: "Cosa deve fare concretamente l'AI. Chiedi esempi reali di input e output attesi, il volume di richieste e se i dati possono uscire dall'azienda (privacy, provider ammessi).",
        kind: 'multi',
        when: { question: 'kind', anyOf: ['ai'] },
        options: [
          o('chat', 'Chatbot / assistente'),
          o('extract', 'Estrazione dati da testi o documenti'),
          o('classify', 'Classificazione / smistamento'),
          o('generate', 'Generazione o riscrittura testi'),
          o('summary', 'Riassunti'),
          o('rag', 'Risposte sui documenti aziendali (RAG)'),
          o('prompts', 'Scrittura e ottimizzazione dei prompt'),
        ],
      },
      {
        id: 'hosting',
        label: 'Dove gira',
        hint: "Dove viene eseguito il software. Influisce su rilascio, costi ricorrenti, accessi e manutenzione. Chiedi chi gestisce l'infrastruttura e chi dà gli accessi.",
        kind: 'single',
        options: [
          o('platform', 'Nella piattaforma (script o app integrata)'),
          o('cloud', 'Cloud (serverless, container)'),
          o('client-server', 'Server del cliente'),
          o('company-server', 'Server aziendale'),
          o('desktop', 'In locale / desktop'),
        ],
      },
    ],
  },
  {
    id: 'frontend',
    title: 'Frontend',
    description:
      "Dettagli dell'interfaccia: tecnologia, quante schermate, design, dispositivi e funzioni che pesano sulla stima. Compare per progetti Frontend e Full-stack.",
    questions: [
      {
        id: 'feTech',
        label: 'Tecnologia',
        hint: "Il framework da usare o già in uso. Dentro una piattaforma (Zoho, Freshworks, Zendesk) l'SDK impone vincoli su librerie, dimensioni e accesso ai dati. «Da decidere» va chiarito prima di stimare.",
        kind: 'single',
        when: FRONTEND,
        options: [
          o('react', 'React'),
          o('next', 'Next.js'),
          o('vue', 'Vue'),
          o('angular', 'Angular'),
          o('vanilla', 'HTML / JavaScript senza framework'),
          o('platform-sdk', 'SDK della piattaforma (Zoho, Freshworks, Zendesk…)'),
          o('tbd', 'Da decidere'),
        ],
      },
      {
        id: 'feScreens',
        label: 'Quante schermate',
        hint: 'Il numero di pagine o viste diverse (non le varianti di una stessa vista). È il primo fattore della stima del frontend: chiedi un elenco anche approssimativo.',
        kind: 'single',
        when: FRONTEND,
        options: [o('xs', '1–3'), o('s', '4–10'), o('m', '11–25'), o('l', 'Più di 25')],
      },
      {
        id: 'feDesign',
        label: 'Design',
        hint: 'Se esiste già la grafica. Con un Figma o un design system si sviluppa e basta; da progettare servono tempo di UX/UI e giri di approvazione con il cliente.',
        kind: 'single',
        when: FRONTEND,
        options: [
          o('figma', 'Mockup pronti (Figma o simili)'),
          o('design-system', 'Design system / stile esistente da seguire'),
          o('to-design', 'Da progettare noi'),
          o('none', 'Nessun requisito grafico (interfaccia essenziale)'),
        ],
      },
      {
        id: 'feDevices',
        label: 'Dispositivi',
        hint: 'Su cosa deve funzionare. Ogni formato in più (tablet, smartphone) richiede layout responsive e test dedicati.',
        kind: 'multi',
        when: FRONTEND,
        options: [o('desktop', 'Desktop'), o('tablet', 'Tablet'), o('mobile', 'Smartphone')],
      },
      {
        id: 'feFeatures',
        label: "Funzioni dell'interfaccia",
        hint: 'Componenti che pesano più di una semplice pagina: chiedi esempi concreti per ognuno. Tabelle con filtri, grafici, upload ed editor richiedono ciascuno lavoro e test dedicati.',
        kind: 'multi',
        when: FRONTEND,
        options: [
          o('forms', 'Form complessi con validazione'),
          o('tables', 'Tabelle con filtri, ordinamento e paginazione'),
          o('charts', 'Grafici / dashboard'),
          o('upload', 'Caricamento file'),
          o('dnd', 'Trascinamento (drag and drop)'),
          o('editor', 'Editor di testo ricco'),
          o('search', 'Ricerca avanzata'),
          o('maps', 'Mappe'),
          o('export', 'Stampa / esportazione PDF o Excel'),
          o('realtime', 'Aggiornamenti in tempo reale'),
        ],
      },
      {
        id: 'feAccess',
        label: 'Accesso utenti',
        hint: "Come entrano gli utenti. Dentro una piattaforma di solito l'accesso è già gestito; login, ruoli e SSO aggiungono schermate, controlli e test.",
        kind: 'single',
        when: FRONTEND,
        options: [
          o('inherited', 'Gestito dalla piattaforma / nessun login'),
          o('login', 'Login con utente e password'),
          o('roles', 'Login con ruoli e permessi'),
          o('sso', 'Single sign-on (Google, Microsoft…)'),
        ],
      },
      {
        id: 'feData',
        label: 'Interazione con i dati',
        hint: "Cosa fa l'utente con i dati: solo consultare è il caso più semplice; modificare richiede validazioni e gestione degli errori; il lavoro offline richiede sincronizzazione.",
        kind: 'multi',
        when: FRONTEND,
        options: [
          o('read', 'Solo consultazione'),
          o('crud', 'Inserimento e modifica'),
          o('bulk', 'Operazioni massive (selezione multipla)'),
          o('offline', 'Lavoro offline'),
        ],
      },
      {
        id: 'feLanguages',
        label: 'Lingue',
        hint: "Un'interfaccia multilingua richiede testi esterni al codice, traduzioni e formati di date e numeri per ogni lingua.",
        kind: 'single',
        when: FRONTEND,
        options: [o('it', 'Solo italiano'), o('multi', 'Più lingue')],
      },
      {
        id: 'feA11y',
        label: 'Accessibilità',
        hint: 'Requisiti di accessibilità (WCAG): obbligatori per la pubblica amministrazione e spesso per i siti rivolti al pubblico. Aumentano lavoro e test.',
        kind: 'single',
        when: FRONTEND,
        options: [o('none', 'Nessun requisito specifico'), o('wcag', 'WCAG 2.1 AA (o superiore)')],
      },
    ],
  },
  {
    id: 'backend',
    title: 'Backend',
    description:
      'Dettagli della parte server: linguaggio, architettura, complessità della logica ed elaborazioni. Compare per progetti Backend, Full-stack e Script.',
    questions: [
      {
        id: 'beLang',
        label: 'Linguaggio / piattaforma',
        hint: 'Il linguaggio da usare o già in uso. Gli script delle piattaforme (es. Deluge) hanno limiti di tempo, chiamate e librerie da considerare.',
        kind: 'single',
        when: BACKEND,
        options: [
          o('node', 'Node.js / TypeScript'),
          o('python', 'Python'),
          o('php', 'PHP'),
          o('java', 'Java'),
          o('dotnet', '.NET'),
          o('platform-script', 'Script della piattaforma (Deluge, funzioni serverless…)'),
          o('tbd', 'Da decidere'),
        ],
      },
      {
        id: 'beArch',
        label: 'Architettura',
        hint: 'Come è organizzato il servizio. Funzioni serverless e job schedulati sono rapidi da avviare; un servizio sempre attivo o più servizi richiedono infrastruttura, rilascio e monitoraggio.',
        kind: 'multi',
        when: BACKEND,
        options: [
          o('serverless', 'Funzioni serverless (es. AWS Lambda)'),
          o('jobs', 'Job schedulati / batch'),
          o('service', 'Servizio / API sempre attivo'),
          o('microservices', 'Più servizi separati'),
          o('queue', 'Code di messaggi / eventi'),
        ],
      },
      {
        id: 'beLogic',
        label: 'Logica di business',
        hint: 'Quanto è complessa la logica: regole con molte eccezioni, calcoli e flussi a stati richiedono analisi dettagliata con il cliente e molti casi di test.',
        kind: 'single',
        when: BACKEND,
        options: [
          o('simple', 'Semplice (lettura e scrittura dati)'),
          o('rules', 'Regole di business con eccezioni'),
          o('workflow', 'Flussi con stati e approvazioni'),
          o('calc', 'Calcoli o elaborazioni complesse'),
        ],
      },
      {
        id: 'beOutputs',
        label: 'Elaborazioni da produrre',
        hint: 'Cosa deve generare o inviare il backend oltre ai dati: documenti, email, file. Ogni formato ha template, casi limite e test propri.',
        kind: 'multi',
        when: BACKEND,
        options: [
          o('pdf', 'Documenti PDF'),
          o('excel', 'File Excel / CSV'),
          o('email', 'Email automatiche'),
          o('files', 'Elaborazione di file caricati'),
          o('notifications', 'Notifiche (chat, push, SMS)'),
        ],
      },
    ],
  },
  {
    id: 'integration',
    title: 'Integrazione',
    description:
      'Definisci come si muovono i dati tra i sistemi: in che direzione, cosa avvia il passaggio, con che frequenza e in che quantità. Compare solo per integrazioni, sincronizzazioni e migrazioni.',
    questions: [
      {
        id: 'direction',
        label: 'Direzione dei dati',
        hint: "Monodirezionale: i dati vanno da A a B. Bidirezionale: ogni sistema aggiorna l'altro, con il rischio di cicli e conflitti; richiede molto più lavoro e test.",
        kind: 'single',
        when: INTEGRATED,
        options: [o('one-way', 'Monodirezionale (A → B)'), o('two-way', 'Bidirezionale (A ↔ B)')],
      },
      {
        id: 'trigger',
        label: 'Cosa avvia il passaggio',
        hint: 'Webhook: il sistema sorgente avvisa appena succede qualcosa (tempo reale, se lo supporta). Polling: si controlla periodicamente se ci sono novità. Batch: elaborazione a orari fissi. Manuale: lo avvia un utente.',
        kind: 'multi',
        when: INTEGRATED,
        options: [
          o('webhook', 'Webhook (evento in tempo reale)'),
          o('polling', 'Polling (controllo periodico)'),
          o('schedule', 'Batch schedulato'),
          o('manual', 'Pulsante / azione manuale'),
          o('once', 'Una volta sola'),
        ],
      },
      {
        id: 'frequency',
        label: 'Ogni quanto',
        hint: 'Ogni quanto parte il controllo o il batch. Frequenze alte aumentano chiamate API, costi e rischio di superare i limiti del servizio.',
        kind: 'single',
        when: { question: 'trigger', anyOf: ['polling', 'schedule'] },
        options: [
          o('minutes', 'Pochi minuti'),
          o('hourly', 'Ogni ora'),
          o('daily', 'Una volta al giorno'),
          o('weekly', 'Settimanale'),
        ],
      },
      {
        id: 'volume',
        label: 'Volume di record',
        hint: 'Quanti record passano ogni giorno. Volumi alti richiedono paginazione, elaborazione a blocchi, code e attenzione ai limiti di chiamate (rate limit).',
        kind: 'single',
        when: INTEGRATED,
        options: [o('low', '< 1.000 al giorno'), o('mid', '1.000 – 50.000'), o('high', '> 50.000')],
      },
      {
        id: 'conflicts',
        label: 'Se lo stesso dato cambia da entrambe le parti',
        hint: 'Regola da applicare quando lo stesso record viene modificato in entrambi i sistemi prima della sincronizzazione. Va decisa con il cliente prima di sviluppare.',
        kind: 'single',
        when: { question: 'direction', anyOf: ['two-way'] },
        options: [
          o('last', "Vince l'ultima modifica"),
          o('master', 'Vince un sistema master'),
          o('manual', 'Va segnalato'),
        ],
      },
    ],
  },
  {
    id: 'data',
    title: 'API e dati',
    description:
      "Chiarisci come si accede ai dati (API, autenticazione), dove vengono salvati e quali informazioni vanno mappate da un sistema all'altro.",
    questions: [
      {
        id: 'api',
        label: 'API',
        hint: "Come si comunica con i sistemi. REST e SOAP possono convivere. Se un sistema non ha API serve un'alternativa (file, database, sviluppo di un'API); se gli altri devono chiamare noi, va esposto un endpoint.",
        kind: 'multi',
        options: [
          o('rest', 'API REST'),
          o('soap', 'API SOAP (webservice)'),
          o('graphql', 'GraphQL'),
          o('none', 'Nessuna API: da creare'),
          o('expose', 'Dobbiamo esporre noi un endpoint'),
        ],
      },
      {
        id: 'auth',
        label: 'Autenticazione',
        hint: 'Come ci si autentica sulle API. OAuth richiede la gestione dei token e il rinnovo; la restrizione per IP richiede un indirizzo fisso da comunicare al fornitore. Chiedi chi fornisce le credenziali e per quali ambienti.',
        kind: 'single',
        options: [
          o('oauth', 'OAuth 2'),
          o('apikey', 'API key / token'),
          o('basic', 'Utente e password'),
          o('ip', 'Restrizione per indirizzo IP'),
          o('none', 'Nessuna'),
        ],
      },
      {
        id: 'database',
        label: 'Database',
        hint: 'Se serve salvare dati propri. Spesso basta una tabella di appoggio per collegare gli id dei due sistemi ed evitare duplicati; un database nuovo comporta schema, backup e manutenzione.',
        kind: 'single',
        options: [
          o('none', 'Non serve'),
          o('existing', 'Esistente del cliente'),
          o('new', 'Nuovo da creare'),
          o('mapping', 'Solo tabella di appoggio / mapping id'),
        ],
      },
      {
        id: 'entities',
        label: 'Dati da mappare',
        hint: 'Quali informazioni si spostano o si gestiscono. Per ognuna chiedi quanti campi, se ci sono campi personalizzati e quale sistema è il riferimento (master).',
        kind: 'multi',
        options: [
          o('accounts', 'Aziende / clienti'),
          o('contacts', 'Contatti'),
          o('deals', 'Trattative / opportunità'),
          o('products', 'Prodotti / listini'),
          o('orders', 'Ordini'),
          o('invoices', 'Fatture / pagamenti'),
          o('tickets', 'Ticket'),
          o('files', 'Allegati / documenti'),
          o('custom', 'Campi o moduli personalizzati'),
        ],
      },
      {
        id: 'mapping',
        label: 'Mappatura dei campi',
        hint: 'La corrispondenza campo per campo tra i sistemi. Le trasformazioni (formati di data, valori di liste, lookup su altre tabelle) aumentano il lavoro: chiedi un esempio di record reale.',
        kind: 'single',
        options: [
          o('provided', 'La fornisce il cliente'),
          o('together', 'Da definire insieme'),
          o('simple', 'Campi uguali, 1 a 1'),
          o('transform', 'Servono trasformazioni / lookup'),
        ],
      },
    ],
  },
  {
    id: 'quality',
    title: 'Requisiti non funzionali',
    description:
      'Raccogli i requisiti che non riguardano la funzione in sé ma pesano sulla stima: errori, ambienti, scadenze e servizi accessori.',
    questions: [
      {
        id: 'errors',
        label: 'Gestione errori',
        hint: 'Cosa succede quando qualcosa va storto: ritentare da soli, tenere traccia di cosa è successo, avvisare qualcuno, evitare di creare record doppi rielaborando gli stessi dati.',
        kind: 'multi',
        options: [
          o('retry', 'Ritentativi automatici'),
          o('log', 'Log consultabile'),
          o('notify', 'Notifica email / chat'),
          o('dedupe', 'Niente duplicati'),
        ],
      },
      {
        id: 'envs',
        label: 'Ambienti',
        hint: "Un ambiente di test separato (sandbox) permette di provare senza toccare i dati reali. Se c'è solo produzione servono più cautele e test più lunghi.",
        kind: 'single',
        options: [o('sandbox', 'Sandbox + produzione'), o('prod', 'Solo produzione')],
      },
      {
        id: 'deadline',
        label: 'Tempi',
        hint: 'Scadenze strette riducono il margine per analisi e test e possono richiedere più persone o un rilascio a fasi.',
        kind: 'single',
        options: [
          o('urgent', 'Urgente (< 2 settimane)'),
          o('month', 'Entro un mese'),
          o('quarter', 'Entro 3 mesi'),
          o('half-year', 'Entro 6 mesi'),
          o('flexible', 'Flessibile (> 6 mesi)'),
        ],
      },
      {
        id: 'extra',
        label: 'Da includere',
        hint: 'Attività oltre allo sviluppo che vanno stimate a parte: documentazione, formazione, collaudo, rilascio, monitoraggio, assistenza e manutenzione nel tempo.',
        kind: 'multi',
        options: [
          o('docs', 'Documentazione'),
          o('training', 'Formazione'),
          o('support', 'Assistenza post rilascio'),
          o('tests', 'Test automatici'),
          o('uat', 'Collaudo con il cliente'),
          o('deploy', 'Rilascio e CI/CD'),
          o('monitoring', 'Monitoraggio e alert'),
          o('initial-load', 'Caricamento dati iniziale'),
          o('maintenance', 'Manutenzione evolutiva'),
          o('sla', 'SLA / tempi di intervento garantiti'),
          o('security', 'Verifica sicurezza / GDPR'),
        ],
      },
    ],
  },
]

const QUESTIONS = ANALYSIS_STEPS.flatMap((s) => s.questions)

export function isVisible(q: AnalysisQuestion, answers: AnalysisAnswers): boolean {
  if (!q.when) return true
  const { question, anyOf } = q.when
  return (answers[question] ?? []).some((v) => anyOf.includes(v))
}

/** Cambia una risposta: single sostituisce, multi aggiunge o toglie; «da chiarire» esclude le altre voci. */
export function toggleAnswer(answers: AnalysisAnswers, q: AnalysisQuestion, value: string): AnalysisAnswers {
  const current = answers[q.id] ?? []
  let next: string[]
  if (current.includes(value)) next = current.filter((v) => v !== value)
  else if (q.kind === 'single' || value === UNKNOWN) next = [value]
  else next = [...current.filter((v) => v !== UNKNOWN), value]
  return { ...answers, [q.id]: next }
}

const labelOf = (q: AnalysisQuestion, id: string): string =>
  id === UNKNOWN ? 'da chiarire' : (q.options.find((x) => x.id === id)?.label ?? id)

const has = (a: AnalysisAnswers, q: string, v: string): boolean => (a[q] ?? []).includes(v)

/** Domande visibili senza risposta o segnate «da chiarire». */
export function openQuestions(answers: AnalysisAnswers): string[] {
  return QUESTIONS.filter((q) => isVisible(q, answers))
    .filter((q) => (answers[q.id] ?? []).length === 0 || has(answers, q.id, UNKNOWN))
    .map((q) => q.label)
}

/** Punti aperti raggruppati per passo (indice in `ANALYSIS_STEPS`), per sapere dove chiarirli. */
export function openQuestionsByStep(
  answers: AnalysisAnswers,
): { step: number; title: string; labels: string[] }[] {
  return ANALYSIS_STEPS.map((s, step) => ({
    step,
    title: s.title,
    labels: s.questions
      .filter((q) => isVisible(q, answers))
      .filter((q) => (answers[q.id] ?? []).length === 0 || has(answers, q.id, UNKNOWN))
      .map((q) => q.label),
  })).filter((g) => g.labels.length > 0)
}

export function analysisScope(a: AnalysisAnswers): Scope {
  if (has(a, 'layer', 'fullstack')) return 'Full-stack'
  const front =
    has(a, 'layer', 'frontend') ||
    has(a, 'kind', 'ui-change') ||
    ['embedded', 'web', 'admin'].some((v) => has(a, 'ui', v))
  const back =
    has(a, 'layer', 'backend') ||
    has(a, 'layer', 'script') ||
    ['new', 'existing'].some((v) => has(a, 'database', v)) ||
    has(a, 'api', 'expose') ||
    ['webhook', 'polling', 'schedule'].some((v) => has(a, 'trigger', v))
  if (front && back) return 'Full-stack'
  return front ? 'Frontend' : 'Backend'
}

/** Frase di sintesi: tipo di sviluppo, direzione, trigger, UI. */
export function classify(a: AnalysisAnswers): string {
  const parts: string[] = [analysisScope(a)]
  if (has(a, 'direction', 'two-way')) parts.push('integrazione bidirezionale')
  else if (has(a, 'direction', 'one-way')) parts.push('integrazione monodirezionale')
  const trig = QUESTIONS.find((q) => q.id === 'trigger')
  const triggers = (a.trigger ?? []).filter((v) => v !== UNKNOWN)
  if (trig && triggers.length)
    parts.push(`via ${triggers.map((v) => labelOf(trig, v).split(' (')[0].toLowerCase()).join(' + ')}`)
  if (has(a, 'database', 'new')) parts.push('con nuovo database')
  if (has(a, 'ui', 'none')) parts.push('senza interfaccia grafica')
  else if (has(a, 'ui', 'embedded')) parts.push('con widget nella piattaforma')
  else if (has(a, 'ui', 'web')) parts.push('con web app')
  else if (has(a, 'ui', 'logs')) parts.push('con registro attività')
  else if (has(a, 'ui', 'email')) parts.push('con esiti via email')
  return parts.join(', ')
}

function answerLines(a: AnalysisAnswers): string[] {
  const out: string[] = []
  for (const step of ANALYSIS_STEPS) {
    const rows = step.questions
      .filter((q) => isVisible(q, a) && (a[q.id] ?? []).length > 0)
      .map((q) => `- **${q.label}:** ${(a[q.id] ?? []).map((v) => labelOf(q, v)).join(', ')}`)
    if (rows.length) out.push(`### ${step.title}`, ...rows, '')
  }
  return out
}

/** Documento Markdown dell'analisi. */
/** `extra` = sezioni aggiunte prima delle note (es. le domande per il cliente). */
export function analysisToMarkdown(
  title: string,
  a: AnalysisAnswers,
  notes: string,
  extra: string[] = [],
): string {
  const open = openQuestions(a)
  return [
    `# ${title}`,
    '',
    `**Classificazione:** ${classify(a)}`,
    '',
    '## Risposte',
    '',
    ...answerLines(a),
    ...(open.length ? ['## Da chiarire', '', ...open.map((q) => `- [ ] ${q}`), ''] : []),
    ...extra,
    ...(notes.trim() ? ['## Note', '', notes.trim(), ''] : []),
  ].join('\n')
}

/** Requisiti per «Nuova stima»: le stesse informazioni senza titolo. */
export function analysisToRequirements(a: AnalysisAnswers, notes: string): string {
  return analysisToMarkdown('Analisi con il cliente', a, notes).split('\n').slice(2).join('\n').trim()
}

/** Domande visibili di un passo e quante hanno una risposta (anche «da chiarire»). */
export function stepProgress(step: AnalysisStep, a: AnalysisAnswers): { answered: number; total: number } {
  const visible = step.questions.filter((q) => isVisible(q, a))
  return { answered: visible.filter((q) => (a[q.id] ?? []).length > 0).length, total: visible.length }
}

/** Analisi salvata: un file `analyses/<id>.json`, si riapre e si modifica. */
export interface ClientAnalysisRecord {
  id: string
  client: string
  answers: AnalysisAnswers
  notes: string
  /** Riassunto AI dell'analisi: se c'è, va nel documento e nella stima. */
  summary: string
  createdAt: string
  updatedAt: string
}

const MAX_CLIENT = 200
const MAX_NOTES = 20_000

/** Tiene solo domande e voci note: un file modificato a mano non porta valori estranei. */
export function normalizeAnalysis(raw: Partial<ClientAnalysisRecord>): ClientAnalysisRecord {
  const now = new Date().toISOString()
  const source: Record<string, unknown> =
    raw.answers && typeof raw.answers === 'object' ? { ...(raw.answers as Record<string, unknown>) } : {}
  const answers: AnalysisAnswers = {}
  // Vecchie analisi: «Dove sta il lavoro» era a scelta multipla; frontend + backend = full-stack.
  const legacy = Array.isArray(source.layer) ? source.layer : []
  if (legacy.includes('frontend') && (legacy.includes('backend') || legacy.includes('script')))
    source.layer = ['fullstack']
  for (const q of QUESTIONS) {
    const values = source[q.id]
    if (!Array.isArray(values)) continue
    const allowed = new Set([...q.options.map((x) => x.id), UNKNOWN])
    const kept = [...new Set(values.filter((v): v is string => typeof v === 'string' && allowed.has(v)))]
    if (kept.length) answers[q.id] = q.kind === 'single' ? kept.slice(0, 1) : kept
  }
  return {
    id: String(raw.id ?? ''),
    client: typeof raw.client === 'string' ? raw.client.slice(0, MAX_CLIENT) : '',
    answers,
    notes: typeof raw.notes === 'string' ? raw.notes.slice(0, MAX_NOTES) : '',
    summary: typeof raw.summary === 'string' ? raw.summary.slice(0, MAX_NOTES) : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
  }
}
