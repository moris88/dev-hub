import { describe, expect, it } from 'vitest'
import { cleanRepoPath, MAX_REPO_PATH, repoPathOfProject, repoPathOfTask } from '../src/shared/project-repo'

const projects = [{ id: 'p1', repoPath: 'C:/repo/app' }, { id: 'p2', repoPath: null }, { id: 'p3' }]

describe('repo collegata ai progetti', () => {
  it('pulisce il percorso: spazi e valori vuoti diventano null', () => {
    expect(cleanRepoPath('  C:/repo/app  ')).toBe('C:/repo/app')
    expect(cleanRepoPath('   ')).toBeNull()
    expect(cleanRepoPath(42)).toBeNull()
    expect(cleanRepoPath('x'.repeat(MAX_REPO_PATH + 10))).toHaveLength(MAX_REPO_PATH)
  })

  it('il task eredita la repo del suo progetto', () => {
    expect(repoPathOfTask(projects, { projectId: 'p1' })).toBe('C:/repo/app')
    expect(repoPathOfTask(projects, { projectId: 'p2' })).toBeNull()
    expect(repoPathOfTask(projects, { projectId: 'p3' })).toBeNull()
  })

  it('senza progetto o task non c’è repo', () => {
    expect(repoPathOfTask(projects, { projectId: null })).toBeNull()
    expect(repoPathOfTask(projects, undefined)).toBeNull()
    expect(repoPathOfProject(projects, undefined)).toBeNull()
  })
})
