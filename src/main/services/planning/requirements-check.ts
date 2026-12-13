/** «Controlla con AI» nel passo dei requisiti: solo i requisiti scritti dall'utente vanno all'AI. */
import {
  CHECK_SYSTEM,
  CHECK_TOOL,
  checkPrompt,
  parseCheck,
  type RequirementsCheck,
} from '@shared/planning/requirements-check'
import { explain } from '../ai'
import { callToolWith } from '../ai-engine-call'
import { readSession, touchesBlockedRepo, workFolder } from './session'

export async function checkRequirements(input: unknown, id: unknown): Promise<RequirementsCheck> {
  const folder = await workFolder(input)
  if (await touchesBlockedRepo(folder))
    throw new Error(
      'Questa cartella tocca una repo «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.',
    )
  const session = await readSession(folder)
  if (!session || session.id !== id) throw new Error('La sessione nella cartella è cambiata: riaprila.')
  if (session.step !== 'requirements') throw new Error('Il controllo si fa nel passo dei requisiti.')
  try {
    const { input: raw } = await callToolWith(
      CHECK_SYSTEM,
      checkPrompt(session.requirements),
      CHECK_TOOL,
      3000,
      'planning',
    )
    return parseCheck(raw)
  } catch (e) {
    throw explain(e)
  }
}
