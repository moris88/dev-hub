import { useEffect } from 'react'
import { askChoice } from '../components/ui'

/** Alla X della finestra mostra il dialogo dell'app con le tre scelte e risponde al processo principale. */
export function useCloseChoice(): void {
  useEffect(
    () =>
      window.desktop.onCloseRequest(() => {
        void askChoice({
          title: 'Cosa vuoi fare?',
          text: "Metti in background per tenere l'app nel tray: i post-it restano sul desktop. Chiudi per uscire dall'app.",
          confirmLabel: 'Metti in background',
          altLabel: 'Chiudi app',
          altDanger: true,
        }).then((answer) => window.desktop.app.closeChoice(answer))
      }),
    [],
  )
}
