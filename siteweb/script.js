const tabs = [...document.querySelectorAll('[role="tab"]')]

function select(tab) {
  for (const t of tabs) {
    const active = t === tab
    t.setAttribute('aria-selected', String(active))
    t.tabIndex = active ? 0 : -1
    document.getElementById(t.getAttribute('aria-controls')).hidden = !active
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

// Una schermata compare solo se il file esiste: altrimenti resta il segnaposto. Col tema chiaro si usa
// la versione in screenshots/light/ e, finché manca, quella scura in screenshots/.
const LIGHT_DIR = 'screenshots/light/'
const missingShots = new Set()
const shots = [...document.querySelectorAll('.shot img')].map((img) => {
  const file = img.getAttribute('src').split('/').pop()
  return { img, dark: `screenshots/${file}`, light: `${LIGHT_DIR}${file}` }
})

function themeShots() {
  const useLight = document.documentElement.dataset.theme === 'light'
  for (const { img, dark, light } of shots) {
    const source = useLight && !missingShots.has(light) ? light : dark
    if (img.getAttribute('src') !== source) img.src = source
  }
}

for (const { img } of shots) {
  const show = () => img.parentElement.classList.add('has-image')
  if (img.complete && img.naturalWidth > 0) show()
  img.addEventListener('load', show)
  img.addEventListener('error', () => {
    const source = img.getAttribute('src')
    if (!source.startsWith(LIGHT_DIR)) {
      img.parentElement.classList.remove('has-image')
      return
    }
    missingShots.add(source)
    themeShots()
  })
}

themeShots()
// theme.js scrive data-theme su <html>, anche quando cambia il tema di sistema.
new MutationObserver(themeShots).observe(document.documentElement, { attributeFilter: ['data-theme'] })

// Il pulsante punta all'installer dell'ultima release. Se GitHub non risponde resta il link alla pagina.
async function updateDownload() {
  const response = await fetch('https://api.github.com/repos/moris88/dev-hub/releases/latest')
  if (!response.ok) return
  const release = await response.json()
  const installer = release.assets?.find((asset) => asset.name.endsWith('.exe'))
  if (!installer) return
  const version = release.tag_name.replace(/^v/, '')
  const size = Math.round(installer.size / 1024 / 1024)
  for (const link of document.querySelectorAll('[data-download]')) link.href = installer.browser_download_url
  for (const meta of document.querySelectorAll('[data-meta]')) {
    meta.textContent = `Versione ${version}, ${size} MB, Windows 11`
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
  const panel = document.getElementById(tab.getAttribute('aria-controls'))
  const text = panel.querySelector('.panel-text')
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
