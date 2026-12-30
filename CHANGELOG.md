# Changelog

## [0.9.7] - 2026-12-30

- Intelligenza artificiale: due nuovi motori locali, senza chiave API e senza dati che escono dal computer. «LM Studio» usa un server già avviato con il modello caricato. «Modello integrato» scarica e avvia da solo llama.cpp con un modello GGUF (predefinito Qwen2.5-Coder 3B; si può usare anche un altro modello GGUF da un indirizzo https).
- Intelligenza artificiale: per i motori locali si scelgono la finestra di contesto in token e il tempo massimo per risposta in minuti.
- Intelligenza artificiale: con i motori locali PDF e immagini non si inviano; l'app lo dice e suggerisce l'API.
- Git: prima di ogni suggerimento del messaggio di commit compare il riepilogo con motore, token stimati in ingresso e in risposta, file inviati ed esclusi. Con un motore locale il diff si riduce da solo per rientrare nel contesto, e se non basta l'app lo segnala.
- Strumenti: ogni strumento si può spostare dal menu di Strumenti alla barra laterale e viceversa. Si ordinano sia nel menu di Strumenti («Ordina e sposta») sia in Impostazioni → Sidebar.

## [0.9.6] - 2026-12-30

- Accesso remoto: nuova casella «Richiedi il codice di accesso». Se la tolgi, il telefono si collega con il solo indirizzo, senza codice nel QR; il banner avvisa che chiunque sulla rete può entrare. Con il codice spento «Scollega» non è disponibile.
- Accesso remoto: la pagina del telefono e del secondo PC mostra la percentuale di avanzamento quando scarichi un file dalla cartella di scambio, con i pulsanti Pausa, Riprendi e Annulla.
- Claude: su Windows Claude Code installato dopo l'avvio di Dev Hub viene trovato senza riavviare l'app. Il PATH si rilegge dal registro prima del controllo, e «Riprova» funziona anche per Planning, IDE e avvio del terminale Claude.

## [0.9.5] - 2026-12-22

- Planning: il primo passo di ogni planning è «Contesto». L'app legge il progetto (struttura, file di configurazione, README) e scrive da sola CONTEXT.md con architettura, comandi e regole; le fasi successive dell'AI lo leggono. Il passo si riscrive tornando indietro, finché non è iniziata l'esecuzione. I planning già aperti non cambiano.
- Planning: mentre l'AI ragiona compare un Dino runner (salto con spazio, freccia su o clic). Si ferma con «Ferma il gioco», e alla richiesta successiva torna.
- Planning: la scrittura dell'AI non ridisegna più la vista a ogni parola: il testo in arrivo si aggiorna a blocchi, e il gioco scorre con passo fisso. Si riducono gli scatti durante la scrittura.
- Planning: nuovo pulsante «Scarta» accanto a «Stoppa / Salva e esci», che elimina i file creati dal planning nella repository (con conferma; i file modificati dopo la scrittura restano). In «Altro», «Cancella tutto» elimina la cartella `.devhub` della repository, dopo conferma.

## [0.9.4] - 2026-12-22

- Barra laterale: la voce Calendario mostra i minuti che mancano al prossimo evento di oggi. Ferie, permessi, festivi ed eventi importati da Google Calendar non contano; il badge compare solo se c'è un evento ancora da iniziare.
- Barra laterale: la voce Browser mostra il numero di schede libere aperte; le schede dei siti fissati non vengono contate.
- Barra laterale: la voce Note adesive mostra quante note non cestinate scadono oggi.
- Barra di sistema: il prossimo evento non considera più ferie, permessi, festivi ed eventi importati da Google Calendar.
- Allarmi: nuova sezione Pomodoro con durate di lavoro, pausa breve e pausa lunga configurabili, da avviare con un clic. Le durate restano salvate su questo computer e la sezione è descritta in Aiuto.
- Allarmi: in cima alla pagina compare l'elenco dei countdown in corso, con il conteggio sempre visibile.
- Allarmi: i pulsanti dei countdown (pausa, +1 minuto, riavvio) sono icone con suggerimento e non vanno più a capo.
- Dashboard: i grafici usano il colore primario scelto in Aspetto; le serie successive alla prima cambiano solo tonalità.
- Calendario (Impostazioni del Planner): per ogni giorno si può impostare un inizio ritardato, accanto all'uscita anticipata. Orari incoerenti (per esempio fine prima dell'inizio) non si salvano finché non vengono corretti, con un messaggio che indica il problema.
- Calendario: ferie e festivi coprono tutta la colonna del giorno; un permesso oscura solo le ore che copre. Fuori dall'orario di lavoro non si sposta nulla e non si mostrano le ore inesistenti.
- Calendario: un permesso può iniziare anche fuori dall'orario di lavoro (per esempio un'entrata posticipata), purché inizi e finisca nello stesso giorno.
- Calendario: con le impostazioni predefinite non ci sono più eventi obbligatori di esempio (planning, stand-up, allineamenti); li aggiungi tu dalle impostazioni del Planner.
- Documentazione: la cartella `demo-dati/` contiene dati di prova (progetti, task, riunioni, trascrizioni e analisi) da usare come cartella dati; è esclusa da git tramite `.gitignore` e il README spiega come usarla.

## [0.9.3] - 2026-12-21

- Aiuto: nuova voce fissa in fondo alla barra laterale, sotto Strumenti. Spiega come usare ogni sezione dell'app, con le funzioni divise per categoria.
- Strumenti → Presentazioni: ogni file Markdown della cartella di lavoro diventa una presentazione. Le slide si separano con una riga `---`, le note del relatore restano nel presentatore. Pubblico su uno schermo secondario, presentatore con note, prossima slide e cronometro, commenti del team in una finestra separata. L'AI revisiona la presentazione, la modifica (con anteprima) o ne crea una nuova. L'anteprima della slide non si rimpicciolisce più con note o pannello AI lunghi.
- Strumenti → Conversione formati: converti tra JSON, CSV, YAML e XML in tutte le combinazioni, da testo incollato o da file. Tutto avviene sul computer.
- Musica: pulsante «Brano casuale» nella riga delle modalità di ripetizione, con un'icona per ognuna. Le frecce su e giù riordinano i brani; l'ordine resta salvato per ogni cartella, e «Ordine alfabetico» lo riporta com'era. Il brano in ascolto non si interrompe quando lo sposti.
- Barra di sistema: il menu Musica mostra di nuovo il brano in ascolto, anche dopo un cambio di brano nell'app.
- Barra di sistema: accanto all'icona Git compare il ramo della cartella di lavoro, solo se la cartella è una repo Git. L'orologio mostra il prossimo evento della giornata con il tempo che manca; il nome dell'evento si legge passando sopra l'orologio.
- Cronologia appunti: «Ignora password e token» riconosce anche i token di GitHub, Zoho, JWT e le chiavi di AI e cloud.
- Bacheca: il banner stagionale (per esempio Natale) non si schiaccia più quando la pagina è lunga.
- Calendario: riunioni e task non possono coincidere. Spostando una riunione sopra un task, il task si sposta nel primo spazio libero (anche in «Genera piano»); un task non va sopra una riunione.
- Riunioni: l'intestazione della riunione selezionata mostra anche il suo nome, dopo quello del progetto.
- Calendario: su ogni riunione c'è il pulsante «Riunione», che apre la riunione nella sezione Riunioni già selezionata (settimana, giorno, agenda).
- Riunioni: ogni riunione collegata a un evento del Planner con un link ha il pulsante «Apri il meet» nella lista.
- Calendario: nella vista Giorno gli eventi che si sovrappongono si dividono in colonne anche quando il blocco è allungato dall'altezza minima (eventi con link della call).
- Calendario: nella vista Giorno il titolo va a capo per intero, e il pulsante «Entra» della call non viene più tagliato.
- Calendario: nuove viste accanto alla settimana: Giorno, Mese, Agenda (14 giorni) e Ore per tipo (riepilogo della settimana). Il filtro Tutto / Riunioni / Task e la navigazione seguono la vista scelta. Export e import .ics sono nella riga dei filtri.
- Calendario: filtro «Tutto / Riunioni / Task» sopra la griglia. Con «Riunioni» i task non compaiono; con «Task» i meeting restano come slot «Occupato», senza titolo né call. Dal filtro si sceglie anche il tipo di slot da inserire, e «Altro» sta solo in «Tutto». Il pulsante Google è nel gruppo dei filtri.
- Calendario: gli eventi obbligatori si modificano cliccandoli (titolo, orari, link della call) per la sola settimana; «Ripristina l'originale» annulla la modifica.
- Meeting programmati: dalla lista «Programmati» della schermata Meeting puoi modificare un meeting con l'icona matita, nello stesso form della creazione. Vale per la settimana corrente e per le future.
- Obbligatori ricorrenti: nella schermata Meeting, «Eventi fissi/bloccati settimanali» ha la matita per modificare titolo, giorno, orari e link. Le settimane passate già registrate mantengono gli orari precedenti.
- Calendario: in ogni vista (Giorno, Mese, Agenda, Ore per tipo) c'è il selettore della settimana come nella Settimana: precedente, «Oggi», successiva.
- Calendario: nel riepilogo della settimana ogni totale ha un colore diverso, e la sua etichetta usa lo stesso colore.
- Meeting: il titolo «Eventi Programmati» mostra le ore totali dei meeting della settimana selezionata.
- Meeting: «Eventi Programmati» mostra solo i meeting della settimana selezionata.
- Calendario: ogni evento si modifica ed elimina, anche se passato o di una settimana passata. Nelle settimane passate le riunioni e i task spostati trovano posto in tutta la settimana. Ferie e permessi passati si inseriscono e si tolgono; le liste Ferie/Permessi e Meeting mostrano tutte le settimane. Retrospettiva e totali si ricalcolano dagli eventi attuali.
- Posta: il numero di email non lette compare sulla scheda Posta, oltre che sulla voce Email della barra laterale. Alla prima sincronizzazione di una casella la posta già presente non conta più come nuova.
- Barra di sistema: con un brano in riproduzione, l'icona Musica mostra l'equalizzatore animato e il titolo nel tooltip.
- Finestra su Windows: il doppio clic sulla barra del titolo massimizza e ripristina in modo coerente, come in Windows 11.

## [0.9.2] - 2026-12-20

- Strumenti → Node.js: pnpm e yarn si installano con una versione di Node già presente, con un solo pulsante. Su Windows c'è «Aggiorna PATH», che rilegge il PATH dal sistema senza riavviare Dev Hub: pnpm e Node installati con l'app aperta si trovano subito.
- Strumenti → Node.js: per la versione di Node scelta si controllano npm, pnpm e yarn e, se c'è una versione più recente della stessa serie, si propone l'aggiornamento. Si può anche saltare.
- Strumenti → Node.js: con nvm su Linux e macOS l'elenco delle versioni installate tornava vuoto quando il comando era lento. Ora compare sempre, con la versione in uso.
- pnpm, npm e yarn installati dall'app ora si trovano anche dai comandi di Dev Hub (pacchetti di Git, audit, hook di commit): l'app usa quelli della versione predefinita di nvm, o della versione attiva su Windows.

## [0.9.1] - 2026-12-19

- Tema personalizzato: in Impostazioni → Aspetto puoi scegliere il colore di sfondo dell'app. Ci sono sette sfondi pronti (blu profondo, ardesia, bosco, bordeaux, ametista, carta e ghiaccio) oppure un colore a tua scelta. Superfici, bordi e testi si adattano da soli, e il tema è scuro o chiaro secondo il colore scelto.
- Indicatore di registrazione delle riunioni: mentre registri una riunione, la barra di sistema (se è attiva) mostra un pallino rosso con il tempo trascorso, il tasto Ferma e il tasto «Vai alla riunione», che apre subito la riunione registrata. Compare solo durante una registrazione e non serve su Linux, dove la registrazione non è disponibile.
- La registrazione non si interrompe più quando cambi sezione: puoi lavorare in altre parti dell'app e fermarla quando vuoi.
- Dalla barra di sistema puoi aprire tutte le sezioni e le sottosezioni di Impostazioni da un menu con ricerca. Le icone che non entrano nella barra finiscono nel menu «Altre».
- I menu della barra si aprono subito, perché restano pronti dopo la prima apertura, e usano lo stesso pannello del menu del tasto destro. Il menu del robottino elenca anche i terminali aperti.
- Correzioni: le finestre senza cornice hanno gli angoli squadrati come il resto dell’app; le impostazioni non si allargano più oltre la loro colonna; il fumetto del robottino resta dentro la barra laterale e non si sovrappone più alla pagina del browser.

## [0.9.0] - 2026-12-18

- Nuova barra di sistema (Impostazioni → Barra): una striscia sottile con i comandi che scegli, su uno dei quattro bordi dello schermo, con spessore e schermo a scelta (anche tutti gli schermi). Non sta sopra le altre finestre, così non copre la barra del titolo né i pulsanti. Ci sono il menu veloce, le catture, il contagocce, la musica e le note. Alcune icone aprono un piccolo menu accanto alla barra con azioni rapide e un tasto per la sezione: la cronologia appunti (copia ed elimina), gli eventi di oggi (apre il calendario o la call Meet), con l’orario in barra come modulo dedicato, il menu Git con commit, fetch, pull e push, e le notifiche del robottino (spente, di sistema o nel fumetto), che ora elencano anche le ultime notifiche. Ci sono nuovi menu per la cattura (porzione, tutti gli schermi o le catture), la musica con il brano in riproduzione e i comandi, e il timer rapido con i tempi pronti. L'orologio mostra il prossimo evento di oggi e la cronologia appunti si può cercare. È spenta di default.
- Commit di Git per tipo di file, anche senza AI: il pulsante «Suggerisci senza AI» raggruppa i file in stage che non sono codice (documentazione, configurazione, dipendenze, dati e immagini) e propone un commit per tipo con un messaggio già pronto. Dopo un suggerimento AI, i file che l’AI non legge finiscono in commit proposti come questi, così non restano fuori.
- Modelli di commit: i modelli (Nuova funzione, Correzione…) inseriscono il testo come prima, e il pulsante «Guida alla scrittura» apre una finestra dove scegli tipo, ambito, titolo e descrizione, con suggerimenti in base ai file in stage e l’emoji da inserire. Tutto resta modificabile prima di inserire il messaggio.
- Nuova sezione Strumenti → Cronologia appunti: ritrovi tutto ciò che hai copiato su questo computer. Cerca tra le voci, fissa quelle importanti e rimettile negli appunti con un clic.
- Pausa e filtro password: puoi mettere in pausa la registrazione. Il filtro, attivo di default, non salva i testi che sembrano password; scegli quante voci conservare (25, 50, 100 o 200).
- La cronologia resta su questo computer: non entra nel backup né nella sincronizzazione. Svuota elimina le voci non fissate, previa conferma.

## [0.8.3] - 2026-12-17

- IDE: sull'albero dei file il tasto destro apre il menu con Copia, Incolla, Rinomina ed Elimina. Elimina sposta la voce nel cestino del sistema, previa conferma. Le schede aperte seguono le voci rinominate o spostate.
- Nuova sezione Impostazioni → Scorciatoie: puoi cambiare le combinazioni per cercare in tutta l’app e per avviare il menu veloce, e per i comandi di testo e codice: salvare, eseguire o inviare all’AI, cercare nel file e nel progetto, suggerimenti, grassetto e corsivo nelle note. Il campo registra i tasti che premi; Ripristina riporta quelle di fabbrica.
- Menu del tasto destro: stesso stile e stessa apertura animata del menu «Altro», in tutta l'app. Si apre subito, senza il ritardo della prima volta.

## [0.8.2] - 2026-12-16

- Robottino: una mascotte nella barra laterale, accanto a Chat AI. Si muove, cambia attività ogni pochi secondi e ogni dieci minuti dice una frase nel fumetto. Ascolta la musica con le cuffie e balla per tutta la durata del brano, e il fumetto indica il titolo in ascolto.
- Robottino nei punti utili: saluta alla schermata di avvio con frasi a tema con il periodo dell’anno, e in Bacheca e in Chat AI mostra un consiglio sull’app che cambia ogni 45 secondi o al clic.
- Impostazioni → Aspetto → Robottino: interruttori per il movimento, per gli avvisi nel fumetto invece che di sistema, e per le frasi periodiche.
- Avvisi: sveglie e promemoria passano dal sistema di notifiche dell’app. Con gli avvisi spenti non arriva nessun avviso, nemmeno le sveglie.
- Chat AI: la sezione si chiama ora così, nel titolo, nella barra e nel menu dell’icona.
- Impostazioni → Aspetto: l’anteprima mostra campi, schede, etichette, interruttori e voci di lista, come appaiono davvero nell’app.
- Scheda Pacchetti: il pulsante Esegui di uno script apre una finestra dove puoi scrivere argomenti extra (es. --port=3000) da passare allo script. Lasciando il campo vuoto parte solo lo script, come prima.
- Vulnerabilità: il controllo delle dipendenze ora funziona anche su Windows con pnpm, dove prima si fermava con «Impossibile trovare il percorso specificato».
- Commit con AI: il messaggio si basa solo sui file di codice in stage (JavaScript, TypeScript, HTML, CSS, Python, Java e altri linguaggi). Lockfile, Markdown, JSON e YAML, documenti Office, database, file .env e di configurazione non vengono mai inviati, e il riepilogo mostra cosa parte e cosa resta fuori.
- Pull request: gli assegnatari si scelgono dall’elenco dei collaboratori della repo, sia quando crei la pull request sia dopo, con la schermata dedicata che si apre dal pulsante Assegnatari di ogni riga.
- Revisione AI: il pulsante «Commenta sulla PR» pubblica il report completo come commento sulla pull request del ramo corrente. Mostra prima il testo esatto e chiede conferma; se il ramo non ha una PR aperta non invia nulla.
- Commit con AI: mentre l’AI analizza le modifiche la pagina resta bloccata, con un avviso ben visibile, così non fai clic su altro per sbaglio.
- IDE: suggerimenti mentre scrivi JavaScript e TypeScript. Compaiono le parole chiave come const, let e new, i nomi del file e, dopo il punto, i metodi e le proprietà di classi e oggetti. Ctrl+Spazio li apre a mano.
- IDE più veloce sui file grandi: l’evidenziazione del codice non rallenta più la scrittura, e schede aperte e posizione del cursore si salvano senza appesantire.

## [0.8.1] - 2026-12-15

- Eventi obbligatori: puoi inserire il link permanente della call (Meet, Teams…) su ogni evento fisso settimanale. Il link compare in ogni occorrenza del calendario, con il pulsante per entrare nella call, e nella finestra dell'evento.
- Barra laterale: Dashboard e Bacheca restano in alto, Strumenti in fondo, e non si possono nascondere né rinominare. Impostazioni è un'icona accanto ad Assistente AI.
- I contatori nella barra laterale: Terminale mostra le schede aperte, Email le email arrivate e non ancora viste, Allarmi le sveglie attive.
- Nell'IDE il pulsante Claude apre a destra Claude Code nella cartella del progetto, in una sola scheda. Il pannello resta aperto cambiando sezione, e la X lo chiude insieme a Claude (con conferma se è ancora in corso).
- Chiudere Terminale o Claude dalla barra laterale toglie anche la loro scheda.
- Riunioni: l'elenco ha un'altezza fissa e scorre, come le altre liste dell'app.
- Rimossa la barra Problemi dell'IDE.

## [0.8.0] - 2026-12-15

- Riunioni: il pulsante Registra cattura microfono e audio di sistema della riunione (solo Windows). Ferma conserva la registrazione: la trascrizione parte solo quando premi Trascrivi.
- La trascrizione è locale: il motore e il modello di trascrizione si scaricano una volta sola, dopo la tua conferma (circa 160 MB). L'audio non viene inviato a nessun servizio esterno.
- L'audio resta negli allegati, visibile in Impostazioni → Allegati, e si riproduce dalla trascrizione con play, pausa e barra di avanzamento. Eliminando la trascrizione si elimina anche il suo audio.
- Durante il download del motore compare una barra di avanzamento, e in caso di problemi di rete il messaggio è chiaro e in italiano.
- Impostazioni → Trascrizione: scegli il microfono da usare per le riunioni, il modello (Base più veloce, Small più preciso) e la lingua, oppure lascia che sia rilevata automaticamente. Se il microfono scelto non è collegato, l'app te lo segnala.
- Riunioni: la lista si filtra per data. Scegli Oggi, Ieri, Questa settimana, Settimana scorsa, Ultimi 30 giorni, Questo mese, Mese scorso oppure una data precisa.
- Per default la lista mostra solo le riunioni con almeno una trascrizione (PDF o registrazione). Togli «Solo con trascrizione» per vedere anche le altre.
- Accesso remoto: nella scelta dell'indirizzo vedi il nome della rete (Wi-Fi, Ethernet…). Gli adattatori virtuali (WSL, Hyper-V, Docker, VPN) finiscono in fondo e non vengono scelti da soli, perché il telefono di solito non li raggiunge: se ne scegli uno, l'app te lo segnala.
- Accesso remoto dal telefono: i titoli lunghi delle attività vanno a capo nello spazio disponibile.
- Docker → Immagini: il nome di ogni immagine ha più spazio e non viene più compresso.

## [0.7.1] - 2026-12-15

- Documenti: puoi raggruppare i documenti in cartelle, dalla colonna a sinistra. Crea, rinomina o elimina una cartella: i documenti che contiene restano nell’elenco. Non viene creato né spostato nessun file sul computer.
- Ogni documento si assegna a una cartella dal menu in alto nell’editor. Un nuovo documento nasce nella cartella aperta.
- La ricerca cerca in tutti i documenti, anche fuori dalla cartella aperta.
- Impostazioni: Sidebar e Browser sono due sezioni separate. Browser raccoglie i siti fissati e la pulizia di cookie e cache.
- Siti fissati: scegli l’icona da mostrare nella sidebar tra centinaia di icone, con ricerca per nome o parola chiave. Si cambia modificando il sito.
- Terminali: in Terminale, Claude e nell’IDE puoi aprire più terminali insieme, ognuno con la sua scheda. In Claude ogni istanza è separata; nell’IDE ogni script apre una scheda nuova.
- IDE: puoi nascondere l’esploratore dei file per dare più spazio al codice. «Torna alla radice» riporta le nuove cartelle alla radice del progetto.
- Sidebar: puoi rinominare le sezioni da Impostazioni → Sidebar. Il nome cambia solo su questo computer.
- Task: il pulsante «Rielabora» riscrive il titolo, la descrizione o un singolo sottotask con l’AI. Vedi la proposta, poi scegli «Applica» o «Scarta».
- Email: nuovo interruttore in Impostazioni → Email, «Scarica le immagini incorporate». Spento, al posto dell’immagine resta un segnaposto e l’immagine si scarica dagli allegati dell’email. Vale per le email scaricate da ora in poi.

## [0.7.0] - 2026-12-14

- Aspetto: nei periodi di festa il colore primario cambia da solo con la ricorrenza: Natale, Carnevale, Pasqua, Halloween ed Estate. Un interruttore in Impostazioni → Aspetto lo disattiva e riporta il tuo colore.
- Accanto al nome dell’app compare un’icona che ricorda la festa in corso.
- Dashboard e Bacheca mostrano una striscia decorativa della festa: a Natale un albero con le luci che lampeggiano. Le animazioni si fermano se il sistema chiede di ridurre il movimento.
- A Natale le icone della barra laterale cambiano colore a rotazione, come le luci di un albero. Disattivando i temi stagionali si fermano subito.
- La schermata di avvio mostra la scena del periodo in corso sopra il logo.
- Posta: se il server chiude la connessione durante la sincronizzazione, l’app mostra un messaggio chiaro invece di un errore tecnico, e non si blocca.

## [0.6.1] - 2026-12-14

- Musica: i pulsanti «<<» e «>>» spostano il brano di 10 secondi con un clic e, tenuti premuti, lo scorrono velocemente. Indietro riparte dal punto giusto invece che dall’inizio del brano.
- Musica: i pulsanti «−» e «+» regolano il volume accanto alla barra.
- Git: se la cartella di lavoro non è una repo, le funzioni Git si oscurano e compare «Inizializza qui git». Dopo l’inizializzazione si può collegare subito un remoto.
- Git: senza remoto «Sincronizza» e le sezioni GitHub (Release, Pull request, Issue, Actions) sono disattivate, con il pulsante «Collega remoto» per aggiungere «origin».
- Git: cambiando la cartella di lavoro, Git mostra la repo giusta anche se la sezione era chiusa. Inizializzare una cartella nuova non riapre più la repo precedente.
- Git: l’audit delle vulnerabilità funziona anche su Windows.
- Claude: gli hook di una repo usano solo gli script di quella repo. Quelli globali restano nella configurazione generale.
- All’avvio compare un’unica schermata di caricamento, che mostra «Pronto» per un secondo prima di aprire le viste.
- Browser: rimosso il pulsante degli strumenti per sviluppatori dalla barra. Resta «Ispeziona» nel menu del tasto destro.
- Impostazioni: la nuova sezione «Sidebar e Browser» raccoglie le impostazioni della barra laterale e del browser.

## [0.6.0] - 2026-12-14

- Strumenti → Musica: scegli una cartella con i tuoi MP3 e ascoltali mentre lavori, anche cambiando sezione. Ogni brano si sceglie dall’elenco.
- Musica: ripeti il brano corrente, tutta la playlist o nessuna delle due, e regola il volume. La cartella scelta si riapre da sola alla visita successiva.
- Musica nel menu dell’icona nell’area di notifica: brano precedente, riproduci o pausa, brano successivo. Si attivano in Impostazioni → Generale.
- Musica nella barra laterale, sotto la ricerca: precedente, riproduci o pausa e successivo. Con la barra chiusa resta solo riproduci o pausa.
- Calendario Google: le riunioni si importano dal giorno corrente in avanti (fino a un anno). Gli eventi passati spariscono e quelli che hai rifiutato non compaiono.
- Calendario Google: le riunioni ricorrenti (ogni giorno, ogni settimana nei giorni scelti, ogni mese o ogni anno) compaiono una per una, comprese le date modificate su Google.
- Link delle call: il link Google Meet importato dalle riunioni di Google Calendar non si rompe più. Dalla griglia del calendario si entra nella call con il pulsante «Entra», in basso a sinistra; sui blocchi stretti resta l’icona.

## [0.5.1] - 2026-12-14

- Calendario → Meeting: il link della call (Meet, Teams, Zoom…) si inserisce anche nel form «Meeting» e resta salvato anche dopo la chiusura dell’app. Prima, in alcuni casi, il link andava perso senza avviso.
- Riunioni: accanto ad «Aggiungi avviso» c’è «Cerca avvisi con AI», che legge il PDF e crea gli avvisi su decisioni, richieste nuove o cambiate.
- Riunioni: il testo del PDF sta in un riquadro di altezza fissa, nascosto di default e mostrabile con «Mostra testo», e ha una ricerca che evidenzia le parole.
- Git: la proposta dell’AI sul commit si toglie con la × in alto a destra.
- Calendario: su un evento Google c’è solo «Meeting», che apre il form precompilato col link della call.
- Riunioni: nel form si aggiungono i colleghi cercandoli nella rubrica, anche più di uno.
- Riunioni: negli avvisi c’è il pulsante «Scarta», che toglie l’avviso.
- Riunioni: Modifica ed Elimina nelle azioni e negli avvisi sono pulsanti, e «Salva» in modifica è il pulsante principale.
- Riunioni: «Crea task» apre il form in un popup senza uscire dalla sezione, e creare o segnare un’azione o un avviso non riporta più alla prima scheda.
- Riunioni: senza riassunto AI il testo del PDF va in un documento; le azioni si creano anche a mano e ogni azione diventa un task. Compaiono solo i progetti con riunioni.
- Riunioni: il form «Nuova riunione» è lo stesso del Calendario e salvandolo crea anche l’evento nel Calendario, con gli stessi campi.
- Il https:// si aggiunge da solo se manca. Un testo che non è un indirizzo web viene segnalato e non salvato.
- Il link si apre con un clic nel browser dell’app: dalla lista «Programmati» (Entra nella call) e dall’editor dello slot (Apri la call nel browser).
- Sprint: nuovo Gantt per progetto. Vedi le barre degli sprint nel tempo, quanto tempo resta al progetto e le ore ancora aperte; gli sprint scaduti e non chiusi sono evidenziati.

## [0.5.0] - 2026-12-13

- Intelligenza artificiale: il motore (API o Claude Code) si sceglie in un solo posto, Impostazioni → Intelligenza artificiale. Le singole sezioni non hanno più il loro interruttore.
- Planning: l’esecuzione dei task usa il motore scelto nelle Impostazioni, senza un’altra scelta dentro la sezione.
- Dashboard: nuova tessera «Senza stima», con i task aperti che non hanno ancora una stima.
- Analisi: sistemato il doppio bordo dei pulsanti del riepilogo.
- Git → Actions: la scheda si apre subito su Esecuzioni, con le ultime esecuzioni dei workflow; i file dei workflow stanno nella scheda Workflow accanto.
- Git → Modifiche: ogni blocco del diff di un file modificato ha il pulsante «Ripristina questo blocco», che riporta solo quel pezzo all’ultima versione in stage o nel commit (dopo conferma, non si annulla).
- Git → Pacchetti: «Controlla aggiornamenti» elenca le dipendenze con una versione più recente, con per ognuna «Aggiorna» (porta all’ultima versione, dopo conferma) e «Analizza con AI» (impegno, tempo stimato e rischi per la repo).
- Git → Altro → «Applica patch…»: scegli un file di patch (.patch o .diff) e vedi quali file cambia prima di applicarla alla repo, anche in stage. Niente cambia finché non confermi.

## [0.4.16] - 2026-12-13

- Cartella di lavoro: è l’unica cartella dell’app. IDE, Claude, Terminale, Git, Planning e Documenti la usano e mostrano «Cartella attiva»; nessuna sezione sceglie più una cartella sua.
- Cartella di lavoro: il popup cerca per nome, descrizione e tag, e permette di modificare descrizione, tag e progetto collegato di ogni repo.
- Git: niente più elenco delle repo né selettore: lavora sulla repo della cartella di lavoro. «Aggiungi repository» e «Nuova repo» chiedono conferma prima di sostituire la cartella di lavoro; annullando, Git torna alla repo di prima.
- Terminale e Claude Code non partono più da soli quando apri la sezione: si avviano con «Avvia».

## [0.4.15] - 2026-12-13

- Strumenti ha le sottosezioni Snippets, Prompt, API e SQL: non sono più nella barra laterale.
- Accesso remoto: la barra delle sezioni del telefono non scorre più di lato, e c’è la sezione «Testo al PC» per inviare un testo dal telefono al computer. Su Strumenti → Accesso remoto, «Copia testo» lo mette negli appunti.
- IDE: il pulsante «Schermo intero» occupa tutta la finestra con l’editor e nasconde la barra delle sezioni; «Esci da schermo intero» torna alla vista normale.
- IDE: il pulsante «Apri terminale» apre la sezione Terminale nella cartella dell’IDE.
- Il Terminale è una sezione della barra laterale, dopo IDE, e il pulsante «Apri terminale» dell’IDE la apre nella cartella dell’IDE. La cartella di lavoro imposta anche la sua cartella.
- Barra laterale: il pulsante «Cartella di lavoro» imposta la stessa cartella in IDE, Claude, Git e Planning. Sotto il pulsante, il nome della cartella aperta compare in un badge colorato. Il clic apre un popup con le cartelle già aperte, per riaprirne una con un clic.
- All’avvio compare una presentazione animata: cos’è Dev Hub, a chi è rivolta, e in fondo chi l’ha realizzata. Se il caricamento è più lungo, compare un normale «Caricamento…».
- Documenti ha una scheda «Repository» con tutti i file Markdown della cartella di lavoro, da leggere e modificare nel file stesso. È separata dai tuoi documenti.
- Progetti: puoi collegare la cartella della repo Git. I task del progetto, nella sezione Task, nella scheda Progetti e nel Calendario, hanno «Apri repo» che apre la repo in Git.
- Ricerca globale (Ctrl+K): nel gruppo «Codice» cerca nel contenuto dei file della repo aperta nella sezione in cui sei (Git, IDE o Claude). Il risultato apre il file nell’IDE, sulla riga trovata.
- IDE: le schede aperte, la scheda attiva, la posizione del cursore in ogni file e la cartella restano anche cambiando sezione o riavviando l’app.
- IDE: Script, Problemi e Terminale ricordano se erano aperti o chiusi.
- IDE: la riga in cui si trova il cursore è evidenziata.
- IDE: il pulsante «Debugger» inserisce la parola debugger sulla riga del cursore: il frontend si ferma lì con gli strumenti di sviluppo aperti.
- IDE: «Modifica con AI» diventa «Assistente AI», con tre schede. Modifica propone un cambiamento da controllare prima di applicarlo. Revisione analizza il file per scrittura del codice, ottimizzazione, possibili problemi e bug e vulnerabilità di sicurezza, senza modificarlo.
- IDE: le revisioni si salvano e restano nella scheda «Revisioni salvate», da riaprire quando vuoi, anche il giorno dopo.
- IDE: la scheda «Commenti» raggruppa i commenti TODO, FIXME, BUG e gli altri marcatori del progetto, visibili appena la apri. Da ogni commento puoi aprire una issue su GitHub con un popup già compilato.
- IDE: nell’albero ogni file ha un’icona del suo tipo (codice, stili, dati, immagini, test, configurazioni, pacchetti e altri), così si riconoscono a colpo d’occhio.
- La sezione Codice si chiama ora Snippets.
- Git: «Nuovo ramo» chiede un prefisso (feat, fix, patch, docs o chore) e poi il nome, con sole lettere, numeri, trattino e underscore.
- Git: durante un commit con il suggerimento AI, ogni hook è mostrato con il numero del commit (1 di 3, 2 di 3…) e il suo risultato.
- Git: il controllo del messaggio di commit aspetta un attimo dopo che smetti di scrivere e mostra un’animazione all’esito.
- Git: le liste dei file in conflitto, modificati, in stage e non tracciati hanno colori diversi.
- Git: il selettore delle emoji si chiude cliccando fuori.
- Git: le modifiche mostrate nel dettaglio vanno a capo fino al bordo, senza scorrimento orizzontale.
- Git: un errore degli hook si chiude con la X e si copia con «Copia errore e log», con i comandi e l’output.
- Git: in Altro → «Push bloccati» scegli su quali rami di una repo il push diretto è vietato; sul ramo bloccato il push è disattivato e serve una pull request.
- Git: chiudendo l’editor degli hook con modifiche non salvate, Dev Hub chiede conferma e ricorda che i comandi non salvati non si eseguono.

## [0.4.14] - 2026-12-13

- Linux: il terminale di Strumenti → Terminale ora funziona anche con l’AppImage su Linux Mint 22 e Ubuntu 24.04. Se non parte, il messaggio dice il motivo invece di chiedere «pnpm install».
- I link dell’app (nei testi, nei documenti e nelle pagine di GitHub) si aprono nel Browser interno, in una nuova scheda.
- IDE e Claude hanno «Apri in Git»: porta alla repo che contiene la cartella.
- Nei task i sottotask si possono modificare: la matita accanto a ciascuno.
- Git: quando l’AI propone di dividere le modifiche in più commit, «Crea tutti i commit» li crea tutti in ordine, senza cliccare uno alla volta.
- Git: nello Stash puoi scegliere quali file accantonare, con una casella per ciascuno.
- Git: in Modifiche, Cronologia e Stash la lista non ha più il dettaglio accanto: cliccando su un file, un commit o uno stash il dettaglio occupa lo spazio, con «Torna indietro» per tornare alla lista.

## [0.4.13] - 2026-12-12

- Dev Hub funziona anche su Linux: nelle release trovi l’AppImage (con aggiornamenti automatici) e il pacchetto .deb.
- Se l’ultima release non contiene ancora l’aggiornamento per il tuo sistema, «Cerca aggiornamenti» lo dice chiaramente invece di mostrare un errore tecnico.
- Su Linux chiavi e password si salvano cifrate nel portachiavi del desktop (GNOME Keyring o KWallet); senza portachiavi non vengono salvate.
- Git: «Apri terminale» su Linux apre il terminale del desktop (GNOME Terminal, Konsole, Xfce e altri).
- Git: se un commit fallisce perché Git non sa chi sei, imposti nome ed email direttamente sotto l’errore (per tutte le repo o solo per quella) e il commit riparte.
- Git: fetch, pull, push e clone verso GitHub usano il token salvato in Impostazioni → Git, senza terminale né gestori di credenziali. Per il push il token deve avere «Contents» in scrittura.
- Strumenti → Node.js: con nvm su Linux «in uso» è la versione predefinita dei terminali, e la versione in uso non si può più rimuovere per errore.
- I testi di sveglie, promemoria e notifiche parlano di «notifiche di sistema».
- Tema chiaro: i messaggi in basso a destra e i riquadri di avviso (errori, attenzione, informazioni) ora si leggono bene.
- Git: elenco delle repo e repo aperta hanno ora tutta la pagina; le sezioni della repo sono in un menu a gruppi con la ricerca («Cerca sezione»).
- Git: nuova sezione «Merge locale» per unire un ramo di lavoro in un altro ramo, anche remoto, e pubblicare solo la destinazione, senza pull request e senza mettere online il ramo di lavoro.
- Git: Fetch, Pull e Push, con la strategia di pull, sono in un menu «Sincronizza» accanto ad «Apri in…», che mostra quanti commit ricevere e inviare.
- Git: «Nuova repo» ti fa scegliere se clonare una repo, crearne una sul computer (anche pubblicandola subito su GitHub) o crearla solo su GitHub.
- Git: nella cronologia le etichette di rami e tag si leggono per intero; se un nome è lungo lo vedi tutto passandoci sopra col mouse, e quelle in più sono raccolte in «+N».
- Git: nella repo aperta il nome compare una volta sola: è il menu a tendina con cui passi da una repo all’altra.
- Git: durante il commit vedi lo stesso riquadro del push: i controlli pre-commit e commit-msg uno per uno, da quanto girano e il loro output, anche quando sono gli hook di husky della repo.

## [0.4.12] - 2026-12-11

- Git: la prima riga del messaggio di commit può arrivare a 100 caratteri (prima 72).
- Git: accanto al contatore c’è un pulsante con le emoji più usate nei commit; quella scelta si inserisce dove si trova il cursore.
- Il menu del tasto destro ha ora lo stesso aspetto del menu «Altro»: icone, colori del tema, chiusura con Esc o cliccando altrove.
- Codice: il limite di tempo di un’esecuzione si sceglie accanto a «Esegui», fino a nessun limite.
- Docker: nella scheda «Crea Dockerfile e compose» l’editor ora mostra il file.
- SQL e Codice: descrivi cosa ti serve e l’AI scrive la query o lo script (API o Claude Code); in Codice arriva una notifica a fine esecuzione.
- Docker: immagini (scarica, avvia, elimina, pulisci), terminale dentro il container, «Apri Docker Hub» e creazione di Dockerfile e compose con l’aiuto dell’AI.
- Documenti: «Esporta PDF» salva il documento scelto come PDF, nella cartella che scegli.
- Interfaccia più uniforme: icone in tutte le schede, sezione Backup a tutta larghezza come le altre, schede delle release con angoli squadrati.
- Interruttore API / Claude Code anche in Email, Documenti, AI sul Browser, Posta, Stime, Note, Strumenti, «Esegui» dei Prompt e Planning.
- Impostazioni → Intelligenza artificiale: scegli il motore predefinito (API o Claude Code) per le funzioni AI; con Claude Code vedi la versione installata o il link per scaricarlo, e i pulsanti Accedi ed Esci.
- Assistente AI: puoi usare anche Claude Code (anche per /compact e dal menu veloce), con l’interruttore accanto alla barra del contesto. In Git l’interruttore è anche nell’intestazione.
- Aspetto: il tema Scuro ora tende al blu scuro e c’è il nuovo tema Notte, che va verso il nero.
- Impostazioni → Generale: sotto la versione c’è l’elenco delle novità di ogni versione, come qui sul sito.
- Impostazioni → Generale: «Elimina dati» cancella per sempre tutta la cartella dati, dopo una conferma.
- Strumenti: stessa impaginazione delle Impostazioni, con l’elenco degli strumenti a sinistra e lo strumento a tutta larghezza.
- Claude: nelle impostazioni (generali e della repo) oltre 120 regole pronte divise per categoria, con ricerca; per ognuna scegli Consenti, Chiedi o Vieta, con la scelta consigliata segnata.
- Claude: l’AI propone i permessi a partire da una tua descrizione o, nella repo, dagli script del progetto; scegli API o Claude Code e applichi la proposta solo se ti convince.
- Claude: ogni tipo di file ha una guida con spiegazione, passi, esempio e consigli, e ogni campo delle impostazioni la sua descrizione.
- Claude: «Scrivi con Claude» ha l’interruttore API / Claude Code e funziona anche nella configurazione generale.
- Claude: gli hook si gestiscono in un elenco (quando, su cosa, comando) e i tuoi script delle cartelle hooks si scelgono con un clic.
- Claude: nuova sezione per i server MCP della repo, con server pronti (GitHub, Playwright, Context7…), descrizione di ogni campo e proposta con l’AI.
- Claude: sotto l’elenco dei file un collegamento apre la tua cartella ~/.claude o quella della repo.
- Claude: le caselle delle regole personalizzate sono più alte.
- Claude: «Impostazioni repo» è sempre disponibile e usa la repo della cartella scelta in Claude Code, senza doverla riscegliere.
- Claude: la pianificazione è stata tolta dalle impostazioni della repo, perché c’è la sezione Planning.
- Corretta la barra delle schede che, in alcune pagine, si schiacciava tagliando i titoli.
- Claude: nella configurazione generale, «Memoria e sessioni» mostra per ogni progetto la memoria di Claude e le conversazioni fatte con Claude Code (terminale, app desktop, VS Code), in sola lettura; le sessioni che non ti servono si possono eliminare per sempre, dopo una conferma.
- Prompt: creando un nuovo prompt scegli se usare l’API o Claude Code.

## [0.4.11] - 2026-12-11

- Analisi: le note sono in una colonna a destra e, come il nome del cliente e i passi a sinistra, restano visibili mentre scorri la pagina. La casella è più alta.
- Analisi: accanto a ogni domanda da fare al cliente, anche nel riepilogo, c’è una freccia che la copia nelle note: scrivi subito la risposta del cliente, che finisce nel riepilogo, nel documento e nella stima.
- Analisi: i passi che non servono non compaiono più (per esempio Frontend in un progetto solo backend).
- Analisi: nel riepilogo «Rielabora con AI» riscrive risposte, domande e note in requisiti chiari, pronti per la stima, con l’API o Claude Code. Se restano punti da chiarire un avviso te lo dice, e puoi proseguire comunque. Il testo rielaborato si salva con l’analisi e va nel documento e nella stima.
- Analisi: i punti da chiarire sono divisi per passo e un clic sul passo ti porta lì. «Copia domande» si trova insieme agli altri pulsanti in fondo.

## [0.4.10] - 2026-12-11

- Calendario → Priorità progetti: nella card di un progetto scegli solo i suoi task aperti, in ordine di priorità e con il badge (Urgente, Alta, Media, Bassa). Le ore vengono dalla stima del task, 0,5 h se manca: non si scrivono più a mano e i task si creano in Progetti e task.
- Calendario: sotto la settimana c’è «Registra» per ogni giorno. A fine giornata indichi le ore lavorate davvero su ogni task (con i decimali, es. 1,5) e quali hai terminato: il tempo si aggiunge al task e i terminati si chiudono.
- Calendario: «Proponi la settimana con AI» mostra la proposta in un riquadro sopra il calendario, segue le priorità e le stime dei task e può usare l’API o Claude Code. Il pulsante «Modifica con AI» è stato tolto.
- Retrospettiva: nuova tabella stima contro reale per ogni task e in totale, anche nel report copiato. «Salva report» conserva la settimana e la scheda «Report salvati» li elenca, li elimina e mostra le statistiche delle settimane. Il PDF lascia il posto a «Crea documento», e il riassunto con AI può usare l’API o Claude Code.
- Calendario: i form di Meeting e di Permessi e ferie sono più ordinati, con «Aggiungi» accanto agli ultimi campi.
- Task: «Stima AI» accanto alle ore stimate legge il task, il progetto e la stima da cui è nato e propone le ore, già ridotte del 50% perché lo sviluppo è affiancato dall’AI; si applicano solo se vuoi. Nel tempo registrato l’aggiunta a mano si scrive in ore con i decimali.
- Analisi: scegli l’ambito del progetto (Frontend, Backend, Full-stack o Script) e compaiono i nuovi passi Frontend e Backend con domande su tecnologia, schermate, design, dispositivi, accessi, architettura e logica.
- Analisi: mentre compili, sotto ogni risposta compaiono le domande dettagliate da fare al cliente. Il riepilogo le raccoglie tutte da copiare e finiscono nel documento come elenco da spuntare.
- Prompt: «Controlla» valuta il prompt con un voto e consigli concreti, «Rigenera» lo riscrive applicandoli. Il cestino è solo nell’elenco e l’area del testo è più alta.
- Interruttore API / Claude Code anche in Prompt, Diagrammi e Documentazione OpenAPI.

## [0.4.9] - 2026-12-10

- La sezione Stime diventa «Stime e Analisi», con due schede. Nella scheda Analisi c’è un questionario a clic da compilare durante la call per capire che sviluppo serve (frontend o backend, webhook o polling, integrazione mono o bidirezionale, API, database, mappatura dei dati, interfaccia). Ogni domanda ha una spiegazione su cosa chiedere; l’analisi si salva da sola, la riprendi quando vuoi per correggerla e alla fine la salvi come documento o crei una stima già compilata.
- IDE: le righe lunghe vanno a capo a video, a destra c’è l’anteprima del file come in VS Code e in basso il conteggio di righe e caratteri. Un pulsante chiude tutte le schede insieme.
- IDE: sotto i file trovi gli script del package.json da avviare nel terminale integrato, che si apre e si richiude.
- IDE: cerca e sostituisci nel file (Ctrl+F) o in tutta la cartella (Ctrl+Maiusc+F), con maiuscole, parola intera ed espressioni regolari.
- IDE: «Modifica con AI» riscrive il file aperto con l’API o con Claude Code e ti mostra le differenze prima di applicarle.
- IDE: il pannello «Problemi» mostra gli errori di TypeScript e gli avvisi di Biome, ESLint o Prettier del progetto; le righe con un problema sono colorate e un clic porta al punto giusto.
- IDE: nuovi pulsanti per aprire la cartella in VS Code o nella sezione Claude, e da Claude si torna all’IDE con un clic.
- Tasto destro in tutta l’app: taglia, copia, incolla, seleziona tutto, «Traduci» il testo selezionato o «Chiedi all’AI» in una finestra che resta aperta (con l’API o Claude Code, senza salvare nulla) e «Ispeziona» per aprire gli strumenti di sviluppo.
- Git: dal menu «Altro» della repo un interruttore sceglie se le funzioni AI (commit, revisione, PR, issue, rebase, release e le altre) usano l’API o Claude Code installato sul computer. Claude Code riceve solo lo stesso testo, senza accesso ai file.
- Browser: nella barra degli indirizzi scrivi /search e le parole per cercarle su Google, oppure /ai e una domanda per aprire l’Assistente AI con la domanda già inviata.
- Browser: quando scarichi un file scegli se tenerlo negli Allegati dell’app o salvarlo in una cartella a tua scelta; una notifica ti avvisa a download finito.
- Node.js: nuova pulizia delle cartelle node_modules delle tue repo, dalla più pesante, per liberare spazio con un clic; e un pulsante per cercare un pacchetto su npm nel browser dell’app.
- Posta: Ricevute e Inviate sono schede, e accanto c’è l’icona di aggiornamento che gira mentre scarica le email.
- Calendario → Retrospettiva: ferie, permessi e festivi non si contano più nelle ore lavorate. Gli slot della settimana sono divisi per giorno, con orario, tipo, durata e i totali in evidenza.
- Calendario: gli eventi di Google non hanno più il prefisso «Google ·»; Permessi e ferie, Meeting e Retrospettiva usano tutta la larghezza, e i pulsanti .ics e Google compaiono solo nella scheda Calendario.

## [0.4.8] - 2026-12-10

- Posta: nelle conversazioni con due o più email c’è «Riassumi con AI», che crea un documento con il riassunto (punti principali, decisioni, domande aperte). Indirizzi e altri dati personali vengono oscurati prima di partire verso l’AI.
- Planning: nell’esecuzione dei task puoi scegliere chi scrive il codice, l’API (come prima) o Claude Code installato sul computer, che lavora in background. Vedi comunque le modifiche, il diff e l’annullamento; se tocca file vietati (come .env o i documenti del planning) le modifiche vengono ripristinate.
- Strumenti → JSON: incollare un JSON molto grande non blocca più l’app. L’analisi parte quando smetti di scrivere e un risultato enorme di Formatta, Minifica o Ordina chiavi si copia o si scarica come file invece di essere mostrato. Anche la casella resta veloce: puoi aprire il JSON da file e quelli enormi non vengono caricati nella casella. Anche la vista ad albero resta fluida: si apre un pezzo alla volta e i testi lunghi si mostrano tagliati.
- Planning: nuovo elenco di tutti i planning delle cartelle che hai usato. Quelli in corso si riprendono con un clic in qualsiasi momento, quelli conclusi si riaprono in sola lettura per rivedere requisiti, task e documenti. Ogni planning ha un badge di stato (in pianificazione, in esecuzione, in attesa, in pausa, concluso, archiviato); puoi archiviarlo dall'elenco ed eliminare per sempre quelli conclusi o archiviati; da ogni riga apri in sola lettura i documenti scritti (PLAN.md, TODO.md, ENDING.md, TESTING.md…). Quando elimini un planning o lo concludi scegli quali di questi file togliere dalla cartella: tutti, alcuni o nessuno.
- Planning: ogni planning ha la sua cartella dentro .devhub/plans, fuori da git, con i suoi documenti. Nei requisiti puoi allegare dei PDF: l’AI li legge una volta e ne ricava RECAP.md, che viene usato nei passi successivi senza rileggere i PDF (a meno che tu non lo chieda).
- Planning: nel passo dei requisiti il pulsante «Controlla con AI» ti dice se i requisiti sono chiari o cosa manca, con gravità e domanda suggerita.

## [0.4.7] - 2026-12-10

- Browser: pagina iniziale con i link per sviluppatori divisi per categoria e suggerimenti dalla cronologia e dai preferiti nella barra degli indirizzi.
- Browser: pannello AI per fare domande sulla pagina, riassumerla e salvarla come documento.
- Browser: microfono e webcam con conferma per sito; la scelta viene ricordata e si revoca dalle impostazioni.
- Ricerca (Ctrl+K): comandi con «/» per aprire sezioni, creare elementi, usare gli strumenti e le azioni Git; la ricerca copre ora tutte le sezioni.
- Impostazioni: tutte le categorie a piena larghezza; in fondo i link al repository, alle segnalazioni, alla licenza MIT e alla donazione.
- Calendario: le impostazioni si salvano da sole e con «Aggiungi festività nazionali» inserisci le feste italiane; puoi sempre aggiungere festività locali.
- Intelligenza artificiale: l’elenco dei modelli si aggiorna con quelli disponibili per la tua chiave, e la chiave Anthropic ora è salvata cifrata su questo computer, fuori dalla cartella dati e dal backup.
- Barre di scorrimento visibili solo al passaggio del mouse, nel colore primario; icone della barra laterale centrate quando è chiusa.
- Sicurezza: dipendenze aggiornate per correggere molte vulnerabilità segnalate.

## [0.4.6] - 2026-12-10

- Calendario: «Priorità progetti» diventa una kanban. Trascini i progetti in P1, P2 e P3 e per ognuno scegli i task da fare in settimana con la loro stima; gli slot li crea il tasto «Genera piano» del calendario.
- Task: tolto il campo «Ripeti» dal modulo del task.
- Calendario: i meeting hanno titoli già pronti (riunione interna, esterna, formazione, assessment…) o un titolo libero, lo slot mostra il progetto collegato e non c’è più la ripetizione settimanale.
- Calendario: ferie e permessi non contano più la pausa pranzo nei totali; il budget che scrivi è quello pianificato e la card ti avvisa se i task lo superano.
- Calendario: nuovo tasto «Modifica con AI»: scrivi cosa cambiare nella settimana e l’AI propone come spostare, togliere o aggiungere gli slot dei progetti; vedi l’anteprima e applichi solo ciò che vuoi. «Proponi la settimana con AI» ora genera anche il piano con le stesse regole di «Genera piano».
- Calendario: lo slot minimo è di 15 minuti; uno slot P3 che non trova un blocco intero viene spezzato negli spazi liberi.
- Calendario: un progetto entra nel piano solo se ha almeno un task assegnato.
- Calendario: le emergenze diventano una card nella kanban delle priorità, con i loro task della settimana; la scheda Emergenze non c’è più.
- Calendario: gli slot già a calendario si spostano liberamente; le regole sulle ore valgono solo quando premi «Genera piano».
- Calendario: un meeting si può collegare a qualsiasi progetto, non solo a quelli in priorità nella settimana.
- Calendario: copia un evento di Google nel tuo Planner come meeting o emergenza con un clic.
- Calendario: gli slot uno dopo l’altro sono separati da uno stacco, così si vede dove inizia e dove finisce ciascuno.
- Calendario: sincronizzazione facoltativa con Google Calendar. Aggiungi i tuoi calendari in Impostazioni → Calendario e i loro eventi compaiono come meeting nel Planner, col tasto «Sincronizza Google» o in automatico.
- Calendario: gli eventi Google si distinguono a colpo d’occhio, sono solo da vedere (non cambiano il tuo piano) e un tasto li nasconde.

## [0.4.5] - 2026-12-09

- Browser: nuova sezione per aprire i siti in schede, senza uscire da Dev Hub. Le pagine restano caricate quando cambi sezione.
- Browser: fissa un sito nella barra laterale con la puntina e diventa una sezione a sé, da ordinare o nascondere come le altre.
- Browser: cookie e accessi restano salvati tra un avvio e l’altro, separati dai dati dell’app; in Impostazioni → Generale puoi cancellarli quando vuoi.
- Browser: stella per i preferiti e pagina «Cronologia» con ricerca, raggruppata per giorno; i siti fissati si aprono senza barra degli indirizzi.
- Browser: se una pagina non si carica o il server risponde con un errore (per esempio 404) compare una pagina di errore chiara al posto del bianco.

## [0.4.4] - 2026-12-09

- IDE: nuova sezione per piccole correzioni al codice. Scegli la cartella di un progetto, esplori i file e li modifichi con numeri di riga, colori e suggerimenti di codice per JavaScript e TypeScript.
- IDE: ogni file si apre nella sua scheda, come in VS Code; i file non salvati sono segnati e chiudendoli viene chiesta conferma.
- IDE: Ctrl+S salva, e il salvataggio si blocca se il file è stato cambiato da un altro programma nel frattempo.
- Git: intestazione della repo più ordinata, con le azioni raccolte nei menu «Apri in…» (IDE, Claude Code, VS Code, terminale, cartella) e «Altro» (README, Planning, Hook, blocco dell’AI).
- Impostazioni → Generale: scegli l’ordine delle sezioni della barra laterale e nascondi quelle che non usi; Dashboard, Bacheca, Strumenti e Impostazioni restano fisse.

## [0.4.3] - 2026-12-09

- Strumenti → JSON: ricerca nel documento e query SQL sui dati, con risultato esportabile in CSV.
- Strumenti → AWS e Regex: guide ai valori ammessi e pulsante «Crea con AI» che scrive l’espressione dalla tua descrizione.
- Strumenti → Base64: codifica e decodifica anche di file.
- Strumenti: se Node.js o Docker non sono installati, compare il link per scaricarli.
- Stime: creazione manuale senza AI (task, ore, sprint generati dalle 40 ore settimanali) e modifica delle stime esistenti.
- Backup: voci personalizzate (file, cartelle o pattern) incluse sempre nello ZIP e ricordate per la volta dopo.
- Barra laterale riordinata: Strumenti e Impostazioni in fondo; Allegati e Cestino ora stanno dentro Impostazioni, con categorie in un ordine più logico.
- Impostazioni: link diretti per creare la chiave API di Anthropic e il token di GitHub.
- Posta: gli allegati stanno in un riquadro che si apre al clic, e ognuno si scarica sul PC oppure negli allegati dell’app.
- Posta: le email si leggono formattate (titoli, grassetto, elenchi, link) con le immagini contenute nell’email, salvate da sole negli allegati dell’app. Le immagini esterne non si caricano.
- Documenti: immagini da incollare, trascinare o scegliere, mostrate nel documento.
- Posta: creando un task o una nota da un’email ci finiscono anche i suoi allegati; in un documento compare il loro elenco.
- Correzione Posta: le email eliminate sul server finiscono nel Cestino dell’app alla sincronizzazione, ed eliminare un’email toglie l’intera conversazione.

## [0.4.2] - 2026-12-09

- Strumenti: Accesso remoto, un piccolo server sulla rete locale per usare Dev Hub dal telefono, dal tablet o da un altro PC inquadrando un QR code.
- Accesso remoto: task, note, documenti, bozze email, allarmi e calendario (giornaliero sul telefono) si vedono e si modificano dal dispositivo; le email scaricate in Posta si leggono.
- Accesso remoto: scambio di file tra dispositivo e PC, fino a 50 MB per file.
- Accesso remoto: un dispositivo si scollega dall’app e il QR code cambia; il server non parte mai da solo e si ferma alla chiusura.
- Strumenti: generatore di QR code da un testo, da copiare o scaricare in PNG. Non salva nulla.

## [0.4.1] - 2026-12-07

- Diagrammi: nuova sezione con editor per flowchart, UML, diagrammi di stato, schemi relazionali e architettura, con frecce collegate ai blocchi e salvataggio automatico.
- Diagrammi: l’AI crea un diagramma dalla tua descrizione oppure modifica quello aperto, e si annulla con un clic.
- Diagrammi: esportazione in SVG e inserimento tra gli allegati o nel testo di un documento. Eliminarli li sposta nel Cestino.
- Rubrica: selezione massiva dei contatti per aggiungere o togliere tag, oppure eliminarli in un colpo solo.
- Assistente AI: nel contesto possono entrare anche diagrammi, prompt, contatti, sveglie, timer e repo Git.
- Bacheca: conteggi di task ed eventi di oggi.
- Liste uniformi in tutte le sezioni, con il cestino come icona.

## [0.4.0] - 2026-12-07

- API: collezioni con URL di base e ambienti (sviluppo, test, produzione) con variabili tra doppie graffe, come {{baseUrl}}.
- API: documentazione OpenAPI 3.1 generata dalle richieste salvate, con le risposte già ricevute come esempi.
- API: mock server locale per ogni collezione, con ritardi ed errori simulati.
- API: codice pronto da incollare (fetch, axios, Python, PHP). L’invio si ferma se manca il valore di una variabile.
- Prompt: nuova sezione per scrivere e salvare prompt per Claude, con domande di chiarimento, variabili e prova col modello scelto nelle impostazioni.
- Claude: gestione dei file di Claude Code, validi per tutte le repo o solo per quella scelta (CLAUDE.md, impostazioni, skill, regole, comandi e agenti).
- Barra laterale comprimibile, con timer, terminali e mock server in versione compatta.
- Barra laterale: conteggio delle sveglie attive e dei timer in corso, cliccabile per aprire la sezione Allarmi.
- Posta: caselle IMAP e SMTP. La lettura non modifica nulla sul server, l’invio parte solo dopo una conferma, e le email si possono mettere nel cestino o segnalare.
- Posta: bozza di risposta scritta dall’AI, che non invia nulla da sola.
- Posta: aggiornamento automatico ogni 5, 10, 15, 30 o 60 minuti, con notifica di Windows per le email nuove e countdown del prossimo controllo in Impostazioni.
- Rubrica: contatti da richiamare e importazione da CSV di Google Contacts o da vCard.

## [0.3.1] - 2026-12-05

- Planning: percorso guidato che pianifica e modifica i file di un progetto, con la tua approvazione a ogni passo.
- Nuova sezione Allegati, con tutti i file dell’app e un visualizzatore a schermo intero per le immagini.
- Un task si può copiare in una nota adesiva, allegati compresi.

## [0.3.0] - 2026-12-05

- Git: prima di generare le note di rilascio l’app controlla di essere sul ramo giusto.

## [0.2.0] - 2026-12-05

- Git: nuove schede Pacchetti, Environment, .gitignore e Actions, con diagnosi AI dei job falliti.
- Git: puoi segnare i falsi positivi dei segreti e provare gli hook dalla stessa finestra.
- Strumenti: terminale integrato e installazione di pacchetti npm globali. I terminali in corso compaiono nella barra laterale.
- Claude Code si apre in un terminale nella cartella scelta.
- Tag e filtro per tag anche in email, snippet e richieste API.

## [0.1.0 – 0.1.4] - 2026-12-04

- Menu dell’icona nell’area di notifica personalizzabile e menu del «+» nella barra laterale.
- Strumenti: versioni di Node.js e Docker. Nuova Bacheca con i post-it spostabili.
- Git: rebase guidato, review delle pull request e README della repo.
- Consumo di token per giorno e funzione, con tetto mensile.
- Assistente AI in fondo alla barra laterale; allegati e cattura dello schermo dal post-it.

## [0.0.1 – 0.0.3] - 2026-12-03

- Prime versioni: Assistente AI, email, SQL e backup.
