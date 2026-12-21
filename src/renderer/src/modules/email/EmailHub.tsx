import { useAtom } from 'jotai'
import { Contact, Inbox, PenLine } from 'lucide-react'
import { Tabs } from '../../components/ui'
import { useEmailUnseenCount } from '../../components/useEmailUnseenCount'
import { emailTabAtom } from '../../store/atoms'
import { ContactsView } from '../contacts/ContactsView'
import { MailView } from '../mail/MailView'
import { EmailView } from './EmailView'

/** Sezione Email unica: posta delle caselle, bozze con l'AI e rubrica dei contatti. */
export function EmailHub() {
  const [tab, setTab] = useAtom(emailTabAtom)
  // Email arrivate e non ancora aperte: stesso conteggio della sidebar, sulla scheda Posta.
  const unseen = useEmailUnseenCount()
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="px-6 pt-5">
        <Tabs
          label="Sezione email"
          tabs={[
            {
              id: 'posta',
              icon: Inbox,
              label: 'Posta',
              badge: unseen,
              badgeLabel: `${unseen} email non lette`,
            },
            { id: 'bozze', icon: PenLine, label: 'Bozze AI' },
            { id: 'rubrica', icon: Contact, label: 'Rubrica' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      <div className="min-h-0 flex-1">
        {tab === 'posta' && <MailView />}
        {tab === 'bozze' && <EmailView />}
        {tab === 'rubrica' && <ContactsView />}
      </div>
    </div>
  )
}
