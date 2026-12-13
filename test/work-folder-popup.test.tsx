// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WorkFolderPopup } from '../src/renderer/src/components/WorkFolderPopup'

describe('popup cartella di lavoro', () => {
  afterEach(() => cleanup())

  it('elenca le cartelle già aperte e applica quella scelta', () => {
    const onPick = vi.fn()
    render(
      <WorkFolderPopup
        current="C:/dev/a"
        recent={['C:/dev/a', 'C:/dev/b']}
        onPick={onPick}
        onBrowse={vi.fn()}
        onRemove={vi.fn()}
        onClose={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByText('b'))
    expect(onPick).toHaveBeenCalledWith('C:/dev/b')
  })

  it('con nessuna cartella mostra il suggerimento e «Sfoglia…» sempre disponibile', () => {
    const onBrowse = vi.fn()
    render(
      <WorkFolderPopup
        current=""
        recent={[]}
        onPick={vi.fn()}
        onBrowse={onBrowse}
        onRemove={vi.fn()}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText(/Nessuna cartella ancora aperta/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Sfoglia…' }))
    expect(onBrowse).toHaveBeenCalled()
  })
})
