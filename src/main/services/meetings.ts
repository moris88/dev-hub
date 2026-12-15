import { ATTACH_MAX_PDF_BYTES } from '@shared/chat-attachments'
import { createPrivacySession } from '@shared/email/redact'
import { newId, nowIso } from '@shared/factories'
import {
  applyAliases,
  type ClientAlias,
  chunkText,
  MEETING_LIMITS,
  type MeetingAction,
  type MeetingEntry,
  type MeetingRef,
  type MeetingSummary,
  type MeetingTranscript,
  type MeetingWarning,
  NO_PROJECT_KEY,
  type ProjectMeetings,
  summariesText,
  validateAliases,
} from '@shared/meetings'
import {
  MEETING_SUMMARY_SYSTEM,
  MEETING_SUMMARY_TOOL,
  MEETING_WARNINGS_SYSTEM,
  MEETING_WARNINGS_TOOL,
  mergeSummaryOutputs,
  parseSummaryOutput,
  parseWarningsOutput,
  type SummaryOutput,
  summaryPrompt,
  warningsPrompt,
} from '@shared/meetings-ai'
import { MEETINGS_AUDIO_OWNER } from '@shared/stored-files'
import { callToolWith } from './ai-engine-call'
import { getStorage } from './app-config'
import { removeAttachment } from './attachments'
import { pdfText } from './chat-files'

const KEY_PATTERN = /^[a-zA-Z0-9-]{1,64}$/

/** Un'operazione alla volta per progetto: l'AI può metterci un po', e le scritture non devono sovrapporsi. */
const locks = new Map<string, Promise<unknown>>()
function withLock<T>(key: string, run: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve()
  const next = previous.catch(() => undefined).then(run)
  locks.set(
    key,
    next.catch(() => undefined),
  )
  return next
}

function assertKey(key: string): void {
  if (!KEY_PATTERN.test(key)) throw new Error('Progetto non valido.')
}

function emptyProject(key: string): ProjectMeetings {
  return {
    id: key,
    projectId: key === NO_PROJECT_KEY ? null : key,
    aliases: [],
    meetings: [],
    warnings: [],
    updatedAt: nowIso(),
  }
}

async function loadProject(key: string): Promise<ProjectMeetings> {
  const all = await getStorage().listMeetingProjects()
  return all.find((p) => p.id === key) ?? emptyProject(key)
}

async function saveProject(pm: ProjectMeetings, notify: () => void): Promise<ProjectMeetings> {
  const saved = await getStorage().saveMeetingProject(pm)
  notify()
  return saved
}

function findMeeting(pm: ProjectMeetings, meetingId: string): MeetingEntry {
  const meeting = pm.meetings.find((m) => m.id === meetingId)
  if (!meeting) throw new Error('Riunione non trovata.')
  return meeting
}

/** Trova la riunione o, se è un evento del Planner non ancora usato, la crea con i dati dell'evento. */
function ensureMeeting(pm: ProjectMeetings, ref: MeetingRef): MeetingEntry {
  const found = pm.meetings.find((m) => m.id === ref.id)
  if (found) return found
  const entry: MeetingEntry = {
    id: ref.id,
    source: ref.source,
    title: ref.title.trim().slice(0, MEETING_LIMITS.titleMax) || 'Riunione',
    date: ref.date,
    transcripts: [],
    actions: [],
  }
  pm.meetings.push(entry)
  return entry
}

function findTranscript(meeting: MeetingEntry, transcriptId: string): MeetingTranscript {
  const transcript = meeting.transcripts.find((t) => t.id === transcriptId)
  if (!transcript) throw new Error('Trascrizione non trovata.')
  return transcript
}

/** Riassume una trascrizione a blocchi: i nomi dei clienti diventano alias, email e telefoni segnaposto. */
async function summarizeText(aliases: ClientAlias[], text: string): Promise<SummaryOutput> {
  const session = createPrivacySession()
  const chunks = chunkText(applyAliases(text, aliases)).map((chunk) => session.redact(chunk))
  const parts: SummaryOutput[] = []
  for (const [index, chunk] of chunks.entries()) {
    const { input } = await callToolWith(
      MEETING_SUMMARY_SYSTEM,
      summaryPrompt(chunk, index, chunks.length),
      MEETING_SUMMARY_TOOL,
      4000,
      'meetings',
    )
    parts.push(parseSummaryOutput(input))
  }
  // I segnaposto (es. [EMAIL_1]) restano nel riassunto salvato: il valore vero sta solo nel PDF.
  return mergeSummaryOutputs(parts)
}

/** Avvisi sulle incongruenze tra il riassunto nuovo e quelli già presenti nel progetto. */
async function warningsFor(
  pm: ProjectMeetings,
  transcriptId: string,
  summary: MeetingSummary,
): Promise<string[]> {
  const previous = summariesText(pm, transcriptId)
  if (!previous) return []
  const session = createPrivacySession()
  const current = [
    ...summary.points.map((p) => `- ${p}`),
    ...summary.actions.map((a) => `- [azione] ${a.text}${a.due ? ` (scadenza: ${a.due})` : ''}`),
  ].join('\n')
  const { input } = await callToolWith(
    MEETING_WARNINGS_SYSTEM,
    warningsPrompt(
      session.redact(applyAliases(previous, pm.aliases)),
      session.redact(applyAliases(current, pm.aliases)),
    ),
    MEETING_WARNINGS_TOOL,
    2000,
    'meetings',
  )
  return parseWarningsOutput(input)
}

/** Cerca nel testo del PDF decisioni, richieste nuove o cambiate: blocco per blocco, con alias e oscuramento. */
async function findWarningsIn(pm: ProjectMeetings, transcript: MeetingTranscript): Promise<string[]> {
  const previous = summariesText(pm, transcript.id) || 'Nessuna riunione precedente con riassunto.'
  const session = createPrivacySession()
  const chunks = chunkText(applyAliases(transcript.text, pm.aliases)).map((chunk) => session.redact(chunk))
  const found: string[] = []
  for (const chunk of chunks) {
    const { input } = await callToolWith(
      MEETING_WARNINGS_SYSTEM,
      warningsPrompt(session.redact(applyAliases(previous, pm.aliases)), chunk),
      MEETING_WARNINGS_TOOL,
      2000,
      'meetings',
    )
    found.push(...parseWarningsOutput(input))
  }
  return [...new Set(found)]
}

function toSummary(output: SummaryOutput): MeetingSummary {
  return {
    points: output.points,
    actions: output.actions.map(
      (a): MeetingAction => ({
        id: newId(),
        text: a.text,
        owner: a.owner,
        due: a.due,
        status: 'open',
        taskId: null,
      }),
    ),
    createdAt: nowIso(),
  }
}

/**
 * Genera riassunto (e, se richiesto, avvisi) di una trascrizione e li salva.
 * Se l'AI fallisce la trascrizione resta com'è: si può riprovare in seguito.
 */
async function summarizeInto(
  pm: ProjectMeetings,
  transcript: MeetingTranscript,
  withWarnings: boolean,
): Promise<void> {
  const summary = toSummary(await summarizeText(pm.aliases, transcript.text))
  transcript.summary = summary
  if (!withWarnings) return
  const texts = await warningsFor(pm, transcript.id, summary).catch((error: unknown) => {
    throw new Error(`il riassunto c'è, ma gli avvisi non sono stati generati (${errorText(error)})`)
  })
  for (const text of texts) {
    const warning: MeetingWarning = {
      id: newId(),
      text,
      sourceTranscriptId: transcript.id,
      createdAt: nowIso(),
      resolved: false,
      comment: '',
    }
    pm.warnings.unshift(warning)
  }
}

export async function meetingsList(): Promise<ProjectMeetings[]> {
  return getStorage().listMeetingProjects()
}

export function meetingsSaveAliases(key: string, raw: unknown, notify: () => void): Promise<ProjectMeetings> {
  assertKey(key)
  return withLock(key, async () => {
    const list = Array.isArray(raw) ? raw : []
    const aliases: ClientAlias[] = list.map((x) => {
      const o = (x ?? {}) as Record<string, unknown>
      return {
        alias: String(o.alias ?? '')
          .trim()
          .slice(0, MEETING_LIMITS.aliasMax),
        name: String(o.name ?? '')
          .trim()
          .slice(0, MEETING_LIMITS.nameMax),
      }
    })
    const problem = validateAliases(aliases.filter((a) => a.alias || a.name))
    if (problem) throw new Error(problem)
    const pm = await loadProject(key)
    return saveProject({ ...pm, aliases: aliases.filter((a) => a.alias && a.name) }, notify)
  })
}

export function meetingsAddManual(
  key: string,
  input: { title: string; date: string },
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  return withLock(key, async () => {
    const title = input.title.trim().slice(0, MEETING_LIMITS.titleMax)
    if (!title) throw new Error('Scrivi il titolo della riunione.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error('Data non valida.')
    const pm = await loadProject(key)
    const entry: MeetingEntry = {
      id: newId(),
      source: 'manual',
      title,
      date: input.date,
      transcripts: [],
      actions: [],
    }
    return saveProject({ ...pm, meetings: [entry, ...pm.meetings] }, notify)
  })
}

/** Toglie una riunione con le sue trascrizioni (l'evento del Planner resta dov'è). */
export function meetingsRemove(key: string, meetingId: string, notify: () => void): Promise<ProjectMeetings> {
  assertKey(key)
  return withLock(key, async () => {
    const pm = await loadProject(key)
    return saveProject({ ...pm, meetings: pm.meetings.filter((m) => m.id !== meetingId) }, notify)
  })
}

/**
 * Salva una trascrizione nella riunione e, con `summaryOn`, ne genera il riassunto.
 * Il testo si salva prima dell'AI: se il riassunto fallisce non si perde.
 */
async function storeTranscript(
  pm: ProjectMeetings,
  ref: MeetingRef,
  transcript: MeetingTranscript,
  notify: () => void,
): Promise<ProjectMeetings> {
  ensureMeeting(pm, ref).transcripts.push(transcript)
  await saveProject(pm, notify)
  if (!transcript.summaryOn) return pm
  try {
    await summarizeInto(pm, transcript, true)
  } catch (error) {
    throw new Error(`Trascrizione salvata, ma il riassunto non è riuscito: ${errorText(error)}`)
  } finally {
    await saveProject(pm, notify)
  }
  return pm
}

/** Aggiunge un PDF di trascrizione; con `summaryOn` ne genera subito riassunto e avvisi. */
export function meetingsAddTranscript(
  key: string,
  ref: MeetingRef,
  fileName: string,
  data: Uint8Array,
  summaryOn: boolean,
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  return withLock(key, async () => {
    if (data.byteLength > ATTACH_MAX_PDF_BYTES) throw new Error('Il PDF è troppo grande.')
    const { text, pages } = await pdfText(data).catch(() => {
      throw new Error(`«${fileName}» non è un PDF leggibile (protetto da password o danneggiato?).`)
    })
    if (!text.trim())
      throw new Error(`«${fileName}» non contiene testo selezionabile: le scansioni non si possono leggere.`)
    if (text.length > MEETING_LIMITS.transcriptMaxChars)
      throw new Error(`«${fileName}» è troppo lungo per essere letto.`)

    const pm = await loadProject(key)
    return storeTranscript(
      pm,
      ref,
      {
        id: newId(),
        fileName: fileName.slice(0, 200),
        pages,
        addedAt: nowIso(),
        text,
        summaryOn,
        summary: null,
        audioId: null,
      },
      notify,
    )
  })
}

/**
 * Trascrizione nata da una registrazione: stesso percorso del PDF, ma il testo arriva già pronto
 * (niente PDF da leggere). Il riassunto segue le stesse regole, oscuramento incluso.
 */
export function meetingsAddRecordedTranscript(
  key: string,
  ref: MeetingRef,
  fileName: string,
  text: string,
  audioId: string | null,
  summaryOn: boolean,
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  return withLock(key, async () => {
    if (!text.trim()) throw new Error('La registrazione non contiene parlato.')
    if (text.length > MEETING_LIMITS.transcriptMaxChars)
      throw new Error('La trascrizione è troppo lunga per essere salvata.')

    const pm = await loadProject(key)
    return storeTranscript(
      pm,
      ref,
      {
        id: newId(),
        fileName: fileName.slice(0, 200),
        pages: null,
        addedAt: nowIso(),
        text,
        summaryOn,
        summary: null,
        audioId,
      },
      notify,
    )
  })
}

/** Id dell'audio collegato a una trascrizione, o null se non c'è. Serve al lettore audio. */
export function meetingsTranscriptAudioId(
  key: string,
  meetingId: string,
  transcriptId: string,
): Promise<string | null> {
  assertKey(key)
  return loadProject(key).then((pm) => findTranscript(findMeeting(pm, meetingId), transcriptId).audioId)
}

/** Attiva o disattiva il riassunto; attivandolo senza riassunto lo genera. */
export function meetingsSetSummaryOn(
  key: string,
  meetingId: string,
  transcriptId: string,
  on: boolean,
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  return withLock(key, async () => {
    const pm = await loadProject(key)
    const transcript = findTranscript(findMeeting(pm, meetingId), transcriptId)
    transcript.summaryOn = on
    await saveProject(pm, notify)
    if (!on || transcript.summary) return pm
    try {
      await summarizeInto(pm, transcript, true)
    } catch (error) {
      throw new Error(`Riassunto non riuscito: ${errorText(error)}`)
    } finally {
      await saveProject(pm, notify)
    }
    return pm
  })
}

/** Rigenera il riassunto di una trascrizione (senza nuovi avvisi). */
export function meetingsResummarize(
  key: string,
  meetingId: string,
  transcriptId: string,
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  return withLock(key, async () => {
    const pm = await loadProject(key)
    const transcript = findTranscript(findMeeting(pm, meetingId), transcriptId)
    try {
      await summarizeInto(pm, transcript, false)
    } catch (error) {
      throw new Error(`Riassunto non riuscito: ${errorText(error)}`)
    } finally {
      await saveProject(pm, notify)
    }
    return pm
  })
}

export function meetingsRemoveTranscript(
  key: string,
  meetingId: string,
  transcriptId: string,
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  return withLock(key, async () => {
    const pm = await loadProject(key)
    const meeting = findMeeting(pm, meetingId)
    const audioId = findTranscript(meeting, transcriptId).audioId
    meeting.transcripts = meeting.transcripts.filter((t) => t.id !== transcriptId)
    const saved = await saveProject(pm, notify)
    // L'audio va via solo dopo il salvataggio: se la scrittura fallisce la trascrizione resta con il suo audio.
    if (audioId) await removeAttachment(MEETINGS_AUDIO_OWNER, audioId)
    return saved
  })
}

/** Stato di un'azione: «task» con il suo id, «dismissed» per scartarla, «open» per riaprirla. */
export function meetingsSetActionStatus(
  key: string,
  meetingId: string,
  transcriptId: string,
  actionId: string,
  patch: { status: MeetingAction['status']; taskId: string | null },
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  return withLock(key, async () => {
    const pm = await loadProject(key)
    const meeting = findMeeting(pm, meetingId)
    // Senza trascrizione l'azione è manuale (vive nella riunione).
    const action = transcriptId
      ? findTranscript(meeting, transcriptId).summary?.actions.find((a) => a.id === actionId)
      : meeting.actions.find((a) => a.id === actionId)
    if (!action) throw new Error('Azione non trovata.')
    action.status = patch.status
    action.taskId = patch.taskId
    return saveProject(pm, notify)
  })
}

/** Azione creata a mano dalla riunione, senza AI. */
export function meetingsAddAction(
  key: string,
  ref: MeetingRef,
  input: { text: string; owner: string; due: string },
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  const text = input.text.trim().slice(0, MEETING_LIMITS.textMax)
  if (!text) throw new Error("L'azione ha bisogno di un testo.")
  return withLock(key, async () => {
    const pm = await loadProject(key)
    const meeting = ensureMeeting(pm, ref)
    meeting.actions.push({
      id: newId(),
      text,
      owner: input.owner.trim().slice(0, MEETING_LIMITS.textMax),
      due: input.due.trim().slice(0, MEETING_LIMITS.textMax),
      status: 'open',
      taskId: null,
    })
    return saveProject(pm, notify)
  })
}

export function meetingsResolveWarning(
  key: string,
  warningId: string,
  patch: { resolved: boolean; comment: string },
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  return withLock(key, async () => {
    const pm = await loadProject(key)
    const warning = pm.warnings.find((w) => w.id === warningId)
    if (!warning) throw new Error('Avviso non trovato.')
    warning.resolved = patch.resolved
    warning.comment = patch.comment.slice(0, 1000)
    return saveProject(pm, notify)
  })
}

/** Testo di un'azione o di un avviso scritto a mano: obbligatorio, con il limite della app. */
function cleanText(text: string): string {
  const clean = text.trim().slice(0, MEETING_LIMITS.textMax)
  if (!clean) throw new Error('Il testo non può essere vuoto.')
  return clean
}

/** Cambia il testo di un'azione creata a mano (le azioni del riassunto AI non si modificano). */
export function meetingsUpdateAction(
  key: string,
  meetingId: string,
  actionId: string,
  text: string,
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  const clean = cleanText(text)
  return withLock(key, async () => {
    const pm = await loadProject(key)
    const action = findMeeting(pm, meetingId).actions.find((a) => a.id === actionId)
    if (!action) throw new Error('Azione non trovata.')
    action.text = clean
    return saveProject(pm, notify)
  })
}

/** Elimina un'azione creata a mano. */
export function meetingsRemoveAction(
  key: string,
  meetingId: string,
  actionId: string,
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  return withLock(key, async () => {
    const pm = await loadProject(key)
    const meeting = findMeeting(pm, meetingId)
    const before = meeting.actions.length
    meeting.actions = meeting.actions.filter((a) => a.id !== actionId)
    if (meeting.actions.length === before) throw new Error('Azione non trovata.')
    return saveProject(pm, notify)
  })
}

/** Avviso scritto a mano, legato alla trascrizione in cui è stato notato. */
export function meetingsAddWarning(
  key: string,
  transcriptId: string,
  text: string,
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  const clean = cleanText(text)
  return withLock(key, async () => {
    const pm = await loadProject(key)
    pm.warnings.push({
      id: newId(),
      text: clean,
      sourceTranscriptId: transcriptId || null,
      createdAt: nowIso(),
      resolved: false,
      comment: '',
    })
    return saveProject(pm, notify)
  })
}

/** Avvisi trovati dall'AI nel PDF (decisioni, richieste nuove o cambiate). Già presenti per quel PDF: saltati. */
export function meetingsFindWarnings(
  key: string,
  meetingId: string,
  transcriptId: string,
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  return withLock(key, async () => {
    const pm = await loadProject(key)
    const transcript = findTranscript(findMeeting(pm, meetingId), transcriptId)
    if (!transcript.text.trim()) throw new Error('Il PDF non ha testo da analizzare.')
    const texts = await findWarningsIn(pm, transcript)
    const known = new Set(
      pm.warnings.filter((w) => w.sourceTranscriptId === transcript.id).map((w) => w.text.toLowerCase()),
    )
    for (const text of texts.filter((item) => !known.has(item.toLowerCase()))) {
      pm.warnings.unshift({
        id: newId(),
        text,
        sourceTranscriptId: transcript.id,
        createdAt: nowIso(),
        resolved: false,
        comment: '',
      })
    }
    return saveProject(pm, notify)
  })
}

export function meetingsUpdateWarning(
  key: string,
  warningId: string,
  text: string,
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  const clean = cleanText(text)
  return withLock(key, async () => {
    const pm = await loadProject(key)
    const warning = pm.warnings.find((w) => w.id === warningId)
    if (!warning) throw new Error('Avviso non trovato.')
    warning.text = clean
    return saveProject(pm, notify)
  })
}

export function meetingsRemoveWarning(
  key: string,
  warningId: string,
  notify: () => void,
): Promise<ProjectMeetings> {
  assertKey(key)
  return withLock(key, async () => {
    const pm = await loadProject(key)
    const before = pm.warnings.length
    pm.warnings = pm.warnings.filter((w) => w.id !== warningId)
    if (pm.warnings.length === before) throw new Error('Avviso non trovato.')
    return saveProject(pm, notify)
  })
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'errore sconosciuto'
}
