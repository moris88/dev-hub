import { describe, expect, it } from 'vitest'
import { formatSize, selectedBytes, sortBySize } from '../src/shared/node-modules'

describe('node-modules', () => {
  it('ordina per dimensione, le non misurate in fondo per nome', () => {
    const items = [{ name: 'c' }, { name: 'a' }, { name: 'b' }, { name: 'd' }]
    const sizes = { b: 10, d: 500 }
    expect(sortBySize(items, sizes, (i) => i.name).map((i) => i.name)).toEqual(['d', 'b', 'a', 'c'])
  })
  it('somma solo le scelte e formatta fino ai GB', () => {
    expect(selectedBytes(['a', 'x'], { a: 5, b: 7 })).toBe(5)
    expect(formatSize(512)).toBe('512 B')
    expect(formatSize(1536)).toBe('1,5 KB')
    expect(formatSize(3 * 1024 ** 3)).toBe('3,0 GB')
  })
})
