/** Generatore di testo segnaposto (lorem ipsum latino o italiano). Funzioni pure: con lo stesso `rng` danno lo stesso testo. */

export type LoremUnit = 'words' | 'sentences' | 'paragraphs'
export type LoremLanguage = 'latin' | 'italian'

export const LOREM_LIMITS: Record<LoremUnit, number> = { words: 5000, sentences: 500, paragraphs: 100 }

const LATIN = (
  'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ' +
  'enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in ' +
  'reprehenderit voluptate velit esse cillum eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt ' +
  'culpa qui officia deserunt mollit anim id est laborum at vero eos accusamus iusto odio dignissimos ducimus blanditiis ' +
  'praesentium voluptatum deleniti atque corrupti quos dolores quas molestias excepturi occaecati cupiditate provident ' +
  'similique mollitia animi perspiciatis unde omnis iste natus error voluptatem accusantium doloremque laudantium totam rem ' +
  'aperiam eaque ipsa quae ab illo inventore veritatis quasi architecto beatae vitae dicta explicabo nemo ipsam quia ' +
  'voluptas aspernatur aut odit fugit consequuntur magni dolores eos ratione sequi nesciunt neque porro quisquam'
).split(' ')

const ITALIAN = (
  'il lavoro di squadra rende ogni progetto più semplice quando le persone si ascoltano con attenzione e condividono ' +
  'obiettivi chiari perché la qualità nasce dai dettagli curati giorno dopo giorno sebbene il tempo sembri sempre poco ' +
  'una buona idea ha bisogno di spazio per crescere mentre il codice scritto bene racconta da solo cosa deve fare ' +
  'durante la settimana si alternano riunioni brevi consegne puntuali e momenti di studio che aiutano a migliorare ' +
  'nessuno conosce tutte le risposte ma tutti possono contribuire con esperienza curiosità e un pizzico di pazienza ' +
  'quando un problema sembra grande conviene dividerlo in parti piccole da affrontare una alla volta con metodo ' +
  'la documentazione chiara fa risparmiare ore preziose agli altri e anche a chi la scrive il mese successivo ' +
  'sul tavolo restano appunti schemi e tazze di caffè mentre fuori la città continua il suo ritmo tranquillo'
).split(' ')

const START_LATIN = ['lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing', 'elit']
const START_ITALIAN = ['il', 'lavoro', 'di', 'squadra', 'rende', 'ogni', 'progetto', 'più', 'semplice']

export type Rng = () => number

/** Generatore pseudo-casuale con seme (mulberry32), per testi ripetibili. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface LoremOptions {
  unit: LoremUnit
  count: number
  language?: LoremLanguage
  /** Comincia con «Lorem ipsum dolor sit amet…» (o l'incipit italiano). */
  classicStart?: boolean
  /** `text`: paragrafi separati da riga vuota; `html`: un `<p>` per paragrafo. */
  format?: 'text' | 'html'
  rng?: Rng
}

const clampCount = (unit: LoremUnit, n: number): number =>
  Math.min(LOREM_LIMITS[unit], Math.max(1, Math.floor(Number.isFinite(n) ? n : 1)))

const capitalize = (s: string): string => (s ? s[0]?.toUpperCase() + s.slice(1) : s)

/** Sequenza di parole senza ripetere subito la stessa. */
function pickWords(n: number, vocab: string[], rng: Rng, start: string[]): string[] {
  const out = start.slice(0, n)
  while (out.length < n) {
    let w = vocab[Math.floor(rng() * vocab.length)] as string
    if (w === out[out.length - 1]) w = vocab[(vocab.indexOf(w) + 1) % vocab.length] as string
    out.push(w)
  }
  return out
}

/** Una frase: maiuscola iniziale, qualche virgola nel mezzo, punto finale. */
function sentenceFrom(words: string[], rng: Rng): string {
  const parts = words.map((w, i) =>
    i > 0 && i < words.length - 2 && words.length > 6 && rng() < 0.12 ? `${w},` : w,
  )
  return `${capitalize(parts.join(' '))}.`
}

const between = (rng: Rng, min: number, max: number): number => min + Math.floor(rng() * (max - min + 1))

/** Genera il testo richiesto: N parole, N frasi o N paragrafi. */
export function generateText(opts: LoremOptions): string {
  const rng = opts.rng ?? Math.random
  const vocab = opts.language === 'italian' ? ITALIAN : LATIN
  const startWords =
    opts.classicStart === false ? [] : opts.language === 'italian' ? START_ITALIAN : START_LATIN
  const count = clampCount(opts.unit, opts.count)
  let first = true
  const nextSentence = (len: number): string => {
    const words = pickWords(len, vocab, rng, first ? startWords : [])
    first = false
    return sentenceFrom(words, rng)
  }
  if (opts.unit === 'words') {
    const words = pickWords(count, vocab, rng, startWords)
    return `${capitalize(words.join(' '))}.`
  }
  if (opts.unit === 'sentences') {
    return Array.from({ length: count }, () => nextSentence(between(rng, 6, 14))).join(' ')
  }
  const paragraphs = Array.from({ length: count }, () =>
    Array.from({ length: between(rng, 3, 6) }, () => nextSentence(between(rng, 6, 14))).join(' '),
  )
  return opts.format === 'html' ? paragraphs.map((p) => `<p>${p}</p>`).join('\n') : paragraphs.join('\n\n')
}

export const countWords = (text: string): number =>
  (text.match(/[^\s<>]+/g) ?? []).filter((w) => !/^\/?p$/.test(w)).length
