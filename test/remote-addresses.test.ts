import { describe, expect, it } from 'vitest'
import { isVirtualAdapter, preferredAddress, type RemoteAddress, sortAddresses } from '../src/shared/remote'

describe('indirizzi del accesso remoto', () => {
  it('riconosce gli adattatori virtuali Windows e Linux', () => {
    expect(isVirtualAdapter('vEthernet (Default Switch)')).toBe(true)
    expect(isVirtualAdapter('vEthernet (WSL (Hyper-V firewall))')).toBe(true)
    expect(isVirtualAdapter('docker0')).toBe(true)
    expect(isVirtualAdapter('br-3f2a1c')).toBe(true)
    expect(isVirtualAdapter('VirtualBox Host-Only Network')).toBe(true)
    expect(isVirtualAdapter('Tailscale')).toBe(true)
  })

  it('non scambia adattatori reali per virtuali', () => {
    expect(isVirtualAdapter('Wi-Fi 2')).toBe(false)
    expect(isVirtualAdapter('Wi-Fi')).toBe(false)
    expect(isVirtualAdapter('Ethernet')).toBe(false)
    expect(isVirtualAdapter('wlp3s0')).toBe(false)
    expect(isVirtualAdapter('eth0')).toBe(false)
  })

  const list: RemoteAddress[] = [
    { address: '172.31.224.1', name: 'vEthernet (Default Switch)' },
    { address: '192.168.1.17', name: 'Wi-Fi 2' },
    { address: '172.23.80.1', name: 'vEthernet (WSL (Hyper-V firewall))' },
  ]

  it('mette gli indirizzi reali prima dei virtuali', () => {
    expect(sortAddresses(list).map((a) => a.address)).toEqual(['192.168.1.17', '172.31.224.1', '172.23.80.1'])
  })

  it("propone di default l'indirizzo Wi-Fi e non quello di Hyper-V", () => {
    expect(preferredAddress(list)?.address).toBe('192.168.1.17')
  })

  it('ripiega sul primo indirizzo se sono tutti virtuali, e null se non ce ne sono', () => {
    const virtual = list.filter((a) => isVirtualAdapter(a.name))
    expect(preferredAddress(virtual)?.address).toBe('172.31.224.1')
    expect(preferredAddress([])).toBeNull()
  })
})
