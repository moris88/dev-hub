import { describe, expect, it } from 'vitest'
import {
  dockerHubUrl,
  execShellArgs,
  isImageRef,
  isPortMapping,
  mapImage,
  runImageArgs,
} from '../src/shared/docker'
import { buildDockerPrompt, parseDockerAi } from '../src/shared/docker-ai'

describe('immagini Docker', () => {
  it('valida nomi, porte e argomenti di run', () => {
    expect(isImageRef('postgres:17')).toBe(true)
    expect(isImageRef('ghcr.io/utente/app:1.2')).toBe(true)
    expect(isImageRef('-rm')).toBe(false)
    expect(isImageRef('a b')).toBe(false)
    expect(isPortMapping('8080:80')).toBe(true)
    expect(isPortMapping('99999:80')).toBe(false)
    expect(runImageArgs({ image: 'nginx:1', name: 'web', ports: ['8080:80'] })).toEqual([
      'run',
      '-d',
      '--name',
      'web',
      '-p',
      '8080:80',
      'nginx:1',
    ])
    expect(() => runImageArgs({ image: 'nginx', name: '-x', ports: [] })).toThrow()
    expect(execShellArgs('web')).toEqual(['exec', '-it', 'web', 'sh'])
    expect(
      mapImage({ ID: 'abc', Repository: 'nginx', Tag: '1', Size: '10MB', CreatedSince: 'ieri' }).tag,
    ).toBe('1')
  })
  it('link a Docker Hub', () => {
    expect(dockerHubUrl('nginx')).toBe('https://hub.docker.com/_/nginx')
    expect(dockerHubUrl('bitnami/redis')).toBe('https://hub.docker.com/r/bitnami/redis')
    expect(dockerHubUrl('ghcr.io/a/b')).toBeNull()
    expect(dockerHubUrl('<none>')).toBeNull()
  })
})

describe('Dockerfile e compose con AI', () => {
  it('prompt e risposta', () => {
    expect(buildDockerPrompt({ kind: 'compose', request: '', context: '', existing: '' })).toContain(
      'non ha ancora un compose.yaml',
    )
    expect(parseDockerAi({ content: '```yaml\nservices: {}\n```', notes: ['ok', 3] })).toEqual({
      content: 'services: {}\n',
      notes: ['ok'],
    })
    expect(() => parseDockerAi({ content: '  ' })).toThrow()
  })
})
