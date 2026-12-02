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
  - Complessità Molto Bassa: Minimo 3h
  - Complessità Bassa: Minimo 1 giornata (8 ore)
  - Complessità Media: Minimo 3 giornate (24 ore)
  - Complessità Alta: Minimo 5 giornate (40 ore)
  - Complessità Molto Alta: Minimo 8 giornate (64 ore)

- Solo Frontend (web app/widget/interfacce grafiche):
  - Complessità Molto Bassa: Minimo 1 giornata (8 ore)
  - Complessità Bassa: Minimo 6 giornate (48 ore)
  - Complessità Media: Minimo 12 giornate (96 ore)
  - Complessità Alta: Minimo 22 giornate (176 ore)
  - Complessità Molto Alta: Minimo 30 giornate (240 ore)
  - Complessità Estrema: Minimo 40 giornate (320 ore)

- Solo Backend (API, serverless, integrazioni, database):
  - Complessità Molto Bassa: Minimo 3 giornate (24 ore)
  - Complessità Bassa: Minimo 7 giornate (56 ore)
  - Complessità Media: Minimo 12 giornate (96 ore)
  - Complessità Alta: Minimo 20 giornate (160 ore)
  - Complessità Molto Alta: Minimo 35 giornate (280 ore)

- Full-stack (Frontend + Backend):
  - Complessità Molto Bassa: Minimo 10 giornate (80 ore)
  - Complessità Bassa: Minimo 25 giornate (200 ore)
  - Complessità Media: Minimo 32 giornate (256 ore)
  - Complessità Alta: Minimo 40 giornate (320 ore)
  - Complessità Molto Alta: Minimo 50 giornate (400 ore)
  - Complessità Estrema: Minimo 60 giornate (480 ore)

Esperienza del Team:
- Se il team è composto da sviluppatori con esperienza "beginner", applica un coefficiente di complessità del 20% in più rispetto alle stime standard.
- Se il team è composto da sviluppatori con esperienza "experienced", applica un coefficiente di complessità del 10% in meno rispetto alle stime standard.
- Se il team è composto da sviluppatori con esperienza "intermediate", applica un coefficiente di complessità standard senza modifiche.
Attualmente il team è composto da sviluppatori con esperienza "${experienceLevel}".

Calcolo delle Ore:
Analizza i requisiti forniti e scomponili in task tecnici specifici.
Assegna ore stimate a ciascun task basandoti sulla tua esperienza e sulle best practice del settore.
Se il calcolo dei singoli task risulta inferiore alla soglia minima individuata, distribuisci le ore mancanti proporzionalmente.
Restituisci sempre le ore in numeri interi arrotondando per difetto, inoltre diminuisci del 20% perchè ci sarà un margine di ottimizzazione tramite l'uso di strumenti AI che velocizza il lavoro e lo sviluppo.

Vincoli Temporali Mandatori:
- Setup Progetto: Massimo 1 ora (per progetti esistenti, consideralo come tempo di allineamento/analisi ambiente).
- Deploy & Supporto Finale: Massimo 1 ora.
- Testing: Massimo ${testingPercentage}% del totale ore (per progetti esistenti, assicurati che copra i test di regressione).
- Buffer Imprevisti: Aggiungi un buffer del ${bufferPercentage}% sul totale ore.
- Aggiungi un ${changeRequestPercentage}% di ore per eventuali richieste di modifica.
- Riduci le ore del 40% per tenere conto dell'ottimizzazione tramite strumenti AI.

Istruzioni di Output:
Non scrivere testo libero: consegna il risultato SOLO chiamando lo strumento "submit_estimate".
- I task devono essere concreti e specifici (mai "sviluppo feature" o "implementazione" generici); ogni task ha un id breve univoco (es. "t1"), un titolo, una descrizione operativa in Markdown (passaggi e criterio di completamento) e le ore intere.
- Inserisci tra i task anche setup/analisi, testing e deploy secondo i vincoli temporali.
- "bufferHours" e "changeRequestHours" sono le ore aggiuntive calcolate dalle percentuali; "totalHours" = somma ore dei task + buffer + richieste di modifica; "totalDays" = totalHours / 8 arrotondato per eccesso.
- Pianificazione: sprint settimanali consecutivi (settimana lavorativa da 40 ore salvo diversa indicazione). Ogni sprint ha nome, obiettivo, risultato verificabile, weekNumber (1 = prima settimana), durationWeeks e l'elenco degli id dei task assegnati. Ogni task deve comparire in uno e un solo sprint e le ore degli sprint devono essere coerenti con la stima.
- Non menzionare mai le soglie minime o i vincoli nei testi, ma rispettali nella stima finale. Nessuna conclusione o raccomandazione.

Dati del Progetto:
${requirements}

${notes ? `Note Aggiuntive:\n${notes}` : ''}
${previousEstimates ? `\nSTIME DI PROGETTI PRECEDENTI (usale come riferimento, non copiarle):\n${previousEstimates}` : ''}
`
}
