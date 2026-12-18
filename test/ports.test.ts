import { describe, expect, it } from 'vitest'
import {
  isLocalhostAddress,
  isProtectedPid,
  parseNetstat,
  parseSs,
  parseTasklist,
  splitAddress,
  toEntries,
} from '../src/shared/ports'

const NETSTAT = `
Connessioni attive

  Proto  Indirizzo locale        Indirizzo remoto       Stato           PID
  TCP    0.0.0.0:135             0.0.0.0:0              ASCOLTO         1024
  TCP    127.0.0.1:3000          0.0.0.0:0              ASCOLTO         4321
  TCP    127.0.0.1:5173          127.0.0.1:52000        ESTABLISHED     4321
  TCP    [::1]:8080              [::]:0                 ASCOLTO         999
  TCP    192.168.1.5:9000        0.0.0.0:0              ASCOLTO         777
  TCP    0.0.0.0:445             0.0.0.0:0              ASCOLTO         4
`

describe('ports: indirizzi', () => {
  it('riconosce loopback e tutte le interfacce, non la LAN', () => {
    expect(isLocalhostAddress('127.0.0.1')).toBe(true)
    expect(isLocalhostAddress('127.0.0.53%lo')).toBe(true)
    expect(isLocalhostAddress('::1')).toBe(true)
    expect(isLocalhostAddress('0.0.0.0')).toBe(true)
    expect(isLocalhostAddress('192.168.1.5')).toBe(false)
  })

  it('separa indirizzo e porta anche per IPv6 e wildcard ss', () => {
    expect(splitAddress('127.0.0.1:3000')).toEqual({
      address: '127.0.0.1',
      port: 3000,
    })
    expect(splitAddress('[::1]:8080')).toEqual({ address: '::1', port: 8080 })
    expect(splitAddress('*:3000')).toEqual({ address: '0.0.0.0', port: 3000 })
    expect(splitAddress('127.0.0.1:0')).toBeNull()
    expect(splitAddress('nessuna-porta')).toBeNull()
  })
})

describe('ports: Windows', () => {
  it('prende solo le righe in ascolto (indirizzo remoto vuoto), in qualunque lingua', () => {
    const rows = parseNetstat(NETSTAT)
    expect(rows.map((r) => [r.address, r.port, r.pid])).toEqual([
      ['0.0.0.0', 135, 1024],
      ['127.0.0.1', 3000, 4321],
      ['::1', 8080, 999],
      ['192.168.1.5', 9000, 777],
      ['0.0.0.0', 445, 4],
    ])
  })

  it('legge nome e pid da tasklist', () => {
    const names = parseTasklist(
      '"node.exe","4321","Console","1","45.000 K"\r\n"svchost.exe","1024","Services","0","12 K"\n',
    )
    expect(names.get(4321)).toBe('node.exe')
    expect(names.get(1024)).toBe('svchost.exe')
  })
})

describe('ports: Linux', () => {
  it('legge indirizzo, porta, programma e pid da ss', () => {
    const out = [
      'LISTEN 0 511 127.0.0.1:3000 0.0.0.0:* users:(("node",pid=4321,fd=21))',
      'LISTEN 0 4096 127.0.0.53%lo:53 0.0.0.0:* users:(("systemd-resolve",pid=612,fd=13))',
      'LISTEN 0 128 [::]:22 [::]:* ',
    ].join('\n')
    const parsed = parseSs(out)
    expect(parsed.rows).toEqual([
      { address: '127.0.0.1', port: 3000, pid: 4321 },
      { address: '127.0.0.53%lo', port: 53, pid: 612 },
    ])
    expect(parsed.names.get(4321)).toBe('node')
    expect(parsed.hidden).toBe(1)
  })
})

describe('ports: elenco e protezioni', () => {
  it('mostra solo le porte di localhost, senza doppioni, ordinate per porta', () => {
    const entries = toEntries(
      [
        { address: '0.0.0.0', port: 3000, pid: 10 },
        { address: '::1', port: 3000, pid: 10 },
        { address: '0.0.0.0', port: 3000, pid: 10 },
        { address: '192.168.1.5', port: 9000, pid: 11 },
        { address: '127.0.0.1', port: 80, pid: 12 },
      ],
      new Map([
        [10, 'node.exe'],
        [12, 'nginx'],
      ]),
      999,
      'linux',
    )
    expect(entries.map((e) => [e.port, e.pid, e.name])).toEqual([
      [80, 12, 'nginx'],
      [3000, 10, 'node.exe'],
      [3000, 10, 'node.exe'],
    ])
  })

  it('non termina pid di sistema, l’app stessa o pid non validi', () => {
    expect(isProtectedPid(4, 999, 'win32')).toBe(true)
    expect(isProtectedPid(1024, 999, 'win32')).toBe(false)
    expect(isProtectedPid(1, 999, 'linux')).toBe(true)
    expect(isProtectedPid(999, 999, 'linux')).toBe(true)
    expect(isProtectedPid(0, 999, 'linux')).toBe(true)
    expect(isProtectedPid(4321, 999, 'linux')).toBe(false)
  })
})
