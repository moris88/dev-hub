import { useEffect } from 'react'
import { runMusicCommand } from './music-engine'

/** Ascolta i comandi del menu dell'icona nell'area di notifica (brano precedente, play/pausa, successivo). */
export function useMusicCommands(): void {
  useEffect(() => window.desktop.onMusicCommand(runMusicCommand), [])
}
