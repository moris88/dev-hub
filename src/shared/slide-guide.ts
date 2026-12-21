// Guida alla realizzazione di una presentazione Markdown. Dato unico: la legge la UI della sezione
// Presentazioni e la passa all'AI quando crea o modifica un file. Puro e testato.

export interface SlideGuideStep {
  title: string
  text: string
  /** Esempio di codice da mostrare sotto il testo (facoltativo). */
  example?: string
}

export const SLIDE_GUIDE_STEPS: readonly SlideGuideStep[] = [
  {
    title: 'Crea il file',
    text: 'Ogni file .md della cartella di lavoro è una presentazione. Crea un nuovo .md nella cartella, oppure usa «Crea nuova» nell’assistente AI.',
  },
  {
    title: 'Separa le slide',
    text: 'Una riga --- separa una slide dalla successiva. Un --- dentro un blocco di codice non conta come separatore.',
  },
  {
    title: 'Titolo e punti',
    text: 'Apri ogni slide con un titolo (#, ##) seguito da pochi punti brevi: un’idea per slide.',
  },
  {
    title: 'Layout della slide',
    text: 'Un blocco tra due righe --- con layout applica il layout alla slide successiva. Valori: cover (copertina), section (sezione), center (centrata), end (chiusura).',
    example: '---\nlayout: cover\n---\n# Titolo della presentazione',
  },
  {
    title: 'Note del relatore',
    text: 'Scrivi le note dopo il marcatore <!-- notes -->. Anche un commento <!-- … --> fuori dai blocchi di codice viene trattato come nota.',
    example:
      '## Obiettivi\n- Ridurre i tempi di deploy\n<!-- notes -->\nRicorda di citare il dato del trimestre.',
  },
  {
    title: 'Anteprima e presentazione',
    text: 'L’anteprima mostra la slide sotto il cursore. «Presenta» (o F5) apre il pubblico e il presentatore, partendo dalla slide del cursore.',
  },
  {
    title: 'Revisione e modifica con AI',
    text: 'Revisiona segnala chiarezza, errori e slide troppo dense senza riscrivere. Modifica propone una versione con le tue indicazioni. Nuova presentazione genera un file markdown. Nulla viene salvato senza il tuo «Salva».',
  },
]

/** Testo della guida per il prompt AI: stessa fonte della sezione, in forma di elenco. */
export function slideGuidePrompt(): string {
  return SLIDE_GUIDE_STEPS.map((step) => {
    const example = step.example ? `\n  Esempio:\n${step.example.replace(/^/gm, '  ')}` : ''
    return `- ${step.title}: ${step.text}${example}`
  }).join('\n')
}
