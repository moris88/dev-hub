import type { GitRepo } from '@shared/git'
import { Modal } from '../../components/ui'
import { ClaudeTab } from './ClaudeTab'

/** File di Claude Code della repo aperta (CLAUDE.md, settings, skill, regole, comandi, agenti). */
export function RepoClaudeModal({ repo, onClose }: { repo: GitRepo; onClose: () => void }) {
  return (
    <Modal title={`Claude · ${repo.name}`} onClose={onClose} xl>
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <ClaudeTab scopeId={repo.id} layout="repo" repo={repo} />
      </div>
    </Modal>
  )
}
