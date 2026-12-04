import {
  composeArgs,
  dockerArgs,
  isBuiltinNetwork,
  isDockerRef,
  mapContainer,
  mapNetwork,
  parseJsonLines,
} from '@shared/docker'
import { describe, expect, it } from 'vitest'

describe('docker', () => {
  it('accetta solo nomi e id sicuri', () => {
    expect(isDockerRef('web_1')).toBe(true)
    expect(isDockerRef('a1b2c3d4e5f6')).toBe(true)
    for (const bad of ['', '-rf', 'a b', 'a;b', '$(x)', 'x'.repeat(200), 5, null])
      expect(isDockerRef(bad)).toBe(false)
  })
  it('costruisce gli argomenti per ogni risorsa', () => {
    expect(dockerArgs('container', 'restart', 'web')).toEqual(['restart', 'web'])
    expect(dockerArgs('container', 'remove', 'web')).toEqual(['rm', '-f', 'web'])
    expect(dockerArgs('volume', 'remove', 'dati')).toEqual(['volume', 'rm', 'dati'])
    expect(dockerArgs('network', 'remove', 'rete')).toEqual(['network', 'rm', 'rete'])
    expect(() => dockerArgs('volume', 'stop', 'dati')).toThrow(/eliminare/)
    expect(() => dockerArgs('container', 'stop', '--all')).toThrow(/non valido/)
    expect(composeArgs('up')).toEqual(['compose', 'up', '-d', '--build'])
    expect(composeArgs('down')).toEqual(['compose', 'down'])
  })
  it('legge l’output JSON riga per riga ignorando il rumore', () => {
    const rows = parseJsonLines(
      '{"ID":"abcdef1234567890","Names":"web,alias","Image":"nginx","State":"running","Status":"Up 2 hours","Ports":"80/tcp"}\n\nWARNING x\n{rotto',
    )
    expect(rows).toHaveLength(1)
    expect(mapContainer(rows[0] as never)).toEqual({
      id: 'abcdef123456',
      name: 'web',
      image: 'nginx',
      state: 'running',
      status: 'Up 2 hours',
      ports: '80/tcp',
    })
    expect(mapNetwork({ ID: 'x', Name: 'bridge', Driver: 'bridge', Scope: 'local' }).name).toBe('bridge')
    expect(isBuiltinNetwork('bridge')).toBe(true)
    expect(isBuiltinNetwork('mia')).toBe(false)
  })
})
