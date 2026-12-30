import type { HelpSection } from './help'

/** Guida: primi passi, chat AI e le sezioni di lavoro quotidiano. */
export const HELP_START: HelpSection[] = [
  {
    id: 'start',
    title: 'Primi passi',
    summary: 'Come è organizzata l’app, come trovare le cose e cosa fare la prima volta.',
    categories: [
      {
        title: 'Organizzazione dell’app',
        items: [
          {
            title: 'La barra laterale',
            body: [
              'A sinistra ci sono tutte le sezioni, in ordine. Cliccando una voce cambi sezione; quella attiva è evidenziata.',
              'Dashboard e Bacheca restano sempre in cima. Strumenti, Aiuto e Impostazioni restano sempre in fondo, in quest’ordine.',
              'Le altre sezioni si riordinano da Impostazioni → Sidebar (frecce su e giù), si nascondono con «Nascondi» e si rinominano, sempre da Impostazioni → Sidebar; le sezioni fisse non si possono spostare né nascondere. Gli strumenti stanno nel menu di Strumenti: da lì, con «Ordina e sposta», li riordini e li sposti nella barra laterale (e indietro), come fai da Impostazioni → Sidebar.',
            ],
          },
          {
            title: 'La cartella di lavoro',
            body: [
              'Il badge in cima alla barra laterale mostra la cartella di lavoro. Git, IDE, Claude, Terminale, Documenti e Planning la usano per sapere su quale cartella lavorare.',
              'Per cambiarla clicca il badge: si apre un elenco con le cartelle usate di recente, cercabile per nome, descrizione e tag.',
              'Dalle sezioni Git, IDE, Claude e Terminale puoi anche usare «Apri in…» su una repo o una cartella: imposta la cartella di lavoro e apre la sezione giusta.',
            ],
          },
          {
            title: 'Dove stanno i dati',
            body: [
              'Alla prima apertura l’app chiede una cartella per i dati. Tutto ciò che crei (task, note, documenti, stime, eventi) è un file JSON dentro quella cartella.',
              'Per cambiarla o controllarla vai in Impostazioni → Generale. Il backup completo sta in Impostazioni → Dati e backup.',
              'Chiavi API, password delle caselle email e token GitHub non stanno in quella cartella e non entrano nel backup: sono cifrati sul computer.',
            ],
          },
          {
            title: 'Il menu «+» della barra laterale',
            body: [
              'Il «+» in cima alla barra laterale crea un elemento senza cambiare sezione: nota, task, progetto, sprint, evento, allarme, stima, documento, email, snippet, richiesta API o prompt.',
              'Il menu contiene anche le azioni dell’icona nella barra di sistema.',
            ],
          },
        ],
      },
      {
        title: 'Trovare le cose e fare prima',
        items: [
          {
            title: 'Ricerca globale (Ctrl+K)',
            body: [
              'Premi Ctrl+K da qualsiasi punto dell’app. Si apre una casella che cerca tra task, progetti, note, documenti, email, stime e altro.',
              'Nelle sezioni di codice (IDE, Claude, Git) la ricerca include anche il contenuto dei file della repo o della cartella aperta, con un gruppo «Codice» a parte.',
              'Scegli un risultato con le frecce e Invio: l’app apre la sezione e l’elemento già selezionato.',
            ],
          },
          {
            title: 'Cattura rapida (Ctrl+Alt+N)',
            body: [
              'Premi Ctrl+Alt+N anche se l’app è in secondo piano: si apre una piccola finestra per salvare subito una nota o un task.',
              'Scrivi il testo e conferma. Per una nota puoi scegliere il colore; per un task la scadenza o il progetto, se li imposti.',
              'Dal menu «+» della barra laterale la stessa finestra permette anche di creare codice, richieste API, email o documenti.',
            ],
          },
          {
            title: 'Scorciatoie personalizzate',
            body: [
              'Impostazioni → Scorciatoie elenca le scorciatoie: ricerca, cattura rapida e quelle degli editor (Salva, Esegui, Cerca nel file, Grassetto, Corsivo, Suggerimenti).',
              'Per cambiarne una, clicca il campo, premi la nuova combinazione di tasti e salva. Se è già usata o riservata al sistema, l’app lo segnala e non la salva.',
            ],
          },
        ],
      },
      {
        title: 'Intelligenza artificiale',
        items: [
          {
            title: 'Scegliere il motore',
            body: [
              'Impostazioni → Intelligenza artificiale sceglie come parlare con l’AI, per tutta l’app. Ci sono quattro modi:',
              'API: usa la tua chiave Anthropic. Inseriscila nel campo e salva; la chiave resta cifrata sul computer.',
              'Claude Code: usa il programma Claude Code già installato sul computer, senza chiave. Le funzioni AI restano attive anche senza chiave API.',
              'LM Studio: usa un server di LM Studio già avviato sul computer, con il modello caricato. Indica indirizzo, modello e finestra di contesto; Dev Hub non avvia né ferma LM Studio.',
              'Modello integrato: Dev Hub scarica llama.cpp e un modello GGUF (di default Qwen2.5-Coder 3B), avvia il server quando serve e lo ferma alla chiusura. Il download parte solo quando lo confermi.',
              'Con LM Studio e il modello integrato nessun dato esce dal computer e non serve la chiave. Per entrambi scegli il tempo massimo per risposta: un modello su CPU può impiegare parecchi minuti con testi lunghi.',
            ],
          },
          {
            title: 'L’AI propone, non scrive',
            body: [
              'Ogni risultato dell’AI compare come proposta: un’anteprima, un diff o un riquadro con «Applica» e «Scarta».',
              'Niente cambia finché non premi «Applica» o «Salva». Se scarti la proposta, i tuoi dati restano come prima.',
            ],
          },
          {
            title: 'Cosa viene inviato all’AI',
            body: [
              'Nei testi liberi (email, documenti, riunioni) nomi, email e numeri di telefono sono sostituiti da segnaposto prima dell’invio, e tornano al loro posto nella risposta.',
              'Le repo Git con «Blocca AI» attivo non vengono inviate. File riservati, segreti e file esclusi dalle regole della repo non escono mai dal computer.',
              'Con LM Studio e il modello integrato PDF e immagini non si inviano: serve l’API.',
            ],
          },
          {
            title: 'Consumo e tetto mensile',
            body: [
              'Impostazioni → Intelligenza artificiale → Consumo mostra i token usati, separati per funzione (riassunti, bozze, stime, revisioni…).',
              'Puoi impostare un tetto mensile di token: quando lo superi l’app avvisa, ma non blocca le funzioni AI.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'chat',
    title: 'Chat AI',
    summary: 'L’assistente che risponde sui tuoi dati, in sola lettura.',
    categories: [
      {
        title: 'Usare la chat',
        items: [
          {
            title: 'Cosa può fare',
            body: [
              'L’assistente risponde su progetti, sprint, task, note, stime, documenti e riunioni che scegli come fonti.',
              'È in sola lettura: non modifica nulla e non esegue azioni. Se vuoi un cambiamento, te lo propone e lo fai tu nella sezione giusta.',
            ],
          },
          {
            title: 'Scegliere le fonti',
            body: [
              'Sopra la conversazione c’è il selettore «Fonti»: puoi attivare interi gruppi (per esempio tutti i task) oppure singoli elementi.',
              'L’assistente vede solo la selezione e viene avvisato che è una selezione, così non inventa ciò che non vede.',
              'Le fonti restano per quella conversazione; una conversazione nuova eredita quelle dell’ultima.',
            ],
          },
          {
            title: 'Conversazioni multiple',
            body: [
              'Nella colonna a sinistra ci sono tutte le conversazioni, una per riga. «Nuova conversazione» ne apre una vuota.',
              'Rinomina una conversazione con /rename, duplicala con /fork per provare un’altra strada senza perdere la prima.',
            ],
          },
        ],
      },
      {
        title: 'Comandi',
        items: [
          {
            title: 'Comandi che cambiano la conversazione',
            body: [
              '/clear svuota i messaggi e mantiene le fonti. /compact riassume la conversazione per liberare contesto, utile quando diventa lunga.',
              '/undo annulla l’ultima domanda e la risposta. /retry rifà l’ultima domanda; se fallisce, la risposta precedente resta.',
            ],
          },
          {
            title: 'Comandi che creano qualcosa',
            body: [
              '/task e /note creano subito un task o una nota con il testo che scrivi (sono azioni tue: l’AI non le sceglie).',
              '/email bozza prepara una bozza di email rifinita dall’AI, che resta nella sezione Email.',
              '/export salva la conversazione come documento con il tag «assistente-ai».',
            ],
          },
          {
            title: 'Comandi di controllo',
            body: ['/usage mostra quanti token hai usato in questa conversazione, per funzione.'],
          },
        ],
      },
      {
        title: 'Allegati e contesto',
        items: [
          {
            title: 'Allegare PDF o Markdown',
            body: [
              'Il pulsante allegato accetta PDF e file Markdown. Il testo estratto entra nel contesto della conversazione.',
              'Gli allegati sono salvati con la conversazione, anche nel backup. Il PDF viene letto solo come testo: niente OCR per le scansioni.',
            ],
          },
          {
            title: 'Quando il contesto è pieno',
            body: [
              'L’app mostra quanto contesto stai usando: quando la conversazione si avvicina al limite, compare un avviso.',
              'Con /compact riassumi la conversazione; oppure apri una nuova conversazione con /fork lasciando le fonti.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'dashboard',
    title: 'Dashboard',
    summary: 'Numeri e grafici su task, ore e sprint.',
    categories: [
      {
        title: 'Leggere la dashboard',
        items: [
          {
            title: 'Burndown dello sprint',
            body: [
              'Scegli lo sprint attivo dal menu «Sprint». Il grafico mostra le ore residue ogni giorno, con la linea ideale e l’andamento reale.',
              'Se l’andamento reale sta sopra la linea ideale, lo sprint è in ritardo. Passa sopra una barra per vedere ore e dettagli.',
            ],
          },
          {
            title: 'Ore residue',
            body: [
              'Il grafico «Ore residue per progetto» mostra quanto lavoro aperto resta per ogni progetto; «per priorità» lo divide tra P1, P2 e P3.',
              'Il grafico «Stima contro tempo reale» confronta le ore stimate con quelle registrate sui task.',
            ],
          },
          {
            title: 'Scadenze e stato dei task',
            body: [
              '«Prossime scadenze» elenca i task con data ravvicinata. «Task aperti per data di scadenza» e «Task aperti per stato» li raggruppano.',
              '«Ore in calendario questa settimana» dice quante ore hai già pianificato nel Calendario.',
            ],
          },
          {
            title: 'Andamento settimanale',
            body: [
              '«Task completati e creati per settimana» mostra se stai smaltendo più di quanto arriva.',
              'Il selettore «Numero di settimane» cambia l’intervallo dei grafici settimanali.',
            ],
          },
        ],
      },
      {
        title: 'Cronometro',
        items: [
          {
            title: 'Avviare e fermare il tempo',
            body: [
              'Avvia il cronometro dal task (pulsante Avvia nella sua scheda o nella lista). Il tempo viene registrato anche se cambi sezione.',
              'Mentre il cronometro gira, nella barra laterale compaiono il titolo del task e il tempo trascorso. Clicca il titolo per tornare al task, «Ferma» per chiudere il tempo.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'board',
    title: 'Bacheca',
    summary: 'La giornata in una pagina: task, appuntamenti, email e post-it.',
    categories: [
      {
        title: 'Uso quotidiano',
        items: [
          {
            title: 'Le quattro colonne',
            body: [
              '«Task di oggi» elenca i task con scadenza oggi o in ritardo.',
              '«Appuntamenti di oggi» mostra gli eventi del Calendario, con l’orario.',
              '«Email ricevute oggi» mostra le email arrivate oggi, da aprire nella sezione Email.',
              '«Post-it con scadenza» mostra le note adesive che hanno una scadenza.',
            ],
          },
          {
            title: 'Spostare i post-it',
            body: [
              'Trascina un post-it nella posizione che preferisci. La disposizione resta salvata su questo computer, non nei dati condivisi.',
            ],
          },
          {
            title: 'Tornare a oggi',
            body: ['Il pulsante «Oggi» riporta la bacheca alla giornata corrente.'],
          },
        ],
      },
      {
        title: 'Aspetto',
        items: [
          {
            title: 'Banner stagionale',
            body: [
              'Nei periodi di festa compare un banner con un’immagine a tema. Per toglierlo: Impostazioni → Aspetto → Temi stagionali.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'estimates',
    title: 'Stime e Analisi',
    summary: 'Stime di progetto, analisi con il cliente e trasformazione in sprint e task.',
    categories: [
      {
        title: 'Creare una stima',
        items: [
          {
            title: 'Nuova stima',
            body: [
              'Dalla scheda Stime premi «Nuova stima». Scegli il tipo: «Nuovo (greenfield)» per un progetto da zero, «Nuovo progetto…» per un progetto con un cliente già collegato.',
              'Compila le voci di lavoro, le ore e la settimana di inizio. Ogni voce diventa una riga della stima, con il totale.',
            ],
          },
          {
            title: 'Modificare e cercare',
            body: [
              'Nell’elenco «Stime» cerca per nome o cliente. Il cestino sulla riga elimina la stima; la modifica si apre cliccandola.',
              'La stima può allegare una stima precedente, per confrontare le ore: con «Allega la stima precedente» la vedi accanto alla nuova.',
            ],
          },
          {
            title: 'Riportare la stima nel lavoro',
            body: [
              '«Crea sprint e task dalla stima» trasforma le voci in sprint e task del progetto, da controllare prima di confermarli.',
              '«Riporta nelle note» copia il riepilogo in una nota adesiva, utile per allegarlo a un cliente.',
            ],
          },
        ],
      },
      {
        title: 'Analisi con il cliente',
        items: [
          {
            title: 'Fare l’analisi passo per passo',
            body: [
              'Nella scheda Analisi crei un’analisi con il cliente. Il questionario è diviso in passi, nell’elenco «Passi del questionario».',
              'Per ogni domanda scegli la risposta; le domande senza risposta restano aperte e compaiono nel riepilogo come punti da chiarire.',
              'Dalle domande puoi aggiungere note nella colonna «Note e risposte del cliente», così restano con l’analisi.',
            ],
          },
          {
            title: 'Riepilogo e documento',
            body: [
              'Il riepilogo mostra i punti aperti per passo, con un link che porta direttamente alla domanda.',
              '«Rielabora con AI» scrive una sintesi leggibile: il testo sostituisce il Markdown grezzo nel documento e nella stima. Puoi togliere il riassunto con «Togli il riassunto».',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'work',
    title: 'Progetti e task',
    summary: 'Progetti, sprint e task, con stime, scadenze, sottotask e Gantt.',
    categories: [
      {
        title: 'Progetti, sprint e task',
        items: [
          {
            title: 'Le tre schede',
            body: [
              'Progetti: contenitori di lavoro, con repo collegata («Apri repo») e task raccolti sotto di essi.',
              'Sprint: periodi di lavoro con un inizio e una fine; il Gantt degli sprint mostra le barre e l’avanzamento per progetto.',
              'Task: l’elenco di tutto il lavoro, filtrabile per stato, progetto e sprint, ordinabile con «Ordina».',
            ],
          },
          {
            title: 'Creare un task',
            body: [
              '«Task al volo» in cima alla scheda Task crea un task in una riga: scrivi il titolo, scegli la scadenza rapida (oggi, domani, settimana) e premi invio.',
              'Per i dettagli apri il task: titolo, descrizione, progetto, sprint, stima in ore, priorità, scadenza e sottotask.',
            ],
          },
          {
            title: 'Sottotask e tempo',
            body: [
              'Nella scheda del task «Aggiungi sottotask» crea una lista di passi; spuntali man mano per vedere l’avanzamento.',
              'Il tempo registrato è l’elenco dei periodi di lavoro: puoi aggiungerne uno a mano o eliminare un intervallo sbagliato.',
            ],
          },
          {
            title: 'Commenti',
            body: [
              'Nel task «Aggiungi commento» scrive una nota per te o per il team. Un commento si elimina dal suo cestino.',
            ],
          },
        ],
      },
      {
        title: 'Collegamenti',
        items: [
          {
            title: 'Note e Calendario',
            body: [
              '«Copia in nota adesiva» crea una nota con il titolo e la descrizione del task.',
              'Un task si può inserire nel Calendario dalla settimana («Aggiungi un task del progetto») o dal Calendario con «Genera piano».',
            ],
          },
          {
            title: 'Da issue a task',
            body: [
              'Nella scheda Issue di Git scegli una issue e premi «Crea ramo e task»: l’app crea il ramo, apre il form del task già compilato e lo salva solo quando confermi.',
            ],
          },
        ],
      },
      {
        title: 'Con l’AI',
        items: [
          {
            title: 'Rielabora e stima',
            body: [
              'Nel form del task «Rielabora con AI» riscrive titolo e descrizione in modo più chiaro. Il testo entra nel form solo se premi «Applica».',
              'La stima con AI propone le ore del task, con la regola dei 15 minuti. Anche qui niente cambia finché non applichi.',
            ],
          },
        ],
      },
    ],
  },
]
