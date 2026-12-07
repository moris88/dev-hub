import { useState } from 'react'
import { Tabs } from '../../components/ui'
import { MailView } from '../mail/MailView'
import { EmailView } from './EmailView'

type EmailTab = 'posta' | 'bozze'

/** Sezione Email unica: la posta delle caselle e le bozze scritte con l'AI. */
export function EmailHub() {
  const [tab, setTab] = useState<EmailTab>('posta')
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="px-6 pt-5">
        <Tabs
          label="Sezione email"
          tabs={[
            { id: 'posta', label: 'Posta' },
            { id: 'bozze', label: 'Bozze AI' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      <div className="min-h-0 flex-1">{tab === 'posta' ? <MailView /> : <EmailView />}</div>
    </div>
  )
}
