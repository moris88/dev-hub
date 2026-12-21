import { cleanSlideStyles, filterSlideStyle, type StyleNode } from '@shared/slide-style'
import { describe, expect, it } from 'vitest'

describe('filterSlideStyle', () => {
  it('tiene colori, sfondi e layout dei deck', () => {
    expect(filterSlideStyle('color:#B85042')).toBe('color: #B85042')
    expect(filterSlideStyle('background:#2B2522;color:#FFFFFF')).toBe('background: #2B2522; color: #FFFFFF')
    expect(filterSlideStyle('grid-template-columns:26fr 26fr 26fr 26fr')).toBe(
      'grid-template-columns: 26fr 26fr 26fr 26fr',
    )
    expect(filterSlideStyle('background:rgba(0, 0, 0, 0.5)')).toBe('background: rgba(0, 0, 0, 0.5)')
  })

  it('scarta le proprietà non in lista', () => {
    expect(filterSlideStyle('position:fixed;color:red;behavior:url(x)')).toBe('position: fixed; color: red')
    expect(filterSlideStyle('animation:spin 1s')).toBe('')
  })

  it('scarta url, expression e valori con caratteri pericolosi', () => {
    expect(filterSlideStyle('background:url(https://evil.example/x.png)')).toBe('')
    expect(filterSlideStyle('background-image:url(x)')).toBe('')
    expect(filterSlideStyle('width:expression(alert(1))')).toBe('')
    expect(filterSlideStyle('color:red}body{display:none')).toBe('')
    expect(filterSlideStyle('font-family:"Comic";color:blue')).toBe('color: blue')
  })

  it('ignora dichiarazioni malformate e vuote', () => {
    expect(filterSlideStyle('')).toBe('')
    expect(filterSlideStyle('colore rosso;color:')).toBe('')
    expect(filterSlideStyle('COLOR:Blue')).toBe('color: Blue')
  })
})

describe('cleanSlideStyles', () => {
  it('pulisce ricorsivamente e toglie gli stili vuoti', () => {
    const tree: StyleNode = {
      properties: {},
      children: [
        {
          properties: { style: 'color:#B85042;position:fixed' },
          children: [{ properties: { style: 'animation:x' } }],
        },
        { properties: { className: 'box', style: 'background:url(x)' } },
      ],
    }
    cleanSlideStyles(tree)
    expect(tree.children?.[0].properties?.style).toBe('color: #B85042; position: fixed')
    expect(tree.children?.[0].children?.[0].properties).toEqual({})
    expect(tree.children?.[1].properties).toEqual({ className: 'box' })
  })
})
