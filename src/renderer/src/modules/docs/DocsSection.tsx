import { BookOpen, FolderOpen } from 'lucide-react'
import { useState } from 'react'
import { Tabs } from '../../components/ui'
import { DocsView } from './DocsView'
import { RepoDocsView } from './RepoDocsView'

type DocsTab = 'docs' | 'repo'

/** Documenti (archivio dell'app) e Repository (i .md della cartella di lavoro): due schede separate. */
export function DocsSection() {
  const [tab, setTab] = useState<DocsTab>('docs')
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Tabs
        label="Documenti"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'docs', label: 'Documenti', icon: BookOpen },
          { id: 'repo', label: 'Repository', icon: FolderOpen },
        ]}
      />
      <div className="min-h-0 flex-1">{tab === 'docs' ? <DocsView /> : <RepoDocsView />}</div>
    </div>
  )
}
