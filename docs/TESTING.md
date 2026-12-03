# Testing del codice Frontend

## Cos'è Vitest e perché lo usiamo?

Fino a poco tempo fa, lo standard del settore era Jest. Il problema? Jest è nato prima dell'era di Vite ed è lento da configurare nei progetti moderni perché deve ricompilare tutto il codice TypeScript/ESM usando motori separati.

La metafora: Vitest è il fratello gemello di Vite. Condividono la stessa pipeline di configurazione. Se Vite sa già come leggere il tuo file .tsx o .ts per mostrartelo nel browser, Vitest usa esattamente quella stessa conoscenza per testarlo.

Perché è una svolta per noi:

- Zero configurazione iniziale: Legge direttamente il tuo vite.config.ts.
- Velocità atomica: Ha un sistema di "Watch" intelligente. Se modifichi il file Button.tsx, Vitest riesegue solo il test di quel bottone, non tutti i 300 test del progetto.

## L'Anatomia di un Test

Un file di test (es. calculator.test.ts) si legge come una frase in inglese. Usiamo tre concetti chiave:

- describe: Raggruppa i test correlati (es. "Tutti i test del modulo di Login").
- test (o it): Definisce il singolo scenario che stiamo verificando.
- expect (le Asserzioni): È il momento della verità. Diciamo al sistema: "Mi aspetto che il risultato sia X". Se l'aspettativa corrisponde alla realtà, il test è verde (passa), altrimenti diventa rosso.

Esempio Base (Unit Test puro):

```typescript
import { describe, test, expect } from 'vitest'
import { sum } from './mathutils'

describe('Modulo MathUtils', () => {
  test('dovrebbe sommare correttamente due numeri positivi', () => {
    const risultato = sum(2, 3)

    // L'asserzione: verifica il comportamento atteso
    expect(risultato).toBe(5)
  })
})
```

## Il Testing dei Componenti (Il Frontend Reale)

Nel frontend non testiamo solo funzioni matematiche, testiamo interfacce utente (UI). Per fare questo, usiamo una libreria d'appoggio fondamentale: React Testing Library (RTL) combinata con un finto browser in memoria (jsdom).

Il pattern di riferimento è AAA (Arrange, Act, Assert):

- Arrange (Organizza): Monta il componente nello schermo virtuale.
- Act (Agisci): Simula l'azione dell'utente (un click, una digitazione).
- Assert (Verifica): Controlla se l'interfaccia è cambiata come previsto.

Esempio Pratico (Componente React + RTL). Per `toBeInTheDocument` serve `@testing-library/jest-dom` nel file di setup (vedi [TOOLING.md](TOOLING.md)):

Immaginiamo di testare un componente Counter che ha un bottone che incrementa un numero.

```typescript
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, test, expect } from 'vitest';
import Counter from './Counter';

describe('<Counter />', () => {
  test('dovrebbe incrementare il valore al click del bottone', async () => {
    // 1. ARRANGE: Renderizziamo il componente nel DOM virtuale
    render(<Counter />);

    // Troviamo gli elementi sullo schermo
    const bottone = screen.getByRole('button', { name: /incrementa/i });
    const testoContatore = screen.getByText(/valore: 0/i);

    expect(testoContatore).toBeInTheDocument();

    // 2. ACT: Simuliamo il click dell'utente (usiamo async/await perché le interazioni sono asincrone)
    await userEvent.click(bottone);

    // 3. ASSERT: Verifichiamo che l'interfaccia si sia aggiornata
    const testoAggiornato = screen.getByText(/valore: 1/i);
    expect(testoAggiornato).toBeInTheDocument();
  });
});
```

## Il concetto di "Code Coverage" (La Copertura)

Nel nostro workflow (pnpm test:coverage), usiamo lo strumento di coverage integrato in Vitest (v8).

Come si legge il report di coverage:

- Statements (% Linee): Quante linee di codice totali sono state eseguite dai test.
- Branches (% Rami): Se nel codice c'è un if (isAdmin) { ... } else { ... }, i test hanno verificato sia lo scenario in cui l'utente è Admin sia quello in cui non lo è?
- Functions (% Funzioni): Quante funzioni totali sono state eseguite dai test.
- L'obiettivo reale: non cerchiamo il 100% di coverage a tutti i costi. Il 100% di coverage spesso significa aver testato codice inutile (o ovvio). Puntiamo a testare la logica di business critica e i flussi dove l'utente può spaccare l'applicazione. Di solito il minimo accettabile è il 70-80% di coverage, ma il focus è sulla qualità dei test, non sulla quantità.

---

## Approfondimento: strategia di test

### La piramide dei test

```
        /\          E2E: pochi, lenti, flussi critici
       /  \
      /----\        Integrazione: moduli insieme (API, DB, componenti)
     /      \
    /--------\      Unit: tanti, veloci, logica isolata
```

| Livello              | Cosa verifica                                            | Velocità          | Costo di manutenzione |
| -------------------- | -------------------------------------------------------- | ----------------- | --------------------- |
| **Unit**             | una funzione/classe/componente isolata                   | millisecondi      | basso                 |
| **Integrazione**     | più parti che collaborano (componente + store, API + DB) | secondi           | medio                 |
| **End-to-end (E2E)** | l'intera app come la usa una persona, nel browser        | decine di secondi | alto                  |

Variante moderna per il frontend, il **«trofeo dei test»**: poca analisi statica e pochi unit, **molta integrazione**, pochi E2E. Si testa più vicino a come l'utente usa l'interfaccia.

### Test unitari

- Funzioni pure e logica di dominio: input → output, senza rete né disco.
- Struttura **Arrange / Act / Assert** (o Given / When / Then).
- Un test, un comportamento; nome che dice cosa succede: `restituisce 0 se il carrello è vuoto`.
- Casi da non dimenticare: vuoto, `null`/`undefined`, limiti, errori, input enormi.
- **Test parametrici** (`it.each`) per le tabelle di casi.

```ts
import { describe, expect, it } from 'vitest'

describe('applyDiscount', () => {
  it.each([
    [100, 10, 90],
    [100, 0, 100],
    [100, 100, 0],
  ])('prezzo %d con sconto %d%% = %d', (price, pct, expected) => {
    expect(applyDiscount(price, pct)).toBe(expected)
  })
})
```

### Doppioni di test (test double)

| Tipo      | Cos'è                                                    |
| --------- | -------------------------------------------------------- |
| **Dummy** | oggetto passato ma mai usato                             |
| **Stub**  | restituisce risposte preconfezionate                     |
| **Spy**   | registra come è stato chiamato                           |
| **Mock**  | stub con aspettative sulle chiamate                      |
| **Fake**  | implementazione semplificata funzionante (DB in memoria) |

Regole: simulare solo i **confini** (rete, disco, orologio, casualità), non la propria logica. Troppi mock = test che verificano l'implementazione e si rompono a ogni refactor.

### Test di integrazione

- Più unità vere insieme; si simulano solo i servizi esterni.
- **API**: chiamare gli endpoint (es. con supertest) su un DB di test.
- **Frontend**: Testing Library monta il componente e interagisce come un utente (cerca per ruolo/etichetta, non per classe CSS).
- **Mock di rete**: MSW intercetta le richieste HTTP con risposte realistiche.
- **Database reali con container** (Testcontainers) danno più fiducia di un fake.

```tsx
it("mostra l'errore se il login fallisce", async () => {
  server.use(http.post('/api/login', () => HttpResponse.json({}, { status: 401 })))
  render(<Login />)
  await userEvent.type(screen.getByLabelText('Email'), 'a@b.it')
  await userEvent.click(screen.getByRole('button', { name: 'Accedi' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Credenziali non valide')
})
```

### Test end-to-end

Pilotano un browser vero. Strumenti principali: **Playwright** (consigliato: multi-browser, auto-wait, trace viewer), **Cypress**, Selenium (storico).

```ts
import { expect, test } from '@playwright/test'

test("un utente completa l'acquisto", async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Prodotti' }).click()
  await page.getByRole('button', { name: 'Aggiungi al carrello' }).first().click()
  await page.getByRole('link', { name: 'Carrello' }).click()
  await expect(page.getByText('Totale')).toBeVisible()
})
```

Buone pratiche E2E:

- Coprire solo i **percorsi critici** (login, acquisto, onboarding): sono lenti e fragili.
- **Selettori stabili**: ruoli e testo accessibile, oppure `data-testid`; mai catene di classi CSS.
- Affidarsi all'**attesa automatica** e alle asserzioni con retry; vietato `sleep` fissi.
- Test **indipendenti**: ognuno prepara i propri dati (via API, non via UI) e non dipende dagli altri.
- Ambiente di test dedicato, con dati controllati.
- In CI: conservare **trace, screenshot e video** dei fallimenti; eseguire in parallelo.

### Altri tipi di test

- **Component test / Storybook**: componenti isolati in vari stati.
- **Test visivi (visual regression)**: confronto di screenshot (Playwright, Chromatic).
- **Contract test** (Pact): client e servizio concordano il formato delle risposte, utile con più team o microservizi.
- **Snapshot test**: utili per output stabili e piccoli; pericolosi se enormi e rigenerati senza guardare.
- **Test di accessibilità**: axe-core in unit/E2E, più controllo manuale con screen reader.
- **Test di performance/carico**: Lighthouse CI per il frontend, k6 per le API.
- **Mutation testing** (Stryker): modifica il codice per verificare che i test se ne accorgano.
- **Smoke test**: pochi controlli rapidi dopo il deploy.

### TDD e BDD

- **TDD**: Red (scrivo un test che fallisce) → Green (il minimo per farlo passare) → Refactor. Ottimo per logica di dominio e per correggere bug (prima il test che lo riproduce).
- **BDD**: scenari in linguaggio di business (Gherkin: _Given/When/Then_) condivisi tra sviluppo, QA e prodotto.

### Flaky test

Un test che a volte fallisce senza modifiche mina la fiducia nella CI. Cause tipiche: attese fisse, dipendenza dall'ordine, orologio e fuso, dati condivisi, rete reale, animazioni. Cura: isolare, simulare il tempo (`vi.useFakeTimers`), asserzioni con retry, **mettere in quarantena** e correggere subito, non ignorare.

### Cosa testare (e cosa no)

- **Sì**: regole di business, casi limite, percorsi critici, bug già successi (test di regressione).
- **No**: dettagli di implementazione, codice di librerie terze, getter/setter banali.
- Un buon test **fallisce per la ragione giusta** e non quando si fa refactor senza cambiare comportamento.

### In pratica

1. Unit e integrazione a ogni commit/PR (devono durare minuti, non decine).
2. E2E sui flussi critici a ogni PR o prima del rilascio.
3. Il bug trovato in produzione diventa **prima un test**, poi il fix.
4. La CI blocca il merge se i test falliscono ([Workflow GitHub](ORGANIZE.md)).
