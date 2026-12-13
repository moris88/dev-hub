import { type FileKind, fileKind } from '@shared/ide-file-kind'
import {
  Database,
  File,
  FileArchive,
  FileCode,
  FileCode2,
  FileCog,
  FileImage,
  FileJson,
  FileLock,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  type LucideIcon,
  Package,
  Palette,
  Terminal,
} from 'lucide-react'

/** Icona e colore per tipo: ogni tipo di file si riconosce a colpo d'occhio. */
const KIND_ICON: Record<FileKind, { icon: LucideIcon; tone: string }> = {
  code: { icon: FileCode, tone: 'text-sky-400' },
  markup: { icon: FileCode2, tone: 'text-orange-400' },
  style: { icon: Palette, tone: 'text-pink-400' },
  json: { icon: FileJson, tone: 'text-yellow-300' },
  data: { icon: FileSpreadsheet, tone: 'text-emerald-300' },
  doc: { icon: FileText, tone: 'text-slate-300' },
  image: { icon: FileImage, tone: 'text-violet-400' },
  archive: { icon: FileArchive, tone: 'text-amber-500' },
  config: { icon: FileCog, tone: 'text-slate-400' },
  lock: { icon: FileLock, tone: 'text-slate-500' },
  database: { icon: Database, tone: 'text-teal-300' },
  script: { icon: Terminal, tone: 'text-lime-300' },
  test: { icon: FlaskConical, tone: 'text-fuchsia-300' },
  package: { icon: Package, tone: 'text-red-400' },
  plain: { icon: File, tone: 'text-slate-500' },
}

/** Icona del file scelta dal nome (e dal tipo che ne deriva). */
export function FileIcon({ name, className = '' }: { name: string; className?: string }) {
  const { icon: Icon, tone } = KIND_ICON[fileKind(name)]
  return <Icon size={14} aria-hidden="true" className={`shrink-0 ${tone} ${className}`} />
}
