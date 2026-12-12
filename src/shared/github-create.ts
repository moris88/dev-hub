/** Creazione di una repo su GitHub.com (account del token). Puro e testato. */

export interface GithubRepoCreateInput {
  name: string
  description: string
  private: boolean
}

export interface GithubCreatedRepo {
  fullName: string
  /** Pagina della repo su github.com. */
  htmlUrl: string
  /** Indirizzo https per clone e `origin`. */
  cloneUrl: string
}

export const GITHUB_DESCRIPTION_MAX = 350

/** Regole di GitHub: lettere, cifre, `.`, `-`, `_`, al massimo 100 caratteri, non `.` né `..`. */
export function validateGithubRepoName(name: string): string | null {
  const n = name.trim()
  if (!n) return 'Scrivi il nome della repo.'
  if (n.length > 100) return 'Il nome può avere al massimo 100 caratteri.'
  if (n === '.' || n === '..') return 'Il nome non può essere «.» o «..».'
  if (!/^[A-Za-z0-9._-]+$/.test(n))
    return 'Su GitHub il nome può contenere solo lettere, cifre, «.», «-» e «_».'
  if (/\.git$/i.test(n)) return 'Togli «.git» dalla fine del nome.'
  return null
}

export function validateGithubCreate(input: GithubRepoCreateInput): string | null {
  const nameError = validateGithubRepoName(input.name)
  if (nameError) return nameError
  if (input.description.length > GITHUB_DESCRIPTION_MAX)
    return `La descrizione può avere al massimo ${GITHUB_DESCRIPTION_MAX} caratteri.`
  if (/[\r\n\0]/.test(input.description)) return 'La descrizione deve stare su una riga.'
  return null
}

/** Input dal renderer: solo i campi noti, con i tipi giusti; lancia se non è valido. */
export function parseGithubCreate(raw: unknown): GithubRepoCreateInput {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const input: GithubRepoCreateInput = {
    name: typeof o.name === 'string' ? o.name.trim() : '',
    description: typeof o.description === 'string' ? o.description.trim() : '',
    private: o.private !== false,
  }
  const problem = validateGithubCreate(input)
  if (problem) throw new Error(problem)
  return input
}

/** Risposta di `POST /user/repos`: accetta solo indirizzi https di github.com. */
export function mapCreatedRepo(raw: unknown): GithubCreatedRepo {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  const cloneUrl = str(o.clone_url)
  const htmlUrl = str(o.html_url)
  if (
    !/^https:\/\/github\.com\/[^/\s]+\/[^/\s]+\.git$/.test(cloneUrl) ||
    !htmlUrl.startsWith('https://github.com/')
  )
    throw new Error('GitHub non ha restituito l’indirizzo della repo creata.')
  return { fullName: str(o.full_name), htmlUrl, cloneUrl }
}
