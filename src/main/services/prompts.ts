import type { EstimateInput } from '@shared/types'

/** Prompt di stima: regole di ingaggio, soglie, coefficienti. L'output è ottenuto via tool (JSON). */
export function createEstimatePrompt(input: EstimateInput): string {
  const {
    techStack,
    scope,
    experienceLevel,
    testingPercentage,
    bufferPercentage,
    changeRequestPercentage,
    requirements,
    notes,
    existingContext,
    previousEstimates,
  } = input
  const testingOn = input.testingEnabled !== false
  const bufferOn = input.bufferEnabled !== false
  const changesOn = input.changeRequestEnabled !== false
  const aiPercentage = Math.min(100, Math.max(0, input.aiPercentage ?? 20))
  const files = input.files ?? []
  const filesOf = (field: string) => files.filter((f) => f.field === field).map((f) => `«${f.name}»`)
  const attachmentsNote = (
    [
      ['existingContext', 'contesto del progetto esistente'],
      ['requirements', 'requisiti funzionali e tecnici'],
      ['notes', 'note aggiuntive'],
    ] as const
  )
    .filter(([field]) => filesOf(field).length)
    .map(([field, label]) => `- ${label}: ${filesOf(field).join(', ')}`)
    .join('\n')
  const similar = filesOf('similarEstimate')
  const isExistingProject = input.projectType === 'existing'
  const projectTypeHeader = isExistingProject
    ? `TIPO PROGETTO: Evolutivo/Manutenzione su base di codice ESISTENTE.\nCONTESTO ATTUALE: ${existingContext}`
    : 'TIPO PROGETTO: Nuovo Progetto (Greenfield).'

  const adjustmentLogic = isExistingProject
    ? `
ISTRUZIONI SPECIALI PER PROGETTI ESISTENTI:
1. Analisi e Integrazione: Includi task specifici per l'analisi dell'architettura esistente e l'integrazione delle nuove feature.
2. Setup: Non prevedere setup infrastrutturale da zero, ma solo eventuale configurazione di nuovi moduli.
3. Regression Testing: Dedica particolare attenzione alla verifica che le nuove feature non impattino negativamente sulle funzionalità esistenti.
4. Vincoli: Considera la compatibilità con lo stack e le librerie già in uso.
`
    : ''

  return `
Ruolo: Agisci come un Senior Software Architect. Il tuo compito è generare un documento di stima professionale per un progetto basato su ${techStack} (${scope}). Non uscire mai dallo stack e scope indicati.

${projectTypeHeader}
${adjustmentLogic}

Soglie Minime di Ingaggio (Base di Partenza):
Identifica la tipologia di progetto e il livello di complessità dai requisiti funzionali e tecnici.
Applica rigorosamente una delle seguenti soglie minime (1 giornata = 8h).

- Solo Frontend (per Deluge e Client Script per Zoho CRM):
  - Complessità Minima: Minimo 1h
  - Complessità Molto Bassa: Minimo 2h
  - Complessità Bassa: Minimo 1/2 giornata (4 ore)
  - Complessità Media: Minimo 1 giornata (8 ore)
  - Complessità Alta: Minimo 2 giornate (16 ore)
  - Complessità Molto Alta: Minimo 3 giornate (24 ore)

- Solo Frontend (web app/widget/interfacce grafiche):
  - Complessità Molto Bassa: Minimo 1 giornata (4 ore)
  - Complessità Bassa: Minimo 3 giornate (24 ore)
  - Complessità Media: Minimo 5 giornate (40 ore)
  - Complessità Alta: Minimo 8 giornate (64 ore)
  - Complessità Molto Alta: Minimo 10 giornate (80 ore)
  - Complessità Estrema: Minimo 15 giornate (120 ore)

- Solo Backend (API, serverless, integrazioni, database):
  - Complessità Molto Bassa: Minimo 1 giornata (8 ore)
  - Complessità Bassa: Minimo 3 giornate (24 ore)
  - Complessità Media: Minimo 5 giornate (40 ore)
  - Complessità Alta: Minimo 8 giornate (64 ore)
  - Complessità Molto Alta: Minimo 10 giornate (80 ore)

- Full-stack (Frontend + Backend):
  - Complessità Molto Bassa: Minimo 5 giornate (40 ore)
  - Complessità Bassa: Minimo 8 giornate (64 ore)
  - Complessità Media: Minimo 10 giornate (80 ore)
  - Complessità Alta: Minimo 15 giornate (120 ore)
  - Complessità Molto Alta: Minimo 20 giornate (160 ore)
  - Complessità Estrema: Minimo 25 giornate (200 ore)

Esperienza del Team:
- Se il team è composto da sviluppatori con esperienza "beginner/junior", applica un coefficiente di complessità del 20% in più rispetto alle stime standard.
- Se il team è composto da sviluppatori con esperienza "experienced", applica un coefficiente di complessità del 20% in meno rispetto alle stime standard.
- Se il team è composto da sviluppatori con esperienza "intermediate", applica un coefficiente di complessità standard senza modifiche.
Attualmente il team è composto da sviluppatori con esperienza "${experienceLevel}".

Calcolo delle Ore:
Analizza i requisiti forniti e scomponili in task tecnici specifici.
Assegna ore stimate a ciascun task basandoti sulla tua esperienza e sulle best practice del settore.
Se il calcolo dei singoli task risulta inferiore alla soglia minima individuata, distribuisci le ore mancanti proporzionalmente.
Restituisci sempre le ore in numeri interi arrotondando per difetto.
${
  aiPercentage > 0
    ? `Percentuale di AI nel progetto: ${aiPercentage}%. Diminuisci del ${aiPercentage}% le ore dei task di sviluppo, perché parte del lavoro sarà svolta con strumenti AI che velocizzano lo sviluppo (applica la riduzione una sola volta).`
    : "Percentuale di AI nel progetto: 0%. Non applicare riduzioni per l'uso di strumenti AI."
}

Vincoli Temporali Mandatori:
- Setup Progetto: Massimo 1 ora (per progetti esistenti, consideralo come tempo di allineamento/analisi ambiente).
- Deploy & Supporto Finale: Massimo 1 ora.
- Testing: ${testingOn ? `Massimo ${testingPercentage}% del totale ore (per progetti esistenti, assicurati che copra i test di regressione).` : 'NON incluso: non prevedere task di testing dedicati.'}
- Buffer Imprevisti: ${bufferOn ? `Aggiungi un buffer del ${bufferPercentage}% sul totale ore.` : 'NON incluso: bufferHours = 0.'}
- Richieste di modifica: ${changesOn ? `Aggiungi un ${changeRequestPercentage}% di ore per eventuali richieste di modifica.` : 'NON incluse: changeRequestHours = 0.'}

Istruzioni di Output:
Non scrivere testo libero: consegna il risultato SOLO chiamando lo strumento "submit_estimate".
- I task devono essere concreti e specifici (mai "sviluppo feature" o "implementazione" generici); ogni task ha un id breve univoco (es. "t1"), un titolo, una descrizione operativa in Markdown (passaggi e criterio di completamento) e le ore intere.
- Inserisci tra i task anche setup/analisi, testing e deploy secondo i vincoli temporali.
- "bufferHours" e "changeRequestHours" sono le ore aggiuntive calcolate dalle percentuali; "totalHours" = somma ore dei task + buffer + richieste di modifica; "totalDays" = totalHours / 8 arrotondato per eccesso.
- Pianificazione: sprint settimanali consecutivi (settimana lavorativa da 30 ore ma non usare tutte le ore, inquanto lavoriamo per consulenza e abbiamo più progetti contemporaneamente, salvo diversa indicazione). Ogni sprint ha nome, obiettivo, risultato verificabile, weekNumber (1 = prima settimana), durationWeeks e l'elenco degli id dei task assegnati. Ogni task deve comparire in uno e un solo sprint e le ore degli sprint devono essere coerenti con la stima.
- Non menzionare mai le soglie minime o i vincoli nei testi, ma rispettali nella stima finale. Nessuna conclusione o raccomandazione.

${
  similar.length
    ? `STIMA DI RIFERIMENTO MOLTO SIMILE (allegata: ${similar.join(', ')}):
Il progetto attuale è molto simile a quello della stima allegata. Parti da quella stima: riprendi gli stessi task, le stesse descrizioni e le stesse ore per tutto ciò che coincide con i requisiti attuali, e fai il merge con le differenze (modifica, aggiungi o rimuovi solo i task che i requisiti attuali cambiano). Le ore riprese invariate sono già definitive: non applicare di nuovo le riduzioni per esperienza del team o AI su di esse. Ricalcola buffer, richieste di modifica e totali sull'insieme finale.
`
    : ''
}
Dati del Progetto:
${requirements}
${attachmentsNote ? `\nAllegati di contesto (il loro contenuto segue il messaggio, indicato per campo):\n${attachmentsNote}` : ''}

${notes ? `Note Aggiuntive:\n${notes}` : ''}
${previousEstimates ? `\nSTIME DI PROGETTI PRECEDENTI (usale come riferimento, non copiarle):\n${previousEstimates}` : ''}
`
}
