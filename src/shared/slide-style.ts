/**
 * Stili inline consentiti nelle slide (deck convertiti da pptx con `style="…"`).
 * Solo proprietà di aspetto e di layout: niente `url()`, `expression`, `@import` o caratteri che possano uscire dal valore.
 */
const ALLOWED_PROPERTIES = new Set([
  'color',
  'background',
  'background-color',
  'border',
  'border-top',
  'border-bottom',
  'border-left',
  'border-right',
  'border-color',
  'border-width',
  'border-style',
  'border-radius',
  'box-shadow',
  'opacity',
  'font-size',
  'font-weight',
  'font-style',
  'font-family',
  'line-height',
  'letter-spacing',
  'text-align',
  'text-transform',
  'vertical-align',
  'margin',
  'margin-top',
  'margin-bottom',
  'margin-left',
  'margin-right',
  'padding',
  'padding-top',
  'padding-bottom',
  'padding-left',
  'padding-right',
  'width',
  'min-width',
  'max-width',
  'height',
  'min-height',
  'max-height',
  'display',
  'flex',
  'flex-direction',
  'flex-wrap',
  'justify-content',
  'align-items',
  'align-self',
  'gap',
  'grid-template-columns',
  'grid-template-rows',
  'grid-column',
  'grid-row',
  'position',
  'top',
  'right',
  'bottom',
  'left',
])

/** Valori con solo lettere, cifre, spazi e i segni usati da colori, misure e funzioni semplici come `rgba()`. */
const SAFE_VALUE = /^[\w\s#.%(),+\-/]+$/

/** Filtra una stringa `style` e tiene solo le dichiarazioni consentite; le altre spariscono in silenzio. */
export function filterSlideStyle(css: string): string {
  const kept: string[] = []
  for (const declaration of css.split(';')) {
    const colon = declaration.indexOf(':')
    if (colon < 0) continue
    const property = declaration.slice(0, colon).trim().toLowerCase()
    const value = declaration.slice(colon + 1).trim()
    if (!ALLOWED_PROPERTIES.has(property)) continue
    if (!value || !SAFE_VALUE.test(value) || /url\s*\(|expression|image-set/i.test(value)) continue
    kept.push(`${property}: ${value}`)
  }
  return kept.join('; ')
}

/** Nodo HTML minimo (struttura hast) su cui lavora il plugin. */
export type StyleNode = {
  properties?: Record<string, unknown>
  children?: StyleNode[]
}

/** Ripulisce in place gli attributi `style` di tutto l'albero; un `style` vuoto viene tolto. */
export function cleanSlideStyles(node: StyleNode): void {
  const props = node.properties
  if (props && typeof props.style === 'string') {
    const clean = filterSlideStyle(props.style)
    if (clean) props.style = clean
    else delete props.style
  }
  for (const child of node.children ?? []) cleanSlideStyles(child)
}

/** Plugin rehype: applica `cleanSlideStyles` all'albero della slide. */
export function slideStylePlugin() {
  return (tree: StyleNode) => cleanSlideStyles(tree)
}
