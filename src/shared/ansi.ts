const ESC = String.fromCharCode(27)
const BEL = String.fromCharCode(7)
/** Sequenze di terminale: colori e cursore (CSI), titoli e link (OSC), comandi di due caratteri. */
const ANSI = new RegExp(
  `${ESC}(?:\\[[0-?]*[ -/]*[@-~]|\\][^${BEL}${ESC}]*(?:${BEL}|${ESC}\\\\)|[@-Z\\\\^_])`,
  'g',
)

/** Toglie i codici colore dall'output dei comandi, che i riquadri dell'app mostrerebbero come testo («[32m»). */
export const stripAnsi = (text: string): string => text.replace(ANSI, '')
