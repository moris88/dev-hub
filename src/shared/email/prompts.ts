import { detailPrompt, languagePrompt, personaPrompt, structurePrompt, tonePrompt } from './options'

/** Prompt delle operazioni AI sulle email. Funzioni pure: il main le invia ad Anthropic. */
export interface PromptParts {
  system: string
  prompt: string
}

const SYSTEM_WRITER = 'You are an AI assistant specialized in writing professional emails.'

// Il modello risponde in Markdown: l'app lo mostra formattato e lo converte per copia e invio.
const MARKDOWN_RULE =
  'Format the email as Markdown: use **bold** for emphasis where useful, "-" bullet lists and numbered lists when they help, and plain paragraphs otherwise. Do not wrap the output in a code block.'

// I segnaposto (es. [EMAIL_1]) sono dati reali oscurati dall'app: vanno mantenuti identici.
const PLACEHOLDER_RULE =
  'The text may contain placeholders in square brackets such as [EMAIL_1] or [TELEFONO_1]: they stand for real data. Never remove, rewrite or comment on them: keep them exactly as written and use them in the email as if they were the real values.'

const NO_SUBJECT_RULE =
  'Do NOT write the email subject: output only the body of the email, without any "Subject:" or "Oggetto:" line.'

export interface GenerateInput {
  mode: 'refine' | 'write'
  persona: string
  tone: string
  detail: string
  language: string
  structure: string
  keywords: string
  context: string
  /** Bozza da rifinire (modalità refine). */
  draft: string
  /** Indicazioni per scrivere da zero (modalità write). */
  instructions: string
  /** Istruzioni aggiuntive fisse dell'utente (impostazioni). */
  extraPrompt: string
}

export function generatePrompt(i: GenerateInput): PromptParts {
  const language = languagePrompt(i.language)
  const common = `
<persona>${personaPrompt(i.persona)}</persona>
<tone>${tonePrompt(i.tone)}</tone>
<detail>${detailPrompt(i.detail)}</detail>
<language>${language}</language>
<structure>${structurePrompt(i.structure)}</structure>
${i.keywords ? `<keywords>${i.keywords}</keywords>` : ''}
<context>${i.context || 'No context provided.'}</context>`
  const intro =
    i.mode === 'write'
      ? "The user does not have a draft: write the email from scratch, as a reply that fits the conversation context and follows the user's instructions."
      : "Rewrite and improve the user's draft, keeping its meaning and facts."
  const body =
    i.mode === 'write' ? `<instructions>${i.instructions}</instructions>` : `<draft>${i.draft}</draft>`
  return {
    system: SYSTEM_WRITER,
    prompt: `${intro}
${common}
${body}
${i.extraPrompt ? `<additional_prompt>${i.extraPrompt}</additional_prompt>` : ''}

${MARKDOWN_RULE}
${NO_SUBJECT_RULE} ${PLACEHOLDER_RULE}
Write ONLY the email text in ${language}.`,
  }
}

export interface ReviseInput {
  result: string
  instructions: string
  language: string
}

export function revisePrompt(i: ReviseInput): PromptParts {
  return {
    system: 'You are an AI assistant specialized in editing professional emails.',
    prompt: `Modify the following email applying ONLY the requested changes, keeping the rest of the meaning and structure intact unless the changes require otherwise.
Write ONLY the updated email text in ${languagePrompt(i.language)}, without explanations or notes. ${MARKDOWN_RULE} ${PLACEHOLDER_RULE}

<email>${i.result}</email>
<requested_changes>${i.instructions}</requested_changes>`,
  }
}

export interface SubjectInput {
  context: string
  draft: string
  result: string
  language: string
}

export function subjectPrompt(i: SubjectInput): PromptParts {
  return {
    system: SYSTEM_WRITER,
    prompt: `Analyze the following email context and text and generate ONLY a concise, professional email subject line in ${languagePrompt(i.language)}.
Return ONLY the subject text, without quotes, prefixes (like "Oggetto:" or "Subject:") or additional formatting. ${PLACEHOLDER_RULE}

<context>${i.context || 'No context provided.'}</context>
<draft>${i.draft || 'No draft provided.'}</draft>
${i.result ? `<refined_email>${i.result}</refined_email>` : ''}`,
  }
}

export interface TitleInput {
  context: string
  draft: string
}

export function titlePrompt(i: TitleInput): PromptParts {
  return {
    system: SYSTEM_WRITER,
    prompt: `Analyze the following email context and draft and generate a concise, descriptive title in Italian for the conversation (max 8 words).
Return ONLY the title text, no quotes or additional formatting. ${PLACEHOLDER_RULE}

<context>${i.context || 'No context provided.'}</context>
<draft>${i.draft || 'No draft provided.'}</draft>`,
  }
}

export interface ReviewInput {
  draft: string
  subject: string
  context: string
  tone: string
  language: string
}

/** Revisione della bozza: suggerimenti, senza riscrivere l'email. */
export function reviewPrompt(i: ReviewInput): PromptParts {
  return {
    system: 'You review email drafts and reply in Markdown.',
    prompt: `You are reviewing an email draft before it is sent. Do NOT rewrite the email.
Reply in ${languagePrompt(i.language)} with a short Markdown bullet list of at most 6 suggestions, covering only:
- grammar and spelling mistakes (quote the wrong fragment and give the fix);
- consistency with the requested tone (${tonePrompt(i.tone)}) and with the context: say if a question in the context is not answered;
- clarity of the request or call to action;
- a better subject line, if the current one can be improved.
If there is nothing to improve, reply with a single line saying so. ${PLACEHOLDER_RULE}

<subject>${i.subject || 'No subject.'}</subject>
<context>${i.context || 'No context provided.'}</context>
<draft>${i.draft}</draft>`,
  }
}
