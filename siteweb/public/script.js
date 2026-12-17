// I pulsanti di download puntano al file dell'ultima release tramite il server del sito (`/download/<sistema>`,
// in src/app.js). Se il server non risponde restano i link alla pagina delle release.
// Su Linux il pulsante principale diventa la AppImage.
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

// Tema chiaro/scuro: la scelta resta salvata nel browser. Il primo disegno è già nel tema giusto (script inline in index.html).
const themeButton = document.querySelector('.theme-toggle')
themeButton?.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = next
  localStorage.setItem('devhub-site-theme', next)
})

// «Scarica» nell'intestazione porta all'ultima sezione, quella con i pulsanti di download in fondo alla pagina.
// Lo scorrimento allinea la sezione a pagina intera, come le altre schermate.
const headerDownload = document.querySelector('.site-header a[href="#download"]')
const lastSection = document.getElementById('invito-titolo')?.closest('section')
headerDownload?.addEventListener('click', (event) => {
  if (!lastSection) return
  event.preventDefault()
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const top = lastSection.getBoundingClientRect().top + scrollY - 72
  window.scrollTo({ top, behavior: calm ? 'auto' : 'smooth' })
  history.replaceState(null, '', '#invito-titolo')
})

// Prima schermata: una goccia di luce segue il mouse con un ritardo morbido (effetto liquido),
// e il testo si sposta di poco in direzione opposta. Con «riduci movimento» attivo resta tutto fermo.
;(() => {
  const hero = document.querySelector('.hero')
  if (!hero) return
  const calmMotion = matchMedia('(prefers-reduced-motion: reduce)')
  // Posizione reale del puntatore (target) e posizione mostrata (corrente), in pixel dentro la prima schermata.
  const target = { x: 0, y: 0 }
  const current = { x: 0, y: 0 }
  let frame = 0

  const center = () => {
    const box = hero.getBoundingClientRect()
    return { x: box.width * 0.7, y: box.height * 0.4 }
  }

  // Ogni fotogramma la goccia si avvicina al puntatore di una frazione della distanza: così segue con un ritardo.
  const step = () => {
    current.x += (target.x - current.x) * 0.12
    current.y += (target.y - current.y) * 0.12
    const box = hero.getBoundingClientRect()
    const nx = current.x / box.width
    const ny = current.y / box.height
    hero.style.setProperty('--bx', `${current.x.toFixed(1)}px`)
    hero.style.setProperty('--by', `${current.y.toFixed(1)}px`)
    hero.style.setProperty('--px', `${((0.5 - nx) * 16).toFixed(1)}px`)
    hero.style.setProperty('--py', `${((0.5 - ny) * 10).toFixed(1)}px`)
    const moving = Math.abs(target.x - current.x) + Math.abs(target.y - current.y) > 0.3
    // Un passo ogni 16 ms: come nel robottino, funziona anche se il fotogramma è sospeso.
    frame = moving ? setTimeout(step, 16) : 0
  }

  const run = () => {
    if (!frame) frame = setTimeout(step, 16)
  }

  // La goccia parte dal punto di riposo, non dall'angolo.
  const start = center()
  target.x = start.x
  target.y = start.y
  current.x = start.x
  current.y = start.y
  run()

  hero.addEventListener('pointermove', (event) => {
    if (calmMotion.matches) return
    const box = hero.getBoundingClientRect()
    target.x = event.clientX - box.left
    target.y = event.clientY - box.top
    // La goccia compare solo quando il mouse è sulle scritte.
    hero.classList.toggle('is-over-text', Boolean(event.target.closest('.hero-copy')))
    run()
  })

  // Uscendo dalla prima schermata la goccia torna piano nel suo punto di riposo.
  hero.addEventListener('pointerleave', () => {
    hero.classList.remove('is-over-text')
    if (calmMotion.matches) return
    const rest = center()
    target.x = rest.x
    target.y = rest.y
    run()
  })
})()
