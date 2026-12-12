const tabs = [...document.querySelectorAll('[role="tab"]')]

function select(tab) {
  for (const t of tabs) {
    const active = t === tab
    t.setAttribute('aria-selected', String(active))
    t.tabIndex = active ? 0 : -1
    const panel = t.getAttribute('aria-controls')
    document.getElementById(panel).hidden = !active
    // I testi della sezione stanno sotto la finestra simulata, fuori dal riquadro.
    document.getElementById(panel.replace('panel-', 'text-')).hidden = !active
  }
}

for (const [i, tab] of tabs.entries()) {
  tab.addEventListener('click', () => select(tab))
  tab.addEventListener('keydown', (event) => {
    const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight'
    const back = event.key === 'ArrowUp' || event.key === 'ArrowLeft'
    if (!forward && !back) return
    event.preventDefault()
    const next = tabs[(i + (forward ? 1 : -1) + tabs.length) % tabs.length]
    select(next)
    next.focus()
  })
}

// I pulsanti puntano ai file dell'ultima release tramite il server del sito (`/api/release` e
// `/download/<sistema>`, in src/app.js). Se il server non risponde restano i link alla pagina della release.
// Il pulsante del sistema di chi visita diventa quello principale.
const downloadLinks = [...document.querySelectorAll('[data-download]')]
const isLinux = /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent)
if (isLinux) {
  for (const link of downloadLinks) {
    link.classList.toggle('secondary', link.dataset.download !== 'linux-appimage')
  }
}

async function updateDownload() {
  const response = await fetch('/api/release')
  if (!response.ok) return
  const release = await response.json()
  for (const link of downloadLinks) {
    const file = release.downloads?.[link.dataset.download]
    if (!file) continue
    link.href = `/download/${link.dataset.download}`
    link.title = `${file.name}, ${file.sizeMb} MB`
  }
  for (const meta of document.querySelectorAll('[data-meta]')) {
    meta.firstChild.textContent = `Versione ${release.version} · Windows 10 e 11 · Linux a 64 bit · `
  }
}

updateDownload().catch(() => {})

// Ricerca nel sito (Ctrl+K), come quella dell'app. L'indice è costruito leggendo la pagina.
const dialog = document.querySelector('.search-dialog')
const input = dialog.querySelector('input')
const results = dialog.querySelector('.search-results')
const empty = dialog.querySelector('.search-empty')

// Minuscole e senza accenti, così «attivita» trova «attività».
const normalize = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')

const textOf = (element) => element.textContent.replace(/\s+/g, ' ').trim()

const sectionEntries = tabs.map((tab) => {
  const text = document.getElementById(tab.getAttribute('aria-controls').replace('panel-', 'text-'))
  return {
    title: textOf(tab),
    detail: textOf(text.querySelector('h3')),
    content: textOf(text),
    open() {
      select(tab)
      document.getElementById('sezioni').scrollIntoView()
      tab.focus({ preventScroll: true })
      tab.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    },
  }
})

const pageEntries = [
  ...document.querySelectorAll('.facts > div, .shortcuts li, .steps li, .releases > li'),
].map((block) => {
  const title = block.querySelector('h3, dt')
  return {
    title: textOf(title),
    detail: textOf(block.closest('section').querySelector('h2')),
    content: textOf(block),
    open() {
      block.tabIndex = -1
      block.scrollIntoView({ block: 'center' })
      block.focus({ preventScroll: true })
    },
  }
})

const entries = [...sectionEntries, ...pageEntries].map((entry) => ({
  ...entry,
  haystack: normalize(`${entry.title} ${entry.detail} ${entry.content}`),
}))

let matches = []
let current = 0

function highlight(index) {
  current = index
  for (const [i, option] of [...results.children].entries()) {
    option.setAttribute('aria-selected', String(i === current))
  }
  const option = results.children[current]
  if (!option) {
    input.removeAttribute('aria-activedescendant')
    return
  }
  input.setAttribute('aria-activedescendant', option.id)
  option.scrollIntoView({ block: 'nearest' })
}

function choose(entry) {
  dialog.close()
  entry.open()
}

function search() {
  const words = normalize(input.value).split(/\s+/).filter(Boolean)
  // Prima le voci che hanno le parole nel titolo.
  const score = (entry) => words.filter((word) => normalize(entry.title).includes(word)).length
  matches = words.length
    ? entries
        .filter((entry) => words.every((word) => entry.haystack.includes(word)))
        .sort((a, b) => score(b) - score(a))
    : sectionEntries
  results.replaceChildren(
    ...matches.map((entry, i) => {
      const option = document.createElement('button')
      option.type = 'button'
      option.id = `result-${i}`
      option.tabIndex = -1
      option.setAttribute('role', 'option')
      const title = document.createElement('strong')
      title.textContent = entry.title
      const detail = document.createElement('span')
      detail.textContent = entry.detail
      option.append(title, detail)
      option.addEventListener('click', () => choose(entry))
      option.addEventListener('mousemove', () => highlight(i))
      return option
    }),
  )
  empty.hidden = matches.length > 0
  highlight(0)
}

function openSearch() {
  if (dialog.open) return
  input.value = ''
  dialog.showModal()
  search()
  input.focus()
}

for (const button of document.querySelectorAll('[data-search-open]')) {
  button.addEventListener('click', openSearch)
}
dialog.querySelector('[data-search-close]').addEventListener('click', () => dialog.close())
// Un clic sullo sfondo chiude la ricerca.
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close()
})

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    openSearch()
  }
})

input.addEventListener('input', search)
input.addEventListener('keydown', (event) => {
  // In un campo di ricerca il primo Esc svuoterebbe solo il testo: qui chiude subito.
  if (event.key === 'Escape') {
    event.preventDefault()
    dialog.close()
    return
  }
  if (!matches.length) return
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const step = event.key === 'ArrowDown' ? 1 : -1
    highlight((current + step + matches.length) % matches.length)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    choose(matches[current])
  }
})
