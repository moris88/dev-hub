/** Diff unificato tra due testi, per mostrare cosa ha cambiato un task. Codice puro. */

const CONTEXT = 3
const MAX_CELLS = 4_000_000

type Op = { kind: ' ' | '-' | '+'; text: string }

const lines = (text: string): string[] => {
  const out = text.replace(/\r\n?/g, '\n').split('\n')
  if (out.at(-1) === '') out.pop()
  return out
}

/** Confronto riga per riga (sottosequenza comune più lunga); i blocchi enormi si mostrano sostituiti. */
function compare(a: string[], b: string[]): Op[] {
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let end = 0
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end])
    end++
  const x = a.slice(start, a.length - end)
  const y = b.slice(start, b.length - end)
  const middle: Op[] = []
  if (x.length * y.length > MAX_CELLS) {
    for (const text of x) middle.push({ kind: '-', text })
    for (const text of y) middle.push({ kind: '+', text })
  } else {
    const w = y.length + 1
    const table = new Uint32Array((x.length + 1) * w)
    const at = (i: number, j: number) => table[i * w + j] as number
    for (let i = x.length - 1; i >= 0; i--)
      for (let j = y.length - 1; j >= 0; j--)
        table[i * w + j] = x[i] === y[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1))
    let i = 0
    let j = 0
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) {
        middle.push({ kind: ' ', text: x[i] as string })
        i++
        j++
      } else if (i < x.length && (j === y.length || at(i + 1, j) >= at(i, j + 1)))
        middle.push({ kind: '-', text: x[i++] as string })
      else middle.push({ kind: '+', text: y[j++] as string })
    }
  }
  const same = (text: string): Op => ({ kind: ' ', text })
  return [...a.slice(0, start).map(same), ...middle, ...a.slice(a.length - end).map(same)]
}

export function unifiedDiff(before: string, after: string): string {
  const ops = compare(lines(before), lines(after))
  const changed = ops.flatMap((op, i) => (op.kind === ' ' ? [] : [i]))
  if (!changed.length) return ''
  const ranges: [number, number][] = []
  for (const i of changed) {
    const from = Math.max(0, i - CONTEXT)
    const to = Math.min(ops.length, i + CONTEXT + 1)
    const last = ranges.at(-1)
    if (last && from <= last[1]) last[1] = to
    else ranges.push([from, to])
  }
  const out: string[] = []
  let a = 1
  let b = 1
  let done = 0
  for (const [from, to] of ranges) {
    for (; done < from; done++) {
      a++
      b++
    }
    const part = ops.slice(from, to)
    const removed = part.filter((o) => o.kind !== '+').length
    const added = part.filter((o) => o.kind !== '-').length
    out.push(`@@ -${removed ? a : a - 1},${removed} +${added ? b : b - 1},${added} @@`)
    for (const op of part) out.push(`${op.kind}${op.text}`)
    a += removed
    b += added
    done = to
  }
  return out.join('\n')
}
