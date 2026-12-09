/** Link consigliati della pagina iniziale del browser, raggruppati per categoria. */
export interface StartLink {
  name: string
  url: string
}

export interface StartGroup {
  title: string
  links: StartLink[]
}

export const START_LINKS: StartGroup[] = [
  {
    title: 'Versionamento',
    links: [
      { name: 'GitHub', url: 'https://github.com' },
      { name: 'GitLab', url: 'https://gitlab.com' },
      { name: 'Bitbucket', url: 'https://bitbucket.org' },
      { name: 'Git', url: 'https://git-scm.com/doc' },
    ],
  },
  {
    title: 'Container',
    links: [
      { name: 'Docker', url: 'https://docs.docker.com' },
      { name: 'Docker Compose', url: 'https://docs.docker.com/compose/' },
      { name: 'Docker Hub', url: 'https://hub.docker.com' },
      { name: 'Kubernetes', url: 'https://kubernetes.io/docs/home/' },
    ],
  },
  {
    title: 'Framework frontend',
    links: [
      { name: 'React', url: 'https://react.dev' },
      { name: 'Angular', url: 'https://angular.dev' },
      { name: 'Vue', url: 'https://vuejs.org' },
      { name: 'Svelte', url: 'https://svelte.dev' },
      { name: 'Next.js', url: 'https://nextjs.org/docs' },
      { name: 'Vite', url: 'https://vite.dev' },
    ],
  },
  {
    title: 'Stile',
    links: [
      { name: 'Tailwind CSS', url: 'https://tailwindcss.com/docs' },
      { name: 'Lucide', url: 'https://lucide.dev/icons/' },
      { name: 'React Icons', url: 'https://react-icons.github.io/react-icons/' },
      { name: 'shadcn/ui', url: 'https://ui.shadcn.com' },
    ],
  },
  {
    title: 'Linguaggi e runtime',
    links: [
      { name: 'MDN Web Docs', url: 'https://developer.mozilla.org' },
      { name: 'W3Schools', url: 'https://www.w3schools.com' },
      { name: 'TypeScript', url: 'https://www.typescriptlang.org/docs/' },
      { name: 'Node.js', url: 'https://nodejs.org/docs/latest/api/' },
      { name: 'npm', url: 'https://www.npmjs.com' },
      { name: 'Can I use', url: 'https://caniuse.com' },
      { name: 'nvm-windows', url: 'https://github.com/coreybutler/nvm-windows' },
      { name: 'nvm', url: 'https://github.com/nvm-sh/nvm' },
      { name: 'fnm', url: 'https://github.com/Schniz/fnm' },
    ],
  },
  {
    title: 'Qualità del codice',
    links: [
      { name: 'Biome', url: 'https://biomejs.dev' },
      { name: 'ESLint', url: 'https://eslint.org' },
      { name: 'Prettier', url: 'https://prettier.io' },
      { name: 'Husky', url: 'https://typicode.github.io/husky/' },
    ],
  },
  {
    title: 'Librerie',
    links: [
      { name: 'Axios', url: 'https://axios-http.com' },
      { name: 'Express', url: 'https://expressjs.com' },
      { name: 'Zod', url: 'https://zod.dev' },
      { name: 'React Router', url: 'https://reactrouter.com' },
      { name: 'TanStack Query', url: 'https://tanstack.com/query/latest' },
    ],
  },
  {
    title: 'Database',
    links: [
      { name: 'MySQL', url: 'https://dev.mysql.com/doc/' },
      { name: 'PostgreSQL', url: 'https://www.postgresql.org/docs/' },
      { name: 'MongoDB', url: 'https://www.mongodb.com/docs/' },
      { name: 'MariaDB', url: 'https://mariadb.com/kb/en/documentation/' },
    ],
  },
  {
    title: 'Strumenti',
    links: [
      { name: 'Postman', url: 'https://www.postman.com' },
      { name: 'VS Code', url: 'https://code.visualstudio.com/docs' },
      { name: 'Figma', url: 'https://www.figma.com' },
      { name: 'regex101', url: 'https://regex101.com' },
      { name: 'Stack Overflow', url: 'https://stackoverflow.com' },
      { name: 'ngrok', url: 'https://ngrok.com' },
    ],
  },
  {
    title: 'Cloud',
    links: [
      { name: 'AWS Console', url: 'https://console.aws.amazon.com' },
      { name: 'Vercel', url: 'https://vercel.com' },
      { name: 'Cloudflare', url: 'https://dash.cloudflare.com' },
      { name: 'LocalStack', url: 'https://www.localstack.cloud' },
    ],
  },
  {
    title: 'Intelligenza artificiale',
    links: [
      { name: 'Claude', url: 'https://claude.ai' },
      { name: 'ChatGPT', url: 'https://chatgpt.com' },
      { name: 'Gemini', url: 'https://gemini.google.com' },
      { name: 'Anthropic Docs', url: 'https://docs.anthropic.com' },
    ],
  },
  {
    title: 'Utility online',
    links: [
      { name: 'JSON Formatter', url: 'https://jsonformatter.org' },
      { name: 'URL Encode/Decode', url: 'https://www.urlencoder.org' },
      { name: 'Base64', url: 'https://www.base64decode.org' },
      { name: 'JWT', url: 'https://jwt.io' },
      { name: 'Crontab Guru', url: 'https://crontab.guru' },
      { name: 'Diffchecker', url: 'https://www.diffchecker.com' },
      { name: 'Transform', url: 'https://transform.tools' },
      { name: 'scrt.link', url: 'https://scrt.link/it' },
      { name: 'Canarytokens', url: 'https://canarytokens.org/nest/' },
    ],
  },
  {
    title: 'Diagrammi e design',
    links: [
      { name: 'draw.io', url: 'https://app.diagrams.net' },
      { name: 'Excalidraw', url: 'https://excalidraw.com' },
      { name: 'Mermaid Live', url: 'https://mermaid.live' },
      { name: 'dbdiagram', url: 'https://dbdiagram.io' },
      { name: 'Canva', url: 'https://www.canva.com' },
    ],
  },
  {
    title: 'Google',
    links: [
      { name: 'Gmail', url: 'https://mail.google.com' },
      { name: 'Drive', url: 'https://drive.google.com' },
      { name: 'Documenti', url: 'https://docs.google.com/document/' },
      { name: 'Fogli', url: 'https://docs.google.com/spreadsheets/' },
      { name: 'Presentazioni', url: 'https://docs.google.com/presentation/' },
      { name: 'Calendar', url: 'https://calendar.google.com' },
      { name: 'Meet', url: 'https://meet.google.com' },
    ],
  },
  {
    title: 'Microsoft',
    links: [
      { name: 'Microsoft 365', url: 'https://www.office.com' },
      { name: 'Outlook', url: 'https://outlook.office.com' },
      { name: 'Teams', url: 'https://teams.microsoft.com' },
      { name: 'OneDrive', url: 'https://onedrive.live.com' },
      { name: 'Azure Portal', url: 'https://portal.azure.com' },
    ],
  },
]
