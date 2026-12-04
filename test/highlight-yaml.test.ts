import { WORKFLOW_TEMPLATES } from '@shared/git-actions'
import { describe, expect, it } from 'vitest'
import { highlightYaml } from '../src/renderer/src/lib/highlight'

// l’espressione di GitHub va scritta a pezzi: non è un segnaposto di JavaScript
const expr = ['$', '{{ true }}'].join('')

describe('colorazione YAML', () => {
  it('non cambia mai il testo (il cursore deve restare allineato)', () => {
    const samples = WORKFLOW_TEMPLATES.map((t) => t.content('pnpm', 'main'))
    for (const s of [...samples, 'a: "x # y" # z\n- b: \'c\'\n', ''])
      expect(
        highlightYaml(s)
          .map((t) => t.text)
          .join(''),
      ).toBe(s)
  })

  it('riconosce chiavi, stringhe, commenti ed espressioni', () => {
    const types = highlightYaml(`run: "x" # nota\nif: ${expr}`)
      .filter((t) => t.type)
      .map((t) => `${t.type}:${t.text}`)
    expect(types).toEqual(['keyword:run', 'string:"x"', 'comment:# nota', 'keyword:if', `variable:${expr}`])
  })
})
