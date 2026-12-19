---

paths:

- 'src/renderer/**'

---

# Stile e layout di Dev Hub

Guida per costruire una sezione nuova o usare i componenti dell'interfaccia in modo uniforme. Vale per tutto `src/renderer/src`. In caso di dubbio, copia la struttura di una sezione esistente simile (Impostazioni, Strumenti, Git) invece di inventarne una.

## Regole di base

- **Tutto quadrato**: niente `rounded`, `rounded-md`, `rounded-lg`… L'unica eccezione sono i cerchi veri (`rounded-full`: pallini, badge numerici, avatar).
- **Niente esadecimali nei componenti**: usa le classi Tailwind della scala `slate-*` e `emerald-*` e le superfici `bg-panel` / `bg-canvas`. I CSS scritti a mano usano le variabili `--c-*` e `--accent*`.
- **Niente varianti `dark:`**: i temi (Scuro, Notte, Chiaro) ridefiniscono la scala `--color-slate-*` in `styles/index.css`, quindi `bg-slate-900` o `text-slate-400` vanno bene in ogni tema.
- **`emerald-*` vuol dire «colore primario»**, non verde: l'utente lo cambia in Aspetto. Il testo sopra il primario è `text-on-accent`.
- **Rosso e verde dei diff** solo con `diffTone` (mai `emerald-*` per le righe aggiunte).
- **Testi dell'interfaccia in italiano**, identificatori in inglese.
- **Niente librerie UI esterne**: icone da `lucide-react`, il resto è in `components/`.
- **Un componente per file**, al massimo 300 righe (350 come limite rigido): la logica va in hook o in `lib/`, quella pura in `src/shared`.

## Struttura di una sezione

1. Aggiungi la voce in `lib/nav.ts` (`NAV`, con icona `lucide-react`): comparirà in fondo alle sezioni spostabili della barra laterale.
2. Crea `modules/<sezione>/<Sezione>View.tsx` e collegalo in `App.tsx`.
3. Usa uno di questi layout.

### Pagina semplice

```tsx
;<div className="h-full overflow-y-auto px-6 py-5">
  <div className="space-y-4">
    <PageHeader title="Nome" text="Una frase su cosa fa la sezione.">
      {/* pulsanti d'azione a destra, facoltativi */}
    </PageHeader>
    {/* contenuto a tutta larghezza */}
  </div>
</div>
```

- Padding della pagina sempre `px-6 py-5`, spazio verticale `space-y-4`.
- Contenuto a **tutta larghezza**: niente `mx-auto max-w-…` sulla pagina. Limita la larghezza solo a un singolo campo (`max-w-sm`), mai alla sezione: vale anche per le viste dentro un menu di sezioni (es. Git), che riempiono tutta la colonna.
- Se c'è un riquadro di spiegazione (passi, aiuto), mettilo a destra sugli schermi larghi: `grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]` (come in Backup).

### Sezione con sottosezioni (menu verticale)

Come Impostazioni e Strumenti:

```tsx
;<div className="flex h-full min-h-0 flex-col px-6 py-5">
  <PageHeader title="Nome" />
  <div className="grid min-h-0 flex-1 gap-6 pt-4 md:grid-cols-[13rem_1fr]">
    <nav aria-label="Sottosezioni" className="space-y-1 md:overflow-y-auto">
      {ITEMS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={active === id ? 'page' : undefined}
          onClick={() => setActive(id)}
          className={navItem(active === id)}
        >
          <Icon size={15} /> {label}
        </button>
      ))}
    </nav>
    <div className="min-h-0 min-w-0 space-y-5 overflow-y-auto pr-2">
      <SectionTitle>Titolo</SectionTitle>
      {/* contenuto */}
    </div>
  </div>
</div>
```

### Sezione con schede orizzontali

Usa `Tabs`, **sempre con un'icona per scheda**:

```tsx
;<Tabs<Mode>
  inline // dentro il contenuto della pagina; senza inline è la barra in cima a tutta la vista
  label="Operazione"
  value={mode}
  onChange={setMode}
  tabs={[
    { id: 'compress', icon: FileArchive, label: 'Comprimi' },
    {
      id: 'extract',
      icon: PackageOpen,
      label: 'Estrai',
      badge: 3,
      badgeLabel: '3 da estrarre',
    },
  ]}
/>
```

`badge` numerico = pillola che sparisce a zero e mostra «99+». `disabled` + `disabledTitle` per le schede non disponibili.

## Componenti di `components/ui.tsx`

Non scrivere classi a mano per gli elementi ricorrenti.

| Cosa                                          | Usa                                                                                             |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Pulsante principale / secondario / pericoloso | `btnPrimary`, `btnSecondary`, `btnDanger`                                                       |
| Pulsante solo icona (con `aria-label`)        | `iconBtn`, `iconBtnDanger`                                                                      |
| Campo di testo, select, textarea              | `field` (`fieldFixed` senza `w-full`)                                                           |
| Campo con etichetta                           | `<Label text="…">`                                                                              |
| Titolo di un blocco                           | `<SectionTitle>`                                                                                |
| Intestazione della pagina                     | `<PageHeader title text>`                                                                       |
| Schede                                        | `<Tabs>`                                                                                        |
| Voci di menu verticale                        | `navItem(active)`                                                                               |
| Riquadri selezionabili                        | `listItem(active)`                                                                              |
| Filtri e modalità                             | `chip(active, small)`                                                                           |
| Etichette di stato                            | `<Badge>`                                                                                       |
| Tag `#tag`                                    | `<Tag>` (colore da `tagColors`)                                                                 |
| Stato vuoto                                   | `<Empty>`                                                                                       |
| Testo Markdown                                | `<Markdown>` / `markdownComponents`                                                             |
| Popup                                         | `<Modal>`                                                                                       |
| Conferme e avvisi                             | `askConfirm({ title, text, confirmLabel, danger })`, `showAlert` (mai `window.confirm`/`alert`) |
| Notifiche brevi                               | `useToast()` → `toast('success' \| 'error' \| 'info', testo)`                                   |
| Righe dei diff                                | `diffTone`                                                                                      |

### Liste

Ogni lista usa `listBox` sul contenitore `<ul>` e `ListRow` per ogni riga:

```tsx
;<ul className={listBox}>
  {items.map((i) => (
    <ListRow
      key={i.id}
      title={i.name}
      onSelect={() => open(i.id)}
      actions={
        <button type="button" className={iconBtn} aria-label="Modifica">
          <Pencil size={14} />
        </button>
      }
      onDelete={() => remove(i.id)}
    />
  ))}
</ul>
```

Il cestino è sempre l'icona `Trash2` di `onDelete`: mai il testo «Elimina» sulla riga, mai bordi o hover diversi.

### Altri componenti

- **Menu a tendina di azioni**: `components/MenuButton.tsx` (gruppi con titolo, voce con icona, `hint`, `checked` per gli interruttori). Lo stesso stile ha il menu del tasto destro.
- **Interruttori**: `components/Switch.tsx` (`Switch`, `SwitchTrack`).
- **Motore AI**: nessun interruttore nella sezione. Una funzione AI nuova chiama `callToolWith` / `textWith` di `services/ai-engine-call.ts` (lato main) e basta: il motore è quello scelto in Impostazioni → Intelligenza artificiale (`lib/useAiEngine.ts` nel renderer).
- **Editor di codice**: `components/CodeEditor.tsx`.
- **Grafici**: `components/charts.tsx`, palette categorica, sempre con la vista tabella.
- **Terminale**: `createTerminalController` con `info` (compare in «Terminali aperti»).
- **Tag di documenti, email, snippet**: `components/tags.tsx`.

## Menu a tendina

- Ogni menu a tendina usa lo stesso stile del menu «Altro» e del tasto destro: `menuPanelClass` per il pannello, `MenuGroupsList` (o `menuItemClass` per le righe personalizzate) per le voci, `MenuGroup` con `title` per i gruppi. Non creare menu con stili propri.
- Voci: icona `lucide-react` a 15 px in `text-slate-400`, etichetta, `hint` facoltativo; la spunta o lo switch solo con `selected` / `checked`.
- Menu aperti dalla barra in alto (finestre a parte, `mode=bar*`): stessa struttura, stesso pannello e stessa apertura animata. Le finestre dei menu si riusano (si nascondono, non si distruggono) per aprirsi subito; il contenuto si riaggiorna all'apertura.
- Pulsanti d'azione dentro una voce (copia, elimina) stanno in una riga personalizzata con `menuItemClass`, mai `button` dentro `button`.

## Icone

- Solo `lucide-react`.
- Dimensioni: 14 nei pulsanti, 15 nei menu verticali, 16 nelle schede.
- Ogni scheda, voce di menu e pulsante d'azione principale ha un'icona legata alla funzione.

## Accessibilità

- Ogni pulsante solo icona ha `aria-label`.
- I campi senza etichetta visibile hanno `aria-label`.
- Menu e schede usano `aria-current` / `role` come nei componenti esistenti.
- Niente `aria-label` su `span` o `div` senza ruolo: usa testo `sr-only`.

## Prima di consegnare

`pnpm format`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, poi prova la sezione con `pnpm dev` nei temi Scuro, Notte e Chiaro.
