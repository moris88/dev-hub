/** Creazione di Dockerfile e compose con l'AI: prompt, tool e lettura della risposta. Codice puro. */

export type DockerFileKind = 'dockerfile' | 'compose'

/** Nome del file nella radice della repo. */
export const DOCKER_FILE_NAME: Record<DockerFileKind, string> = {
  dockerfile: 'Dockerfile',
  compose: 'compose.yaml',
}

export const DOCKER_FILE_MAX = 200_000
export const DOCKER_REQUEST_MAX = 4_000

export const DOCKER_TEMPLATES: Record<DockerFileKind, string> = {
  dockerfile: `# syntax=docker/dockerfile:1
FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app ./
USER node
EXPOSE 3000
CMD ["npm", "start"]
`,
  compose: `services:
  app:
    build: .
    ports:
      - "3000:3000"
    env_file:
      - .env
    restart: unless-stopped
`,
}

export const DOCKER_SYSTEM: Record<DockerFileKind, string> = {
  dockerfile: `Sei un esperto di container. Scrivi un Dockerfile pronto per la produzione per il progetto descritto.
Regole: build multi-stage quando serve compilare; immagini base ufficiali e con versione esplicita (mai latest); utente non root; cache dei livelli sfruttata copiando prima i file delle dipendenze; nessun segreto nel file (usa variabili d'ambiente o build secret); EXPOSE delle porte reali; commenti brevi in italiano solo dove servono.
Se esiste già un Dockerfile, miglioralo seguendo la richiesta senza togliere ciò che serve.`,
  compose: `Sei un esperto di container. Scrivi un file compose.yaml (Compose Specification, senza la chiave obsoleta "version") per il progetto descritto.
Regole: un servizio per componente (app, database, cache… solo se servono davvero); immagini con versione esplicita; volumi nominati per i dati; healthcheck e depends_on con condition dove ha senso; segreti mai scritti nel file: usa env_file o variabili \${NOME}; porte solo quelle necessarie; commenti brevi in italiano solo dove servono.
Se esiste già un compose, miglioralo seguendo la richiesta senza togliere ciò che serve.`,
}

export const DOCKER_TOOL = {
  name: 'submit_docker_file',
  description: 'Restituisci il file completo e alcune note per chi lo usa.',
  input_schema: {
    type: 'object' as const,
    properties: {
      content: { type: 'string', description: 'Il contenuto completo del file.' },
      notes: {
        type: 'array',
        items: { type: 'string' },
        description: 'Note brevi in italiano: comandi per usarlo, variabili da impostare, scelte fatte.',
      },
    },
    required: ['content', 'notes'],
  },
}

export interface DockerAiResult {
  content: string
  notes: string[]
}

export function buildDockerPrompt(input: {
  kind: DockerFileKind
  request: string
  context: string
  existing: string
}): string {
  const name = DOCKER_FILE_NAME[input.kind]
  return [
    `Richiesta dell'utente: ${input.request.trim() || `crea un ${name} adatto al progetto.`}`,
    input.existing.trim()
      ? `${name} attuale:\n\`\`\`\n${input.existing}\n\`\`\``
      : `Il progetto non ha ancora un ${name}.`,
    input.context ? `Contesto del progetto:\n${input.context}` : 'Nessun contesto del progetto disponibile.',
  ].join('\n\n')
}

/** Toglie un eventuale blocco ``` intorno al file e scarta risposte vuote. */
export function parseDockerAi(raw: unknown): DockerAiResult {
  const o = (raw ?? {}) as Record<string, unknown>
  let content = typeof o.content === 'string' ? o.content : ''
  const fence = /^\s*```[a-zA-Z]*\n([\s\S]*?)\n```\s*$/.exec(content)
  if (fence) content = fence[1] ?? ''
  content = content.trim()
  if (!content) throw new Error('L’AI non ha scritto il file: riprova.')
  if (content.length > DOCKER_FILE_MAX) throw new Error('Il file proposto è troppo lungo.')
  const notes = (Array.isArray(o.notes) ? o.notes : [])
    .filter((n): n is string => typeof n === 'string' && n.trim() !== '')
    .map((n) => n.trim().slice(0, 500))
    .slice(0, 10)
  return { content: `${content}\n`, notes }
}

export const isDockerFileKind = (v: unknown): v is DockerFileKind => v === 'dockerfile' || v === 'compose'
