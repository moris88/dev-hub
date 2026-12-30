import type { HelpSection } from './help'

/** Guida: le sezioni dell'app dopo i primi passi, con passi ed etichette che si vedono a schermo. */
export const HELP_APPS: HelpSection[] = [
  {
    id: 'planner',
    title: 'Calendario',
    summary: 'Piano della settimana: task, riunioni, ferie e permessi.',
    categories: [
      {
        title: 'Muoversi nel calendario',
        items: [
          {
            title: 'Le viste',
            body: [
              'In alto scegli la vista: Settimana, Giorno, Mese, Agenda (le prossime due settimane) o Ore per tipo (quante ore hai per categoria).',
              'Con «Precedente», «Oggi» e «Successivo» cambi periodo. Il selettore vale per tutte le viste.',
            ],
          },
          {
            title: 'Filtrare Tutto, Riunioni, Task',
            body: [
              'Il filtro «Tutto / Riunioni / Task» sopra la griglia decide cosa mostrare: con «Riunioni» vedi solo i meeting; con «Task» vedi i task e i meeting come «Occupato».',
              'Il filtro decide anche che tipo di slot puoi inserire cliccando una cella libera.',
            ],
          },
          {
            title: 'Creare un evento',
            body: [
              'Clicca una cella libera per creare un evento: scegli titolo, tipo, orario, durata e, per una riunione, il progetto e il link della call.',
              'Per una riunione puoi invitare i colleghi dalla rubrica nel campo «Colleghi invitati».',
            ],
          },
        ],
      },
      {
        title: 'Piano dei task',
        items: [
          {
            title: 'Genera piano',
            body: [
              '«Genera piano» distribuisce i task dei progetti nelle ore libere della settimana, per priorità: P1 prima, poi P2 e P3.',
              'Riunioni e task non si sovrappongono mai. Se sposti una riunione sopra un task, il task si sposta nel primo spazio libero della settimana.',
              'Ferie, permessi e blocchi fissi hanno sempre la precedenza.',
            ],
          },
          {
            title: 'Proposta dell’AI per la settimana',
            body: [
              '«Proponi la settimana con AI» prepara un piano alternativo, mostrato sopra il calendario con «Applica» e «Scarta».',
              'Niente cambia finché non applichi la proposta.',
            ],
          },
          {
            title: 'Task di emergenza',
            body: [
              '«Aggiungi il task di emergenza» crea un blocco di emergenza per la settimana: ha la precedenza sui task normali e contiene una lista di voci con le relative ore.',
            ],
          },
          {
            title: 'Priorità dei progetti',
            body: [
              'La vista «Priorità progetti» è una lavagna con le colonne P1, P2 e P3. Trascina un progetto da una colonna all’altra per cambiarne la priorità.',
              'Dentro ogni progetto scegli i task da fare in questa settimana. I task senza progetto stanno in «Altri progetti».',
            ],
          },
        ],
      },
      {
        title: 'Eventi fissi, Google e retrospettiva',
        items: [
          {
            title: 'Eventi obbligatori e bloccati',
            body: [
              'Ferie, permessi e blocchi settimanali sono «Eventi obbligatori e bloccati». Cliccandone uno cambi titolo, orari e link della call, ma solo per la settimana che stai guardando.',
              'Per cambiare un blocco per tutte le settimane future usa la sezione Riunioni, dove sono i blocchi settimanali.',
            ],
          },
          {
            title: 'Google Calendar',
            body: [
              'Il pulsante «Google Calendar» mostra gli eventi del tuo calendario Google in sola lettura, se hai inserito il link iCal in Impostazioni → Calendario.',
              'Per portarne uno nel tuo piano usa «Copia» sull’evento: diventa una riunione o un evento d’emergenza.',
            ],
          },
          {
            title: 'Registrare il giorno e la retrospettiva',
            body: [
              '«Registra i task del giorno» apre la lista dei task svolti oggi, con orario di inizio e di fine di ciascuno.',
              '«Report attività settimana» mostra le ore lavorate e il confronto «Stima vs reale». Il report si salva con «Salva report» oppure diventa un documento con «Crea documento».',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'alarms',
    title: 'Allarmi',
    summary: 'Promemoria con orario e countdown.',
    categories: [
      {
        title: 'Allarmi',
        items: [
          {
            title: 'Creare un allarme',
            body: [
              'Nella scheda Allarmi crea un nuovo allarme. Scrivi il titolo, scegli l’orario e i giorni.',
              'I giorni sono «Una volta», «Ogni giorno», «Lun–Ven» o «Weekend». Un allarme «Una volta» si spegne da solo dopo il primo scatto.',
            ],
          },
          {
            title: 'Quando scatta',
            body: [
              'Arriva una notifica di sistema con il titolo dell’allarme. Puoi disattivare un allarme senza cancellarlo.',
            ],
          },
        ],
      },
      {
        title: 'Countdown',
        items: [
          {
            title: 'Il timer',
            body: [
              'La scheda Countdown avvia un conto alla rovescia con tempi preimpostati. Puoi metterlo in pausa, riprenderlo o aggiungere tempo.',
              'Alla fine arriva una notifica. Il timer compare nella barra laterale finché è in corso.',
            ],
          },
        ],
      },
      {
        title: 'Pomodoro',
        items: [
          {
            title: 'Lavoro e pause',
            body: [
              'La sezione Pomodoro avvia la fase di lavoro o una pausa breve o lunga, ciascuna come countdown con notifica.',
              'Le durate (lavoro, pausa breve e pausa lunga) si scrivono nei campi sotto i pulsanti e si applicano quando esci dal campo. Restano salvate su questo computer.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'meetings',
    title: 'Riunioni',
    summary: 'Verbali, riassunti, azioni e avvisi di ogni riunione.',
    categories: [
      {
        title: 'Riunioni per progetto',
        items: [
          {
            title: 'Le schede',
            body: [
              'La sezione ha tre schede: «Riunioni» (i verbali), «Azioni» (le cose da fare emerse dalle riunioni) e «Avvisi» (i punti da non dimenticare).',
              'Le riunioni sono raggruppate per progetto. Le riunioni del Calendario collegate a un progetto compaiono qui.',
            ],
          },
          {
            title: 'Aggiungere un verbale',
            body: [
              'Apri una riunione e carica il PDF del verbale. Il testo viene estratto e salvato con la riunione.',
              'In «Testo della trascrizione» puoi anche incollare o scrivere il testo a mano.',
            ],
          },
          {
            title: 'Riassunto e azioni',
            body: [
              'Il riassunto produce i punti principali, le «Azioni da fare» e gli «Avvisi» della riunione.',
              'Prima dell’invio all’AI, nomi, email e telefoni diventano segnaposto; gli alias dei clienti (i nomi con cui li chiami) vengono applicati.',
            ],
          },
          {
            title: 'Azioni a mano',
            body: ['«Azioni da questa riunione» ti permette di aggiungere un’azione senza usare l’AI.'],
          },
        ],
      },
      {
        title: 'Registrare e trascrivere',
        items: [
          {
            title: 'Registrazione',
            body: [
              'Nella riunione c’è il pannello di registrazione, che registra microfono e audio di sistema. È disponibile su Windows; su Linux il pannello spiega perché non è ancora possibile.',
              'Quando fermi la registrazione l’audio viene conservato. La trascrizione parte solo quando premi «Trascrivi».',
            ],
          },
          {
            title: 'Trascrizione sul computer',
            body: [
              'La trascrizione usa whisper.cpp sul tuo computer: l’audio non va a nessun servizio. Il modello (base) si scarica solo dopo la tua conferma.',
              'Il testo trascritto segue lo stesso percorso di un verbale: puoi farne il riassunto con l’AI.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'diagrams',
    title: 'Diagrammi',
    summary: 'Diagrammi e schemi con editor, zoom e AI.',
    categories: [
      {
        title: 'Disegnare',
        items: [
          {
            title: 'Creare un diagramma',
            body: [
              'Scegli il «Tipo di diagramma» e disegna nell’«Editor del diagramma». Ogni elemento selezionato si modifica dal suo pannello.',
              'Per la vista usa «Ingrandisci», «Riduci», «Zoom al 100%» e «Adatta il diagramma alla vista».',
            ],
          },
          {
            title: 'Copiare e cancellare',
            body: [
              'Ctrl+C copia, Ctrl+X taglia, Ctrl+V incolla. «Elimina selezione» (tasto Canc) toglie ciò che è selezionato.',
              '«Annulla» e «Ripeti» tornano indietro e avanti nelle modifiche.',
            ],
          },
        ],
      },
      {
        title: 'Salvare e AI',
        items: [
          {
            title: 'Salvare il diagramma',
            body: [
              '«Inserisci in allegati» salva il diagramma come immagine negli allegati, dove lo ritrovi anche da Impostazioni → Allegati.',
            ],
          },
          {
            title: 'Diagramma con AI',
            body: [
              '«Diagramma con AI» crea un diagramma a partire dalla tua descrizione. La proposta si applica solo se la confermi.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'notes',
    title: 'Note adesive',
    summary: 'Post-it colorati per appunti, allegati e tag.',
    categories: [
      {
        title: 'Scrivere le note',
        items: [
          {
            title: 'Creare e modificare',
            body: [
              'Ogni nota è un post-it con titolo e testo. Clicca il testo o «Modifica nota» per scrivere; «Modifica il titolo» cambia solo il titolo.',
              'Il colore si sceglie dal selettore «Colore», utile per separare argomenti diversi.',
            ],
          },
          {
            title: 'Tag',
            body: [
              'Aggiungi tag dal campo «Tag». Poi puoi cercarli nella ricerca globale con «#» davanti al nome del tag.',
            ],
          },
          {
            title: 'Allegati e catture',
            body: [
              '«Allega file» aggiunge un file alla nota. «Allegati» mostra quelli già presenti.',
              'Le catture dello schermo fatte dal menu di cattura finiscono negli allegati della nota.',
            ],
          },
        ],
      },
      {
        title: 'Azioni',
        items: [
          {
            title: 'Trasformare in task',
            body: [
              '«Trasforma in task» crea un task con il testo della nota e i suoi allegati, pronto da completare.',
            ],
          },
          {
            title: 'Post-it sul desktop',
            body: [
              '«Mostra come post-it sul desktop» apre la nota in una finestra piccola sopra le altre. «Chiudi il post-it» la nasconde senza cancellarla.',
            ],
          },
          {
            title: 'Eliminare',
            body: [
              '«Sposta nel cestino» toglie la nota dalla lista e la mette nel Cestino. Da lì puoi recuperarla o eliminarla per sempre.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'email',
    title: 'Email',
    summary: 'Posta, bozze con AI e rubrica.',
    categories: [
      {
        title: 'Posta',
        items: [
          {
            title: 'Collegare una casella',
            body: [
              'Aggiungi una casella inserendo indirizzo, server IMAP (ricezione) e SMTP (invio). La password viene cifrata sul computer e non entra nel backup.',
              'Le email arrivate compaiono in «Ricevute»; quelle inviate in «Inviate». Le non lette sono in grassetto e il numero compare anche sulla voce Email della barra laterale.',
            ],
          },
          {
            title: 'Leggere e cercare',
            body: [
              'Clicca un’email per aprirla. «Cerca nelle email» filtra la lista per testo, mittente e oggetto.',
              'Un’email si collega a un task, una nota o un documento, così la ritrovi dal lavoro collegato.',
            ],
          },
          {
            title: 'Inviare',
            body: [
              'Scrivi la risposta nel riquadro «La tua risposta» e invia. L’app chiede conferma prima: l’email non parte da sola.',
            ],
          },
        ],
      },
      {
        title: 'Bozze con AI',
        items: [
          {
            title: 'Scrivere una bozza',
            body: [
              'Nella scheda Bozze AI scegli il «Tono» e la «Lingua», poi descrivi il contenuto nelle «Istruzioni».',
              'Con «Struttura» e «Modalità» scegli come impostare la bozza. Le bozze si salvano con titolo e tag.',
            ],
          },
          {
            title: 'Controllare e rifinire',
            body: [
              '«Esito dei controlli» segnala se la bozza rispetta le preferenze di Impostazioni → Email: testo extra e termini vietati.',
              'Con «Rifinisci con AI» l’AI corregge il testo e propone l’oggetto. Il risultato sostituisce il testo solo se lo applichi.',
            ],
          },
          {
            title: 'Riassumere e rispondere',
            body: [
              'Su una conversazione di almeno due email, «Riassumi» produce un riassunto dei punti emersi.',
              '«Bozza di risposta» prepara una risposta da rivedere. Non invia nulla.',
            ],
          },
        ],
      },
      {
        title: 'Rubrica',
        items: [
          {
            title: 'Contatti',
            body: [
              'La scheda Rubrica raccoglie i contatti. Puoi importare un file CSV o vCard: le email già presenti vengono saltate.',
              'Nella riunione e nel calendario puoi scegliere i colleghi direttamente dalla rubrica.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'docs',
    title: 'Documenti',
    summary: 'Documenti Markdown, cartelle, repository e AI.',
    categories: [
      {
        title: 'Scrivere',
        items: [
          {
            title: 'Creare e organizzare',
            body: [
              'Crea un documento e scrivi in Markdown: titoli con #, elenchi con -, grassetto con **testo**.',
              'Le «Cartelle» raggruppano i documenti. Spostare un documento in una cartella cambia solo l’ordine visivo, non il contenuto.',
            ],
          },
          {
            title: 'Immagini',
            body: [
              'Incolla, trascina o scegli un’immagine: viene salvata con il documento e resta visibile nel testo.',
            ],
          },
          {
            title: 'Esportare',
            body: [
              '«Esporta PDF» crea un PDF impaginato da scegliere dove salvarlo. L’export in Markdown salva il testo così com’è.',
            ],
          },
        ],
      },
      {
        title: 'Repository',
        items: [
          {
            title: 'Documenti della cartella di lavoro',
            body: [
              'La scheda Repository mostra README e file Markdown della cartella di lavoro. Puoi leggerli in anteprima e modificarli, con le stesse regole di salvataggio dell’IDE.',
            ],
          },
        ],
      },
      {
        title: 'Con l’AI',
        items: [
          {
            title: 'Barra AI',
            body: [
              'La barra AI riscrive, corregge o riassume il documento. Se selezioni un pezzo di testo, il comando lavora solo su quello.',
              'Il risultato compare in un pannello. Copialo o sostituiscilo a mano: l’app non modifica il documento da sola.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'git',
    title: 'Git',
    summary: 'Repo, modifiche, commit, rami, cronologia, GitHub e strumenti avanzati.',
    categories: [
      {
        title: 'Repo',
        items: [
          {
            title: 'Aggiungere o creare una repo',
            body: [
              '«Aggiungi repository» collega una repo già presente sul computer. «Nuova repo» la crea: «Clona» da un URL, «crea sul computer» una repo vuota, «crea solo su GitHub» una repo remota.',
              'Ogni repo ha descrizione e tag, che si modificano dai suoi dettagli.',
            ],
          },
          {
            title: 'Cambiare repo',
            body: [
              '«Cambia repo» riporta all’elenco o passa a un’altra repo. La repo aperta diventa la cartella di lavoro.',
            ],
          },
        ],
      },
      {
        title: 'Modifiche e commit',
        items: [
          {
            title: 'Mettere in stage e fare il commit',
            body: [
              'La scheda Modifiche elenca i file cambiati. «Metti in stage» prepara un file; «Metti tutto in stage» prepara l’intero elenco.',
              'Clicca un file per vederne il diff: puoi mettere in stage o scartare un singolo blocco di modifiche.',
              'Scrivi il messaggio di commit e confermalo. Con il controllo Conventional Commits attivo in Impostazioni → Git, il messaggio deve rispettarne il formato.',
            ],
          },
          {
            title: 'Scrivere il messaggio',
            body: [
              'Puoi usare i modelli (feat, fix, docs…), la «Guida alla scrittura» oppure il suggerimento AI.',
              'Il suggerimento AI ti mostra prima cosa viene inviato. I file segreti non vengono inviati.',
            ],
          },
          {
            title: 'Scartare ed eliminare',
            body: [
              '«Scarta le modifiche» riporta il file all’ultimo commit: l’operazione non si annulla. «Elimina il file» lo toglie dalla cartella.',
            ],
          },
        ],
      },
      {
        title: 'Sincronizzare, rami e cronologia',
        items: [
          {
            title: 'Sincronizza',
            body: [
              'Il menu «Sincronizza» in alto fa «Fetch» (scarica le novità senza toccare i file), «Pull» (le integra) e «Push» (invia i tuoi commit).',
              'Durante l’operazione compare «Avanzamento del push» con i passi, incluso l’eventuale hook pre-push.',
            ],
          },
          {
            title: 'Rami, stash e merge',
            body: [
              'Nella scheda Rami crei, cambi, rinomini o elimini un ramo. Lo stash mette da parte le modifiche per riprenderle dopo.',
              '«Merge locale» unisce un ramo in un altro sul tuo computer, mostrando prima cosa cambierà.',
            ],
          },
          {
            title: 'Cronologia',
            body: [
              'La cronologia mostra i commit con il grafo dei rami. Su un commit puoi fare «cherry-pick» o «revert».',
            ],
          },
        ],
      },
      {
        title: 'Hook, GitHub e strumenti avanzati',
        items: [
          {
            title: 'Hook',
            body: [
              'Gli hook pre-commit e pre-push sono script che Git esegue prima di un commit o di un push. Li approvi per repo; se il loro contenuto cambia, l’app chiede di nuovo la conferma.',
            ],
          },
          {
            title: 'GitHub',
            body: [
              'Con un token GitHub in Impostazioni → Git vedi pull request, issue, Actions e release. Da una issue «Crea ramo e task» apre il ramo e un task collegato.',
              'La revisione AI analizza il diff e segnala problemi; i commenti si pubblicano sulla pull request solo dopo conferma.',
            ],
          },
          {
            title: 'Altri strumenti',
            body: [
              'Pacchetti mostra dipendenze e aggiornamenti; Audit cerca vulnerabilità; Release crea tag e note di rilascio; Rebase guida il riordino dei commit.',
              'Env gestisce i file .env e Ignore il .gitignore; Planning apre il percorso di pianificazione sulla repo.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'claude',
    title: 'Claude',
    summary: 'Claude Code nel terminale e la sua configurazione.',
    categories: [
      {
        title: 'Avviare Claude Code',
        items: [
          {
            title: 'Avvio',
            body: [
              'Scegli la cartella e premi «Avvia»: Claude Code parte nel terminale integrato. Non parte da solo quando apri la sezione.',
              'Con «Nuova istanza» apri un’altra sessione in parallelo, ognuna nel suo terminale.',
            ],
          },
          {
            title: 'Requisiti',
            body: [
              'Serve il programma Claude Code installato e raggiungibile dal sistema. Se manca, l’app lo segnala con un messaggio.',
            ],
          },
        ],
      },
      {
        title: 'Configurazione',
        items: [
          {
            title: 'Impostazioni repo e configurazione generale',
            body: [
              '«Impostazioni repo» modifica i file Claude della repo: CLAUDE.md, impostazioni, comandi, agenti, hook e server MCP.',
              '«Configurazione generale» fa lo stesso per la cartella ~/.claude, valida per tutti i progetti.',
            ],
          },
          {
            title: 'Salvare',
            body: [
              'Le modifiche si scrivono solo quando premi «Salva». Il formato dei file viene controllato prima: un JSON non valido non viene salvato.',
            ],
          },
        ],
      },
      {
        title: 'Memoria e sessioni',
        items: [
          {
            title: 'Sola lettura',
            body: [
              'Le schede «Memoria» e «Sessioni» mostrano ciò che Claude Code ha memorizzato e le conversazioni salvate.',
              'Una sessione si può eliminare; l’operazione chiede conferma e non si annulla.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'ide',
    title: 'IDE',
    summary: 'Editor di file, ricerca nella cartella, script e assistente AI.',
    categories: [
      {
        title: 'Editor',
        items: [
          {
            title: 'Aprire file e cartelle',
            body: [
              'Scegli una cartella: l’elenco a sinistra mostra i file. Clicca un file per aprirlo in una scheda; le schede restano aperte anche al riavvio.',
              'Clic destro su un file o una cartella: «Copia», «Incolla», «Rinomina», «Elimina» (nel cestino del sistema, con conferma).',
            ],
          },
          {
            title: 'Salvare',
            body: [
              'Il pulsante Salva (Ctrl+S) scrive il file. Se il file è cambiato su disco da un altro programma, l’app non lo sovrascrive: scegli «Ricarica da disco».',
            ],
          },
          {
            title: 'Cercare nel file',
            body: [
              'Ctrl+F apre la barra di ricerca nel file. Le opzioni «Maiuscole/minuscole», «Parola intera» ed «Espressione regolare» cambiano il modo di cercare.',
              'Con «Sostituisci» cambi la corrispondenza trovata; con «Sostituisci tutto» cambi tutte quelle del file.',
            ],
          },
          {
            title: 'Cercare nella cartella',
            body: [
              'La ricerca nella cartella cerca e sostituisce in tutti i file, con le stesse opzioni.',
              'Le corrispondenze sono raggruppate per file; cliccane una per aprire il file alla riga giusta.',
            ],
          },
        ],
      },
      {
        title: 'Script e terminali',
        items: [
          {
            title: 'Lanciare uno script',
            body: [
              'Il pannello «Terminali» elenca gli script del progetto (per esempio dev, build, test). Cliccane uno per avviarlo in un nuovo terminale.',
              '«Nuova shell» apre una shell nella cartella dell’IDE, anche senza script.',
              'Chiudere un terminale con un processo ancora in corso chiede conferma.',
            ],
          },
        ],
      },
      {
        title: 'Assistente AI',
        items: [
          {
            title: 'Modifica con AI',
            body: [
              'Nella scheda Modifica descrivi il cambiamento: l’AI propone una modifica sotto forma di diff. «Applica» la scrive nell’editor; «Scarta» non cambia nulla.',
            ],
          },
          {
            title: 'Revisione e revisioni salvate',
            body: [
              'Nella scheda Revisione l’AI analizza il file o la selezione e segnala problemi.',
              'Le revisioni utili si salvano e le ritrovi nella scheda «Revisioni salvate».',
            ],
          },
        ],
      },
      {
        title: 'Altri programmi',
        items: [
          {
            title: 'Aprire in altri programmi',
            body: [
              '«Apri in VS Code» apre la cartella in Visual Studio Code. «Apri Claude Code a destra» avvia Claude Code su questa cartella.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'terminal',
    title: 'Terminale',
    summary: 'Un terminale vero nella cartella di lavoro.',
    categories: [
      {
        title: 'Usare il terminale',
        items: [
          {
            title: 'Schede',
            body: [
              'Il terminale apre la shell del sistema nella cartella di lavoro. Con «+» aggiungi una scheda; clicca una scheda per passare da una all’altra.',
              'Ogni scheda è un processo separato. Chiudere una scheda con un processo in corso chiede conferma.',
            ],
          },
          {
            title: 'Come un normale terminale',
            body: [
              'Puoi scrivere comandi, incollare testo e usare le frecce per richiamare i comandi precedenti.',
              'L’output scorre; per tornare indietro usa la rotellina del mouse.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'browser',
    title: 'Browser',
    summary: 'Browser interno con schede, siti fissati e comandi rapidi.',
    categories: [
      {
        title: 'Navigare',
        items: [
          {
            title: 'Schede e indirizzi',
            body: [
              'Scrivi un indirizzo nella barra in alto e premi invio. Ogni pagina ha la sua scheda; i link dell’app si aprono qui.',
              'Il browser conserva gli accessi: un sito su cui hai già fatto login resta collegato.',
            ],
          },
          {
            title: 'Comandi nella barra',
            body: [
              'Scrivi «/search testo» per cercare su Google senza digitare l’indirizzo.',
              'Scrivi «/ai domanda» per chiedere la domanda all’assistente AI in una nuova conversazione.',
            ],
          },
        ],
      },
      {
        title: 'Siti fissati',
        items: [
          {
            title: 'Fissare un sito in barra laterale',
            body: [
              'In Impostazioni → Browser fissi un sito e scegli la sua icona. Il sito compare nella barra laterale e lo apri con un clic.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'planning',
    title: 'Planning',
    summary: 'Pianificare una modifica al codice, dai requisiti al codice finito.',
    categories: [
      {
        title: 'Le fasi',
        items: [
          {
            title: 'Contesto',
            body: [
              'Il primo passo legge il progetto da solo e scrive CONTEXT.md: architettura, comandi e regole. Non serve fare nulla; se la scrittura fallisce, premi «Riprova».',
              'Il file sta nella cartella del planning e le fasi successive dell’AI lo leggono. Lo trovi in «Mostra CONTEXT.md».',
            ],
          },
          {
            title: 'Attesa',
            body: [
              'Mentre l’AI ragiona compare un Dino runner: salta con spazio, freccia su o un clic.',
              '«Ferma il gioco» lo chiude per quella richiesta; alla richiesta successiva torna.',
            ],
          },
          {
            title: 'Scarta e cancella tutto',
            body: [
              '«Scarta», accanto a «Stoppa / Salva e esci», elimina i file che il planning ha creato nella repository. I file che hai modificato dopo la scrittura restano.',
              'In «Altro» c’è «Cancella tutto»: elimina la cartella .devhub della repository, con tutti i planning. Entrambe le azioni chiedono conferma.',
            ],
          },
          {
            title: 'Requisiti',
            body: [
              'Descrivi cosa vuoi ottenere nel passo «Requisiti», poi premi «Controlla con AI»: l’AI segnala ambiguità e lacune senza modificare nulla.',
              'Puoi allegare file, anche PDF: il sistema crea un «RECAP.md» con il riassunto degli allegati.',
            ],
          },
          {
            title: 'Domande e piano',
            body: [
              'L’AI fa domande sul codice e sui tuoi obiettivi. Le risposte entrano nel piano.',
              'Il piano viene scritto in documenti (PLAN, TODO, TESTING). Li rivedi nell’«Anteprima» e li approvi prima di proseguire.',
            ],
          },
          {
            title: 'Esecuzione',
            body: [
              'I task del TODO si eseguono uno alla volta, su un ramo dedicato della repo. Ogni task mostra lo stato: «Da fare», «In esecuzione», «Terminato» o «Richiede azione utente».',
              'Pacchetti e script vengono confermati uno per uno: il planning non lancia nulla che tu non abbia approvato.',
            ],
          },
          {
            title: 'Chiusura',
            body: [
              'Alla fine il planning chiede di validare i test (TESTING) e aggiorna CLAUDE.md e README.',
              'Chiudendo scegli quali documenti tenere nel progetto e quali archiviare.',
            ],
          },
        ],
      },
      {
        title: 'Lista e archivio',
        items: [
          {
            title: 'Planning in corso e conclusi',
            body: [
              'La lista «Planning in corso» mostra quelli da riprendere, con la loro fase. I conclusi finiscono in «Conclusi e archiviati (sola lettura)».',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'backup',
    title: 'Backup',
    summary: 'Archivi ZIP con password, per conservare file e cartelle.',
    categories: [
      {
        title: 'Comprimere ed estrarre',
        items: [
          {
            title: 'Comprimere',
            body: [
              'Scegli la cartella o i file da comprimere e una password, poi premi «Comprimi».',
              'Conserva la password separata dall’archivio: senza, lo ZIP non si apre.',
            ],
          },
          {
            title: 'Estrarre',
            body: [
              'Scegli lo ZIP e premi «Estrai». Il contenuto va in una cartella nuova con il nome dell’archivio, così non sovrascrive nulla.',
            ],
          },
          {
            title: 'Escludere cartelle pesanti',
            body: [
              'Cartelle come node_modules, cache e build vengono escluse di default. Per aggiungerne altre usa i pattern glob, per esempio «*.log».',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'tools',
    title: 'Strumenti',
    summary: 'Strumenti per sviluppatori: tutto avviene sul computer.',
    categories: [
      {
        title: 'Testo e dati',
        items: [
          {
            title: 'JSON',
            body: [
              'Incolla un JSON: «Formatta» lo indenta, «Minifica» lo comprime, «Ordina chiavi» ordina i campi. Con «Albero» lo navighi aprendo i nodi.',
              'La scheda «Cerca» trova un valore; «Query SQL» interroga il JSON, e il risultato si esporta in CSV.',
            ],
          },
          {
            title: 'Conversione formati',
            body: [
              'Converte tra JSON, CSV, YAML e XML in tutte le combinazioni, incollando testo o caricando un file.',
            ],
          },
          {
            title: 'Validatori',
            body: ['Controlla la sintassi di YAML, XML, HTML e SQL. Gli errori indicano riga e colonna.'],
          },
          {
            title: 'Confronto testi e maiuscole',
            body: [
              '«Confronto testi» mostra le differenze riga per riga tra due testi. «Maiuscole/stili» converte un testo in camelCase, snake_case, PascalCase e altri formati.',
            ],
          },
          {
            title: 'Generatore di testo',
            body: [
              'Genera testo segnaposto (Lorem ipsum o in italiano) per parole, frasi o paragrafi, nel numero che scegli.',
            ],
          },
        ],
      },
      {
        title: 'Codifiche, sicurezza e altri',
        items: [
          {
            title: 'Base64, URL, JWT, timestamp',
            body: [
              'Codifica e decodifica Base64 e URL, leggi il contenuto di un JWT, converti i timestamp in date.',
            ],
          },
          {
            title: 'UUID, password e hash',
            body: ['Genera UUID e password casuali. Hash calcola l’impronta di un testo o di un file.'],
          },
          {
            title: 'Regex, colori, QR code',
            body: [
              'Prova un’espressione regolare su un testo, con l’aiuto dell’AI per scriverla. Il convertitore colori passa tra formati come HEX e RGB. Il QR code crea un codice da un testo o un link.',
            ],
          },
          {
            title: 'Cronologia appunti',
            body: [
              'Tiene gli ultimi testi copiati, per ricopiarli. Le password e i token riconosciuti non vengono salvati.',
            ],
          },
        ],
      },
      {
        title: 'Sottosezioni',
        items: [
          {
            title: 'Snippets, Prompt, API, SQL',
            body: [
              'Snippets: frammenti di JavaScript eseguibili, con un limite di tempo. Prompt: una libreria di prompt con variabili e controllo AI. API: richieste HTTP salvate, con collezioni, ambienti e mock server. SQL: query su SQLite, CSV, PostgreSQL, MySQL e SQL Server.',
            ],
          },
          {
            title: 'Presentazioni, Musica, Node.js, Porte, Docker',
            body: [
              'Presentazioni: ogni file Markdown diventa una presentazione, con slide separate da una riga «---». Musica: riproduce gli mp3 di una cartella. Node.js: installa e cambia versione. Porte locali: mostra cosa usa una porta. Docker: immagini e container.',
            ],
          },
          {
            title: 'Accesso remoto',
            body: [
              'Mostra un QR code: scansionalo col telefono sulla stessa rete. Dal telefono leggi e modifichi task, note, email e allarmi, e invii testo o file al computer. Il codice di accesso (nel QR) si può disattivare con la casella «Richiedi il codice di accesso», ma allora chiunque sulla rete può entrare: usala solo su reti private.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'settings',
    title: 'Impostazioni',
    summary: 'Preferenze per categoria, dati, cestino e aggiornamenti.',
    categories: [
      {
        title: 'Preferenze',
        items: [
          {
            title: 'Le categorie',
            body: [
              'Aspetto, Generale, Sidebar, Barra, Browser, Notifiche, Scorciatoie, Calendario, Intelligenza artificiale, Email, Trascrizione, Git, Dati e backup, Allegati e Cestino. Ogni categoria è una voce del menu a sinistra.',
            ],
          },
          {
            title: 'Aspetto',
            body: [
              'Tema scuro, chiaro, Notte o personalizzato; colore principale; temi stagionali che cambiano il colore nei periodi di festa.',
            ],
          },
          {
            title: 'Sidebar',
            body: [
              'Le frecce su e giù riordinano le sezioni; «Nascondi» le toglie dalla barra senza cancellarle; con il nome puoi rinominarle. Dashboard, Bacheca, Strumenti, Aiuto e Impostazioni restano fisse. Ogni strumento si può spostare nella barra laterale (pulsante dedicato) e riportare in Strumenti; l’ordine degli strumenti in Strumenti si cambia con «Ordina e sposta».',
            ],
          },
          {
            title: 'Barra di sistema',
            body: [
              'La barra è una striscia sul bordo dello schermo con orologio, Git, appunti, musica, timer e cattura. Scegli moduli e schermo in Impostazioni → Barra.',
            ],
          },
        ],
      },
      {
        title: 'Dati e cestino',
        items: [
          {
            title: 'Dati e backup',
            body: [
              'Qui vedi la cartella dei dati e crei il backup, che copia tutti i dati dell’app in un archivio protetto.',
              '«Elimina dati» cancella per sempre la cartella dei dati e ricarica l’app: usalo solo se sai cosa stai facendo.',
            ],
          },
          {
            title: 'Cestino',
            body: [
              'Gli elementi eliminati vanno nel Cestino. Da lì puoi recuperarli o eliminarli per sempre.',
            ],
          },
          {
            title: 'Aggiornamenti e novità',
            body: [
              'L’app controlla le nuove versioni. Le novità di ogni versione sono in Impostazioni → Generale, nella sezione «Novità e versioni».',
            ],
          },
        ],
      },
    ],
  },
]
