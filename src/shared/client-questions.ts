// Domande da fare al cliente durante l'analisi, in base alle risposte del questionario. Puro e testato.
import { ANALYSIS_STEPS, type AnalysisAnswers, isVisible, UNKNOWN } from './client-analysis'

/**
 * Chiave `domanda` = domande generali, mostrate appena la domanda ha una risposta (anche «da chiarire»).
 * Chiave `domanda:voce` = domande specifiche per la voce scelta.
 */
export const CLIENT_QUESTIONS: Record<string, string[]> = {
  // ───────── Contesto
  kind: [
    'Qual è il problema concreto che volete risolvere e come lo gestite oggi?',
    'Chi ha richiesto il progetto e chi lo approva? Chi sarà il nostro referente operativo?',
    'Come misurerete che il progetto è riuscito (tempo risparmiato, errori ridotti, vendite…)?',
    "C'è un budget indicativo o un tetto di spesa?",
    'Ci sono altri fornitori coinvolti con cui dobbiamo coordinarci?',
  ],
  'kind:integration': [
    'Quali sistemi devono parlarsi e quale dei due è il riferimento (master) per ogni dato?',
    'Avete già provato a integrarli? Cosa non ha funzionato?',
  ],
  'kind:sync': [
    'La sincronizzazione deve essere in tempo reale o va bene con qualche minuto/ora di ritardo?',
    'Cosa succede ai dati già presenti in entrambi i sistemi prima della prima sincronizzazione?',
  ],
  'kind:migration': [
    'Quanti record vanno migrati per ciascun tipo di dato e da quanti anni di storico?',
    'I dati di origine sono puliti o ci sono duplicati, campi vuoti, formati incoerenti?',
    'Il vecchio sistema resta attivo durante la migrazione? Serve un periodo di doppio funzionamento?',
    'Chi verifica che i dati migrati siano corretti, e con quale criterio di accettazione?',
  ],
  'kind:app': [
    'Quali sono le 3–5 operazioni principali che gli utenti faranno ogni giorno?',
    'Esiste un software simile che usate o che vi piace come riferimento?',
  ],
  'kind:widget': [
    'In quale piattaforma e in quale punto (scheda record, barra laterale, pagina dedicata) deve comparire?',
    'Che piano/licenza della piattaforma avete? Alcune funzioni di sviluppo richiedono piani superiori.',
  ],
  'kind:automation': [
    'Descrivete passo per passo il processo attuale: chi fa cosa, con quali strumenti e in che ordine?',
    'Quali casi particolari o eccezioni capitano e come li gestite oggi?',
    'Cosa deve succedere se un passaggio automatico fallisce?',
  ],
  'kind:ai': [
    'Potete fornire 10–20 esempi reali di input e del risultato che vi aspettate?',
    'I dati possono essere inviati a un provider AI esterno? Ci sono vincoli di privacy o di contratto?',
    "Che margine d'errore è accettabile? Serve una revisione umana prima di usare il risultato?",
    'Quante richieste al giorno prevedete? Chi sostiene i costi del servizio AI?',
  ],
  'kind:ui-change': [
    'Quali schermate vanno modificate? Potete mandare screenshot con le modifiche indicate?',
    'Le modifiche toccano solo la grafica o anche il comportamento e i dati mostrati?',
  ],
  'kind:report': [
    'Quali indicatori (KPI) volete vedere e con che formula si calcolano?',
    'Da quali fonti arrivano i dati e ogni quanto devono essere aggiornati?',
    'Chi vede il report? Servono filtri, permessi o esportazioni?',
  ],
  'kind:fix': [
    'Come si riproduce il problema? Da quando succede e con che frequenza?',
    'Avete messaggi di errore, log o screenshot?',
    'Chi ha sviluppato la parte da correggere ed è ancora raggiungibile?',
  ],
  project: ['Ci sono vincoli tecnologici aziendali (linguaggi, cloud, fornitori ammessi)?'],
  'project:existing': [
    'Possiamo accedere al codice sorgente, alla documentazione e agli ambienti esistenti?',
    'Chi ha sviluppato il sistema attuale ed è disponibile per un passaggio di consegne?',
    'Ci sono parti del sistema che non vanno toccate o che sono fragili?',
    'Esistono test automatici o un ambiente di prova?',
  ],
  systems: [
    'Per ogni sistema: versione o piano, in cloud o installato, e chi ne è amministratore?',
    'Per ogni sistema: esiste un ambiente di test (sandbox) separato dalla produzione?',
    'Chi ci fornisce gli accessi e in quanto tempo?',
  ],
  'systems:custom': [
    'Il software proprietario ha API o documentazione? Chi lo mantiene e può modificarlo se serve?',
  ],
  'systems:files': [
    'Potete mandare file di esempio reali? Il tracciato (colonne, separatore, codifica) cambia mai?',
    'Dove vengono depositati i file (cartella, FTP, SFTP, email) e con che nome?',
  ],
  'systems:email': ['Da quale casella partono o arrivano le email e chi gestisce il server di posta?'],
  'systems:ecommerce': ['Quale piattaforma e-commerce usate? Ci sono plugin o personalizzazioni installati?'],
  'systems:accounting': ['Ci sono vincoli fiscali (fatturazione elettronica, numerazione) da rispettare?'],

  // ───────── Tipo di sviluppo
  layer: ['Avete preferenze o vincoli sulla tecnologia e sul modo in cui il software verrà rilasciato?'],
  'layer:script': [
    'Su quale evento o a che orario deve partire lo script?',
    'Quanto dura al massimo un’esecuzione e quanti dati elabora ogni volta?',
  ],
  ui: [],
  'ui:embedded': [
    'Il widget deve funzionare per tutti gli utenti della piattaforma o solo per alcuni profili?',
    'Deve leggere o scrivere i dati del record in cui compare?',
  ],
  'ui:web': [
    'Su quale dominio verrà pubblicata la web app? Chi gestisce DNS e certificati?',
    'Gli utenti accedono da internet o solo dalla rete aziendale/VPN?',
  ],
  'ui:admin': ['Quali parametri devono essere configurabili senza toccare il codice?'],
  'ui:logs': [
    'Chi consulta il registro, per quanto tempo vanno conservati i dati e servono filtri o esportazioni?',
  ],
  'ui:email': ['Chi riceve le email di esito, con che frequenza e con quali informazioni?'],
  users: ['Quanti utenti useranno il sistema in totale e quanti contemporaneamente?'],
  'users:customers': [
    'I clienti finali devono registrarsi? Servono recupero password, termini e privacy?',
    'Chi fa assistenza ai clienti finali in caso di problemi?',
  ],
  'users:admins': ['Cosa possono fare gli amministratori che gli altri utenti non possono fare?'],
  aiUse: ['Quali lingue devono essere gestite dall’AI?'],
  'aiUse:chat': [
    'Su quali argomenti deve rispondere il chatbot e quali deve rifiutare?',
    'Deve passare la conversazione a un operatore umano? Quando e come?',
  ],
  'aiUse:extract': [
    'Che tipi di documento arrivano (PDF digitali, scansioni, foto)? Potete fornirne esempi?',
  ],
  'aiUse:classify': ['Quali sono le categorie e chi le ha definite? Cambiano nel tempo?'],
  'aiUse:rag': [
    'Quanti documenti ci sono, in che formato e ogni quanto vengono aggiornati?',
    'Tutti gli utenti possono vedere tutti i documenti o servono permessi?',
  ],
  'aiUse:prompts': ['Quali prompt usate già e che risultati danno? Su quale modello o servizio?'],
  hosting: ['Chi pagherà e gestirà l’infrastruttura dopo il rilascio?'],
  'hosting:cloud': [
    'Avete già un account cloud (AWS, Azure, Google)? Chi ci dà gli accessi e con quali permessi?',
  ],
  'hosting:client-server': [
    'Che sistema operativo e risorse ha il server? Possiamo accedervi da remoto?',
    'Chi si occupa di aggiornamenti, backup e sicurezza del server?',
  ],
  'hosting:company-server': [
    'Il server aziendale è raggiungibile dall’esterno? Ci sono firewall o VPN da configurare?',
  ],
  'hosting:desktop': [
    'Su quanti computer va installato, con quale sistema operativo e chi fa l’installazione?',
  ],

  // ───────── Frontend
  feTech: ['Il vostro team dovrà mantenere il frontend? Con quali competenze?'],
  'feTech:platform-sdk': ['Quali permessi e API della piattaforma potremo usare dal widget?'],
  feScreens: [
    'Potete elencare le schermate previste e, per ognuna, cosa deve mostrare e quali azioni permette?',
    'Ci sono flussi a più passaggi (procedure guidate, wizard)?',
  ],
  feDesign: ['Chi approva la grafica e quanti giri di revisione sono previsti?'],
  'feDesign:figma': ['I mockup coprono anche stati vuoti, errori, caricamento e versioni mobile?'],
  'feDesign:design-system': [
    'Potete mandare il manuale d’identità o il design system (colori, font, componenti)?',
  ],
  'feDesign:to-design': ['Avete esempi di interfacce che vi piacciono? Logo, colori e font aziendali?'],
  feDevices: ['Quali browser e versioni devono essere supportati?'],
  'feDevices:mobile': ['Serve un’app installabile (PWA o app store) o basta il sito responsive?'],
  feFeatures: [],
  'feFeatures:forms': [
    'Quanti campi hanno i form più complessi? Quali regole di validazione e campi dipendenti ci sono?',
  ],
  'feFeatures:tables': [
    'Quante righe al massimo? Quali filtri, ordinamenti e colonne configurabili servono?',
  ],
  'feFeatures:charts': ['Quali grafici, con quali dati e quali filtri (periodo, categoria…)?'],
  'feFeatures:upload': ['Che tipi e dimensioni di file? Dove vanno salvati e per quanto tempo?'],
  'feFeatures:editor': ['Quali formattazioni servono (grassetto, elenchi, immagini, tabelle)?'],
  'feFeatures:export': ['Potete mandare un esempio del PDF/Excel atteso, con layout e intestazioni?'],
  'feFeatures:realtime': ['Quali dati devono aggiornarsi da soli e con che ritardo massimo accettabile?'],
  'feFeatures:maps': ['Quale servizio di mappe (Google, OpenStreetMap)? Chi sostiene eventuali costi?'],
  feAccess: [],
  'feAccess:roles': [
    'Quali ruoli esistono e cosa può vedere e fare ciascuno? Potete compilare una matrice ruoli/permessi?',
  ],
  'feAccess:sso': [
    'Quale provider di identità usate (Microsoft Entra, Google Workspace…)? Chi lo amministra?',
  ],
  'feAccess:login': [
    'Servono regole sulle password, autenticazione a due fattori o blocco dopo tentativi falliti?',
  ],
  feData: [],
  'feData:offline': [
    'Quali operazioni devono funzionare offline e come si risolvono i conflitti al ritorno della rete?',
  ],
  'feData:bulk': ['Su quanti record alla volta si lavora e quali operazioni massive servono?'],
  feLanguages: [],
  'feLanguages:multi': ['Quali lingue? Chi fornisce e mantiene le traduzioni?'],
  feA11y: [],
  'feA11y:wcag': ['Serve una dichiarazione di accessibilità o un audit esterno?'],

  // ───────── Backend
  beLang: ['Chi manterrà il codice backend dopo il rilascio?'],
  beArch: ['Ci sono requisiti di disponibilità (es. 24/7) o picchi di carico prevedibili?'],
  'beArch:jobs': ['A che orari devono girare i job e in quanto tempo devono finire?'],
  'beArch:queue': ['Quanti eventi al minuto nei momenti di picco? L’ordine di elaborazione conta?'],
  beLogic: ['Potete descrivere le regole con esempi concreti, inclusi i casi limite?'],
  'beLogic:rules': ['Le regole cambiano spesso? Devono essere modificabili senza intervento tecnico?'],
  'beLogic:workflow': [
    'Quali stati attraversa una pratica, chi può farla avanzare e cosa succede se resta ferma?',
  ],
  'beLogic:calc': [
    'Avete un foglio Excel o un esempio di calcolo già fatto da usare come riferimento per i test?',
  ],
  beOutputs: [],
  'beOutputs:pdf': ['Avete un modello del documento? Contiene dati variabili, tabelle o firme?'],
  'beOutputs:email': ['Da quale indirizzo partono, chi le riceve e chi ne approva i testi?'],
  'beOutputs:notifications': ['Su quali canali (Teams, Slack, SMS) e chi fornisce gli accessi?'],

  // ───────── Integrazione
  direction: ['Per ogni dato, quale sistema è il riferimento in caso di dubbio?'],
  'direction:two-way': ['Come evitiamo che una modifica rimbalzi all’infinito tra i due sistemi?'],
  trigger: [],
  'trigger:webhook': [
    'Il sistema di origine supporta i webhook? Ritenta l’invio se il nostro servizio non risponde?',
  ],
  'trigger:manual': ['Chi avvia l’operazione e da dove? Deve vedere l’esito subito?'],
  frequency: [
    'Un ritardo maggiore del previsto crea problemi operativi? Quale ritardo massimo è accettabile?',
  ],
  volume: ['Ci sono picchi (fine mese, campagne)? Quali sono i limiti di chiamate API dei sistemi?'],
  conflicts: ['Potete fare un esempio di conflitto reale e dire come vorreste risolverlo?'],

  // ───────── API e dati
  api: ['Potete fornire la documentazione delle API e credenziali di test?'],
  'api:soap': ['Avete il WSDL e un esempio di chiamata funzionante?'],
  'api:none': ['Se non ci sono API, possiamo accedere al database o scambiare file? Chi lo autorizza?'],
  'api:expose': ['Chi chiamerà il nostro endpoint, con che frequenza e come si autentica?'],
  auth: ['Chi genera e rinnova le credenziali? Quanto durano?'],
  'auth:ip': ['Da quali indirizzi IP partiranno le chiamate? Serve un IP fisso?'],
  database: [],
  'database:existing': ['Che database è, possiamo accedervi in lettura/scrittura e c’è una copia di test?'],
  'database:new': [
    'Chi gestirà backup e manutenzione del nuovo database? Per quanto tempo vanno conservati i dati?',
  ],
  entities: ['Per ogni dato: quanti campi, quali campi personalizzati e quale sistema è il master?'],
  mapping: ['Potete mandare un record reale di esempio per ogni sistema (anche anonimizzato)?'],
  'mapping:transform': [
    'Quali conversioni servono (date, valute, liste di valori, codici)? Esiste una tabella di decodifica?',
  ],

  // ───────── Requisiti non funzionali
  errors: ['Chi deve essere avvisato in caso di errore e con quale urgenza?'],
  'errors:log': ['Per quanto tempo vanno conservati i log e chi può consultarli?'],
  envs: ['Chi esegue i test di accettazione e su quale ambiente?'],
  'envs:prod': ['Senza sandbox, possiamo usare dati di prova in produzione? Come li ripuliamo?'],
  deadline: ['La scadenza è legata a un evento preciso? Si può rilasciare per fasi?'],
  extra: ['Cosa è incluso nell’assistenza dopo il rilascio e per quanto tempo?'],
  'extra:training': ['Quante persone vanno formate, in presenza o da remoto?'],
  'extra:sla': ['Quali tempi di intervento e di risoluzione vi servono, e in che orari?'],
  'extra:security': ['Ci sono dati personali o sensibili? Serve un DPA o una valutazione d’impatto (DPIA)?'],
  'extra:initial-load': ['Quanti dati vanno caricati all’avvio e da quale fonte?'],
}

export interface ClientQuestionGroup {
  questionId: string
  /** Domanda del questionario a cui si riferiscono. */
  question: string
  items: string[]
}

/** Domande per il cliente, per le domande visibili con una risposta, nell'ordine del questionario. */
export function clientQuestionsFor(answers: AnalysisAnswers): ClientQuestionGroup[] {
  return ANALYSIS_STEPS.flatMap((s) => s.questions)
    .filter((q) => isVisible(q, answers) && (answers[q.id] ?? []).length > 0)
    .map((q) => {
      const chosen = (answers[q.id] ?? []).filter((v) => v !== UNKNOWN)
      const items = [
        ...(CLIENT_QUESTIONS[q.id] ?? []),
        ...chosen.flatMap((v) => CLIENT_QUESTIONS[`${q.id}:${v}`] ?? []),
      ]
      return { questionId: q.id, question: q.label, items: [...new Set(items)] }
    })
    .filter((g) => g.items.length > 0)
}

/** Domande di una sola domanda del questionario (per mostrarle sotto le sue voci). */
export const clientQuestionsOf = (answers: AnalysisAnswers, questionId: string): string[] =>
  clientQuestionsFor(answers).find((g) => g.questionId === questionId)?.items ?? []

/** Sezione Markdown «Domande per il cliente» (da passare ad `analysisToMarkdown`). */
export function clientQuestionsMarkdown(answers: AnalysisAnswers): string[] {
  const groups = clientQuestionsFor(answers)
  if (groups.length === 0) return []
  return [
    '## Domande per il cliente',
    '',
    ...groups.flatMap((g) => [`### ${g.question}`, ...g.items.map((i) => `- [ ] ${i}`), '']),
  ]
}
