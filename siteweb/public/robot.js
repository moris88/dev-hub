// Robottino del sito: segue la pagina, spiega ogni sezione nel fumetto e, con la rotellina,
// passa da una sezione all'altra. Tutto il testo sta qui, in italiano.

const STEPS = [
  {
    id: 'hero',
    el: () => document.querySelector('.hero'),
    text: 'Benvenuto! Dev Hub è un’app desktop per Windows e Linux: task, calendario, note, Git e AI in un solo posto.',
  },
  {
    id: 'beta',
    el: () => document.getElementById('beta-titolo')?.closest('section'),
    text: 'Siamo in beta: le funzioni principali sono pronte, alcune parti si stanno ancora rifinendo.',
  },
  {
    id: 'sezioni',
    el: () => document.getElementById('sezioni'),
    text: 'Ecco le sezioni dell’app. Scegline una per vedere un’anteprima con dati di esempio.',
  },
  {
    id: 'citazione',
    el: () => document.getElementById('citazione'),
    text: 'Task, calendario, codice e AI nello stesso posto: il lavoro non si spezza tra dieci finestre.',
  },
  {
    id: 'planning',
    el: () => document.getElementById('codice-titolo')?.closest('section'),
    text: 'Planning ti accompagna dalla richiesta al codice: requisiti, piano, esecuzione e chiusura, con controlli a ogni passo.',
  },
  {
    id: 'ai',
    el: () => document.getElementById('ai-titolo')?.closest('section'),
    text: 'L’AI è facoltativa: la usi solo quando la chiami, con API o Claude Code. Alcuni dati personali vengono oscurati prima dell’invio.',
  },
  {
    id: 'altro',
    el: () => document.getElementById('altro-titolo')?.closest('section'),
    text: 'Nella stessa app trovi anche email, documenti, diagrammi, backup e strumenti per sviluppatori.',
  },
  {
    id: 'per-chi',
    el: () => document.getElementById('per-chi-titolo')?.closest('section'),
    text: 'Per chi è: per chi lavora su più progetti e vuole tenere insieme task, calendario e codice.',
  },
  {
    id: 'dati',
    el: () => document.querySelector('.data'),
    text: 'I dati restano sul tuo computer, in una cartella che scegli tu.',
  },
  {
    id: 'tasti',
    el: () => document.getElementById('tasti-titolo')?.closest('section'),
    text: 'Pensata per la tastiera: scorciatoie per cercare, catturare e passare da una sezione all’altra.',
  },
  {
    id: 'installa',
    el: () => document.getElementById('installa-titolo')?.closest('section'),
    text: 'Scarichi l’installer per Windows, o la AppImage e il .deb per Linux. Il pulsante scarica direttamente il file.',
  },
  {
    id: 'versioni',
    el: () => document.getElementById('versioni-titolo')?.closest('section'),
    text: 'Qui trovi cosa è cambiato in ogni versione, dalla più recente.',
  },
  {
    id: 'domande',
    el: () => document.getElementById('domande-titolo')?.closest('section'),
    text: 'Le domande più frequenti, con le risposte.',
  },
  {
    id: 'invito',
    el: () => document.getElementById('invito-titolo')?.closest('section'),
    text: 'Provalo sul tuo computer: scarica l’installer e crea il primo task in pochi minuti.',
  },
]

const PHRASES = [
  'Ti serve una mano? Scorri con la rotellina e ti porto da una sezione all’altra.',
  'Clicca su di me per nascondere o riaprire la spiegazione.',
  'Premi Ctrl+K per cercare in tutto il sito.',
  'Cambia la modalità di guida con il pulsante qui sotto.',
]

const robot = document.querySelector('.site-robot')
const figure = robot.querySelector('.robot-figure')
const bubble = robot.querySelector('.robot-bubble')
const bubbleText = bubble.querySelector('p')
const guideToggle = robot.querySelector('.robot-guide-toggle')
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
const GUIDE_KEY = 'devhub-site:guide'

const readGuide = () => {
  try {
    return localStorage.getItem(GUIDE_KEY) !== 'off'
  } catch {
    return true
  }
}

let guided = readGuide()
let stepIndex = -1
let talking = false
let busy = false
let busyTimer = 0

const steps = STEPS.map((step) => ({ ...step, node: step.el() })).filter((step) => step.node)

function setGuided(on) {
  guided = on
  guideToggle.setAttribute('aria-pressed', String(on))
  guideToggle.textContent = on ? 'Guida: attiva' : 'Guida: spenta'
  try {
    localStorage.setItem(GUIDE_KEY, on ? 'on' : 'off')
  } catch {
    // senza memoria resta la scelta della visita
  }
  update()
}

function say(text) {
  talking = true
  bubbleText.textContent = text
  bubble.hidden = false
  // la bocca si ferma dopo un po', così il fumetto non resta «parlante» per sempre
  clearTimeout(say.timer)
  say.timer = setTimeout(() => {
    talking = false
  }, 2600)
}

// Indice della sezione in lettura: l'ultima il cui titolo è già passato metà schermo.
function currentIndex() {
  const line = innerHeight * 0.2
  let index = 0
  steps.forEach((step, i) => {
    if (step.node.getBoundingClientRect().top <= line) index = i
  })
  return index
}

// Il robottino resta fisso in basso a destra: cambia solo il fumetto, con la frase della sezione in lettura.
function update() {
  if (!steps.length) return
  if (!guided) {
    if (stepIndex !== -2) {
      stepIndex = -2
      say('Guida spenta: scorri liberamente. Riaccendila con il pulsante qui sotto.')
    }
    return
  }
  const index = currentIndex()
  if (index !== stepIndex) {
    stepIndex = index
    say(steps[index].text)
  }
}

// Aggiornamento diretto a ogni scroll: il calcolo è leggero e non dipende da requestAnimationFrame.
addEventListener('scroll', update, { passive: true })
addEventListener('resize', update)

// La rotellina cambia sezione solo sulla pagina: dentro un elenco che scorre o una finestra aperta lascia fare.
function insideScroller(node) {
  for (let n = node; n && n !== document.body; n = n.parentElement) {
    if (n.scrollHeight > n.clientHeight + 1) {
      const overflow = getComputedStyle(n).overflowY
      if (overflow === 'auto' || overflow === 'scroll') return true
    }
  }
  return false
}

// Passaggio tra due «diapositive»: lo scroll è animato fotogramma per fotogramma con una curva morbida,
// così il movimento non ha scatti. Il robottino si muove nello stesso momento.
const SLIDE_MS = 950
let slideFrame = 0

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

function goTo(step) {
  const target = step.node.getBoundingClientRect().top + scrollY - 72
  clearTimeout(slideFrame)
  // `scroll-behavior: smooth` sulla pagina farebbe partire un secondo scorrimento: lo disattiviamo qui.
  if (reduceMotion) {
    scrollTo({ top: target, behavior: 'instant' })
    return
  }
  const start = scrollY
  const distance = target - start
  const began = performance.now()
  // Un passo ogni 16 ms: fluido, e continua anche se la scheda non è in primo piano.
  const tick = () => {
    const t = Math.min(1, (performance.now() - began) / SLIDE_MS)
    scrollTo({
      top: start + distance * easeInOutCubic(t),
      behavior: 'instant',
    })
    // Aggiorniamo il robottino a ogni passo: non dipendiamo dall'evento di scroll del browser.
    update()
    if (t < 1) slideFrame = setTimeout(tick, 16)
  }
  tick()
}

addEventListener(
  'wheel',
  (event) => {
    if (!guided || !steps.length || event.ctrlKey) return
    if (document.querySelector('dialog[open]') || insideScroller(event.target)) return
    const direction = Math.sign(event.deltaY)
    if (!direction) return
    // Un gesto continuo (trackpad) manda molti eventi: finché il salto non è finito li ignoriamo.
    if (busy) {
      event.preventDefault()
      return
    }
    // Partiamo dalla sezione in lettura: avanti va alla successiva; indietro torna all'inizio
    // di quella corrente se ci siamo già dentro, altrimenti alla precedente.
    const current = currentIndex()
    const top = steps[current].node.getBoundingClientRect().top
    const next = direction > 0 ? current + 1 : top < -60 ? current : current - 1
    if (next < 0 || next >= steps.length) return
    const index = next
    event.preventDefault()
    busy = true
    goTo(steps[index])
    clearTimeout(busyTimer)
    busyTimer = setTimeout(() => {
      busy = false
    }, SLIDE_MS + 120)
  },
  { passive: false },
)

figure.addEventListener('click', () => {
  if (talking) {
    talking = false
    bubble.hidden = true
    return
  }
  const phrase = PHRASES[Math.floor(Math.random() * PHRASES.length)]
  say(phrase)
})

guideToggle.addEventListener('click', () => setGuided(!guided))

setGuided(guided)
