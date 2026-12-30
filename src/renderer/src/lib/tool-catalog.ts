import {
  ArrowLeftRight,
  Binary,
  Braces,
  CalendarClock,
  ClipboardList,
  Clock,
  Container,
  Database,
  Diff,
  Fingerprint,
  Globe,
  Hash,
  Hexagon,
  KeyRound,
  Link2,
  Music,
  Network,
  Palette,
  Pilcrow,
  Presentation,
  QrCode,
  Regex,
  ShieldCheck,
  Smartphone,
  Sparkles,
  SquareTerminal,
  Type,
} from 'lucide-react'

/** Nome e icona di uno strumento: usati dalla sidebar e dal menu di Strumenti. */
export interface ToolMeta {
  id: string
  label: string
  icon: typeof Braces
}

/** Tutti gli strumenti, nell'ordine predefinito. La vista ToolsView ne ha il contenuto. */
export const TOOL_CATALOG: ToolMeta[] = [
  { id: 'json', label: 'JSON', icon: Braces },
  { id: 'format-convert', label: 'Conversione formati', icon: ArrowLeftRight },
  { id: 'base64', label: 'Base64', icon: Binary },
  { id: 'url', label: 'URL', icon: Link2 },
  { id: 'jwt', label: 'JWT', icon: Fingerprint },
  { id: 'time', label: 'Timestamp', icon: Clock },
  { id: 'uuid', label: 'UUID e password', icon: KeyRound },
  { id: 'hash', label: 'Hash', icon: Hash },
  { id: 'aws', label: 'Schedulazione AWS', icon: CalendarClock },
  { id: 'regex', label: 'Regex', icon: Regex },
  { id: 'color', label: 'Colori', icon: Palette },
  { id: 'case', label: 'Maiuscole/stili', icon: Type },
  { id: 'diff', label: 'Confronto testi', icon: Diff },
  { id: 'validate', label: 'Validatori', icon: ShieldCheck },
  { id: 'lorem', label: 'Generatore di testo', icon: Pilcrow },
  { id: 'clipboard', label: 'Cronologia appunti', icon: ClipboardList },
  { id: 'qr', label: 'QR code', icon: QrCode },
  { id: 'music', label: 'Musica', icon: Music },
  { id: 'remote', label: 'Accesso remoto', icon: Smartphone },
  { id: 'node', label: 'Node.js', icon: Hexagon },
  { id: 'ports', label: 'Porte locali', icon: Network },
  { id: 'docker', label: 'Docker', icon: Container },
  { id: 'code', label: 'Snippets', icon: SquareTerminal },
  { id: 'prompts', label: 'Prompt', icon: Sparkles },
  { id: 'api', label: 'API', icon: Globe },
  { id: 'sql', label: 'SQL', icon: Database },
  { id: 'presentations', label: 'Presentazioni', icon: Presentation },
]

export const toolMetaOf = (id: string): ToolMeta | undefined => TOOL_CATALOG.find((t) => t.id === id)
