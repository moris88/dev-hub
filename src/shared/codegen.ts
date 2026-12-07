import { buildBody, buildHeaders, buildRequestUrl } from './api'
import type { ApiRequest } from './types'

export type SnippetLang = 'fetch' | 'axios' | 'python' | 'php'

export const SNIPPET_LANGS: { id: SnippetLang; label: string }[] = [
  { id: 'fetch', label: 'JavaScript (fetch)' },
  { id: 'axios', label: 'JavaScript (axios)' },
  { id: 'python', label: 'Python (requests)' },
  { id: 'php', label: 'PHP (cURL)' },
]

/** Letterale JavaScript/Python sicuro (JSON è anche un letterale valido in entrambi). */
const lit = (value: string): string => JSON.stringify(value)

/** Letterale PHP tra apici singoli. */
const phpLit = (value: string): string => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`

/** Corpo come testo, e i campi form come coppie (usati solo per il Python). */
function formPairs(req: ApiRequest): [string, string][] {
  return req.form.filter((f) => f.enabled && f.key.trim()).map((f) => [f.key.trim(), f.value])
}

/**
 * Codice della chiamata nel linguaggio scelto. La richiesta deve già avere i segnaposto risolti
 * (come per il cURL): il codice contiene i valori reali, da trattare come segreti.
 */
export function toSnippet(lang: SnippetLang, req: ApiRequest): string {
  const url = buildRequestUrl(req.url, req.params, req.pathVars)
  const headers = buildHeaders(req)
  const body = buildBody(req)
  const method = req.method
  const timeoutMs = req.timeoutSec * 1000

  if (lang === 'fetch') {
    const lines = [`const response = await fetch(${lit(url)}, {`, `  method: ${lit(method)},`]
    if (headers.length)
      lines.push(`  headers: {`, ...headers.map(([k, v]) => `    ${lit(k)}: ${lit(v)},`), `  },`)
    if (body !== undefined && body !== '') lines.push(`  body: ${lit(body)},`)
    lines.push(`  signal: AbortSignal.timeout(${timeoutMs}),`, `});`, `const text = await response.text();`)
    lines.push(`console.log(response.status, text);`)
    return lines.join('\n')
  }

  if (lang === 'axios') {
    const lines = [
      'import axios from "axios";',
      '',
      'const response = await axios({',
      `  method: ${lit(method.toLowerCase())},`,
      `  url: ${lit(url)},`,
    ]
    if (headers.length)
      lines.push(`  headers: {`, ...headers.map(([k, v]) => `    ${lit(k)}: ${lit(v)},`), `  },`)
    if (body !== undefined && body !== '') lines.push(`  data: ${lit(body)},`)
    lines.push(
      `  timeout: ${timeoutMs},`,
      `  validateStatus: () => true,`,
      `});`,
      `console.log(response.status, response.data);`,
    )
    return lines.join('\n')
  }

  if (lang === 'python') {
    const lines = ['import requests', '', `url = ${lit(url)}`]
    if (headers.length)
      lines.push('headers = {', ...headers.map(([k, v]) => `    ${lit(k)}: ${lit(v)},`), '}')
    const pairs = req.bodyType === 'form' ? formPairs(req) : []
    const args = [`url`]
    if (headers.length) args.push('headers=headers')
    if (req.bodyType === 'form' && pairs.length)
      lines.push('data = {', ...pairs.map(([k, v]) => `    ${lit(k)}: ${lit(v)},`), '}')
    else if (body !== undefined && body !== '') lines.push(`data = ${lit(body)}`)
    if ((req.bodyType === 'form' && pairs.length) || (body !== undefined && body !== ''))
      args.push('data=data')
    args.push(`timeout=${req.timeoutSec}`)
    lines.push(
      `response = requests.request(${lit(method)}, ${args.join(', ')})`,
      'print(response.status_code)',
      'print(response.text)',
    )
    return lines.join('\n')
  }

  // php
  const lines = [
    '<?php',
    `$ch = curl_init(${phpLit(url)});`,
    `curl_setopt($ch, CURLOPT_CUSTOMREQUEST, ${phpLit(method)});`,
  ]
  if (headers.length)
    lines.push(
      `curl_setopt($ch, CURLOPT_HTTPHEADER, [`,
      ...headers.map(([k, v]) => `    ${phpLit(`${k}: ${v}`)},`),
      `]);`,
    )
  if (body !== undefined && body !== '') lines.push(`curl_setopt($ch, CURLOPT_POSTFIELDS, ${phpLit(body)});`)
  lines.push(
    `curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);`,
    `curl_setopt($ch, CURLOPT_TIMEOUT, ${req.timeoutSec});`,
    req.followRedirects ? `curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);` : '',
    `$response = curl_exec($ch);`,
    `$status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);`,
    `curl_close($ch);`,
    `echo $status . "\\n" . $response;`,
  )
  return lines.filter((l) => l !== '').join('\n')
}
