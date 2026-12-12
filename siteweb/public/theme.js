// Tema chiaro, scuro o di sistema, come in app. Si carica prima della pagina per evitare lampi.
const THEME_KEY = 'devhub-site.theme'
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

function readTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {}
  return 'system'
}

let theme = readTheme()

function applyTheme() {
  const dark = theme === 'system' ? systemDark.matches : theme === 'dark'
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]').content = dark ? '#080d12' : '#f1f5f9'
  for (const button of document.querySelectorAll('[data-theme-choice]')) {
    button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme))
  }
}

applyTheme()
systemDark.addEventListener('change', applyTheme)

document.addEventListener('DOMContentLoaded', () => {
  for (const button of document.querySelectorAll('[data-theme-choice]')) {
    button.addEventListener('click', () => {
      theme = button.dataset.themeChoice
      try {
        localStorage.setItem(THEME_KEY, theme)
      } catch {}
      applyTheme()
    })
  }
  document.querySelector('.theme-switch').hidden = false
  applyTheme()
})
