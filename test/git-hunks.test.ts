import { hunkPatch, splitHunks } from '@shared/git-hunks'
import { describe, expect, it } from 'vitest'

const header = [
  'diff --git a/a.txt b/a.txt',
  'index 1111111..2222222 100644',
  '--- a/a.txt',
  '+++ b/a.txt',
].join('\n')
const patch = `${header}\n@@ -1,2 +1,2 @@\n-uno\n+UNO\n due\n@@ -10,1 +10,1 @@\n-dieci\n+DIECI\n`

describe('splitHunks', () => {
  it('separa intestazione del file e blocchi', () => {
    const { header: head, hunks } = splitHunks(patch)
    expect(head).toBe(`${header}\n`)
    expect(hunks).toEqual(['@@ -1,2 +1,2 @@\n-uno\n+UNO\n due\n', '@@ -10,1 +10,1 @@\n-dieci\n+DIECI\n'])
  })

  it('senza blocchi non restituisce nulla', () => {
    expect(splitHunks('')).toEqual({ header: '', hunks: [] })
  })
})

describe('hunkPatch', () => {
  it('unisce l’intestazione al blocco scelto', () => {
    expect(hunkPatch(patch, 1)).toBe(`${header}\n@@ -10,1 +10,1 @@\n-dieci\n+DIECI\n`)
  })

  it('indice fuori dai blocchi: null', () => {
    expect(hunkPatch(patch, 2)).toBeNull()
  })
})
