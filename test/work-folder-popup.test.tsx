// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WorkFolderPopup } from '../src/renderer/src/components/WorkFolderPopup'
import type { GitRepo } from '../src/shared/git'

const repo = (path: string, over: Partial<GitRepo>): GitRepo =>
  ({ id: path, name: 'r', path, description: '', tags: [], projectId: null, ...over }) as GitRepo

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
        onEdit={vi.fn()}
        repos={[]}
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
        onEdit={vi.fn()}
        repos={[]}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText(/Nessuna cartella ancora aperta/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Sfoglia…' }))
    expect(onBrowse).toHaveBeenCalled()
  })

  it('cerca per descrizione e tag della repo e modifica i dettagli', () => {
    const onEdit = vi.fn()
    const r = repo('C:/dev/b', { name: 'b', description: 'app cliente', tags: ['personale'] })
    render(
      <WorkFolderPopup
        current="C:/dev/a"
        recent={['C:/dev/a', 'C:/dev/b']}
        repos={[r]}
        onPick={vi.fn()}
        onBrowse={vi.fn()}
        onRemove={vi.fn()}
        onEdit={onEdit}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText(/app cliente/)).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca cartella' }), {
      target: { value: '#personale' },
    })
    expect(screen.queryByText('a')).toBeNull()
    expect(screen.getByText('b')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Modifica descrizione e tag di b/ }))
    expect(onEdit).toHaveBeenCalledWith(r)
  })
})
