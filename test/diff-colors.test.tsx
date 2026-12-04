// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { PatchView } from '../src/renderer/src/modules/git/PatchView'

describe('colori del diff', () => {
  afterEach(cleanup)

  it('aggiunte in verde e righe tolte in rosso, senza usare il colore primario', () => {
    render(<PatchView patch={'-vecchia\n+nuova'} />)
    expect(screen.getByText('+nuova').className).toContain('green')
    expect(screen.getByText('+nuova').className).not.toContain('emerald')
    expect(screen.getByText('-vecchia').className).toContain('red')
  })
})
