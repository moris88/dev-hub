import { useAtomValue } from 'jotai'
import { mailMessagesAtom } from '../store/atoms'

/** Email arrivate e non ancora aperte (esclusi il cestino e le inviate). */
export function useEmailUnseenCount(): number {
  const messages = useAtomValue(mailMessagesAtom)
  return messages.filter((m) => m.unseen && !m.deletedAt && m.direction === 'in').length
}
