import { parseAiEngine } from '@shared/ai-engine'
import {
  buildDockerPrompt,
  DOCKER_FILE_MAX,
  DOCKER_FILE_NAME,
  DOCKER_REQUEST_MAX,
  DOCKER_SYSTEM,
  DOCKER_TOOL,
  type DockerAiResult,
  type DockerFileKind,
  isDockerFileKind,
  parseDockerAi,
} from '@shared/docker-ai'
import { callToolWith } from './ai-engine-call'
import { findRepo, repoPath } from './git'
import { assertAi, buildContext } from './git-claude'
import { readPlainFile, writePlainFile } from './git-env'

const kindOf = (v: unknown): DockerFileKind => {
  if (!isDockerFileKind(v)) throw new Error('Tipo di file non valido.')
  return v
}

/** Dockerfile o compose.yaml nella radice della repo; null se non c'è. */
export async function dockerFileRead(repoId: string, kind: unknown): Promise<string | null> {
  return readPlainFile(await repoPath(repoId), DOCKER_FILE_NAME[kindOf(kind)], DOCKER_FILE_MAX)
}

/** Salva il file solo se su disco è ancora quello letto (`expected`, null = non c'era). */
export async function dockerFileSave(repoId: string, kind: unknown, content: unknown, expected: unknown) {
  await writePlainFile(
    await repoPath(repoId),
    DOCKER_FILE_NAME[kindOf(kind)],
    content,
    expected,
    DOCKER_FILE_MAX,
  )
}

/** Proposta dell'AI: contesto della repo (filtri e segreti come nella scheda Claude), file attuale e richiesta. */
export async function dockerFileAi(repoId: string, raw: unknown): Promise<DockerAiResult> {
  const o = (raw ?? {}) as Record<string, unknown>
  const kind = kindOf(o.kind)
  const repo = await findRepo(repoId)
  assertAi(repo)
  const root = await repoPath(repoId)
  const name = DOCKER_FILE_NAME[kind]
  const context = (await buildContext(repo, root, name)).text
  const existing = typeof o.current === 'string' ? o.current.slice(0, DOCKER_FILE_MAX) : ''
  const request = typeof o.request === 'string' ? o.request.slice(0, DOCKER_REQUEST_MAX) : ''
  const { input } = await callToolWith(
    parseAiEngine(o.engine),
    DOCKER_SYSTEM[kind],
    buildDockerPrompt({ kind, request, context, existing }),
    DOCKER_TOOL,
    8_000,
    'docker',
  )
  return parseDockerAi(input)
}
