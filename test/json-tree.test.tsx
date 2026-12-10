// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { JsonTree } from '../src/renderer/src/components/JsonTree'

afterEach(cleanup)

describe('JsonTree con JSON grandi', () => {
  it('mostra solo la prima pagina di un array enorme e il resto a richiesta', async () => {
    const big = { rows: Array.from({ length: 50_000 }, (_, i) => ({ id: i })) }
    render(<JsonTree value={big} />)
    // Aperto in automatico: 20 elementi, non 50.000.
    expect(screen.getAllByRole('button', { name: /^Apri \d+$/ })).toHaveLength(20)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Mostra altri 100 di 49980/ }))
    })
    expect(screen.getAllByRole('button', { name: /^Apri \d+$/ })).toHaveLength(120)
  })

  it('taglia le stringhe lunghe e le mostra intere a richiesta', async () => {
    render(<JsonTree value={{ s: 'x'.repeat(5000) }} />)
    const tree = screen.getByRole('region', { name: 'Albero JSON' })
    expect(tree.textContent).not.toContain('x'.repeat(301))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /mostra tutto/ }))
    })
    expect(tree.textContent).toContain('x'.repeat(5000))
  })

  it('«espandi» su un nodo apre i livelli sotto di lui', async () => {
    render(<JsonTree value={{ a: { b: { c: { d: 'profondo' } } } }} />)
    const tree = screen.getByRole('region', { name: 'Albero JSON' })
    expect(tree.textContent).not.toContain('profondo')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'espandi' }))
    })
    expect(tree.textContent).toContain('profondo')
  })
})
