import { describe, expect, it } from 'vitest'
import { downloadButtons, downloadName } from '../src/shared/browser-download'
import { MAX_ATTACHMENT_BYTES } from '../src/shared/types'

describe('browser-download', () => {
  it('offre gli allegati solo se il file ci sta', () => {
    expect(downloadButtons(1000).targets).toEqual(['attachments', 'folder', 'cancel'])
    expect(downloadButtons(0).targets[0]).toBe('attachments')
    expect(downloadButtons(MAX_ATTACHMENT_BYTES + 1).targets).toEqual(['folder', 'cancel'])
  })
  it('pulisce il nome del file', () => {
    expect(downloadName('..\\..\\evil.exe')).toBe('evil.exe')
    expect(downloadName('a:b?.pdf')).toBe('a_b_.pdf')
    expect(downloadName('..')).toBe('download')
    expect(downloadName('')).toBe('download')
  })
})
