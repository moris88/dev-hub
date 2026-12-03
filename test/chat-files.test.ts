import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { pdfText, readAttachment } from '../src/main/services/chat-files'

/** PDF minimo (una pagina, un testo) con tabella xref corretta. */
function tinyPdf(text: string): Uint8Array {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 100] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${`BT /F1 18 Tf 20 50 Td (${text}) Tj ET`.length} >>\nstream\nBT /F1 18 Tf 20 50 Td (${text}) Tj ET\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objs.forEach((o, i) => {
    offsets.push(out.length)
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return new TextEncoder().encode(out)
}

describe('lettura allegati', () => {
  it('estrae il testo da un PDF', async () => {
    const r = await pdfText(tinyPdf('Ciao dal PDF'))
    expect(r.pages).toBe(1)
    expect(r.text).toContain('Ciao dal PDF')
  })

  it('legge PDF e Markdown dal disco', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'att-'))
    await writeFile(path.join(dir, 'a.pdf'), tinyPdf('Contratto 42'))
    await writeFile(path.join(dir, 'b.md'), '# Titolo\n\nCorpo')
    const pdf = await readAttachment(path.join(dir, 'a.pdf'))
    expect(pdf).toMatchObject({ name: 'a.pdf', kind: 'pdf', pages: 1, truncated: false })
    expect(pdf.text).toContain('Contratto 42')
    const md = await readAttachment(path.join(dir, 'b.md'))
    expect(md).toMatchObject({ kind: 'md', text: '# Titolo\n\nCorpo', pages: null })
  })

  it('rifiuta formati diversi, file vuoti e PDF rotti', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'att-'))
    await writeFile(path.join(dir, 'x.docx'), 'x')
    await writeFile(path.join(dir, 'vuoto.md'), '  \n')
    await writeFile(path.join(dir, 'rotto.pdf'), 'non sono un pdf')
    await expect(readAttachment(path.join(dir, 'x.docx'))).rejects.toThrow(/solo file PDF e Markdown/)
    await expect(readAttachment(path.join(dir, 'vuoto.md'))).rejects.toThrow(/vuoto/)
    await expect(readAttachment(path.join(dir, 'rotto.pdf'))).rejects.toThrow(/PDF leggibile/)
  })
})
