# CI/CD e rilasci

**Integrazione continua (CI)**: ogni modifica viene integrata e verificata automaticamente. **Consegna continua (Continuous Delivery)**: il risultato è sempre pronto da rilasciare. **Deploy continuo (Continuous Deployment)**: ogni modifica che supera i controlli va in produzione da sola.

## La pipeline tipica

```
commit → build → test → analisi → artefatto → deploy staging → verifica → deploy produzione
```

Principi:

- **Costruire una volta**, promuovere lo stesso artefatto tra gli ambienti: ciò che hai testato è ciò che rilasci.
- **Veloce**: feedback in pochi minuti (parallelizza, usa la cache).
- **Riproducibile**: lockfile, versioni fissate, ambienti definiti come codice.
- **Fallire presto**: prima i controlli economici (lint, tipi), poi i test lenti.

## Ambienti

| Ambiente             | Scopo                                                    |
| -------------------- | -------------------------------------------------------- |
| **Locale**           | sviluppo                                                 |
| **Preview** (per PR) | provare ogni modifica su un URL temporaneo               |
| **Staging**          | copia realistica della produzione per la verifica finale |
| **Produzione**       | utenti reali                                             |

Configurazione tramite **variabili d'ambiente** (principio _twelve-factor_), mai valori cablati nel codice; segreti in un gestore dedicato (secret manager, segreti della CI).

## Strategie di rilascio

| Strategia        | Come funziona                                                       | Vantaggio                        |
| ---------------- | ------------------------------------------------------------------- | -------------------------------- |
| **Rolling**      | si sostituiscono le istanze poco alla volta                         | semplice                         |
| **Blue/Green**   | due ambienti identici, si commuta il traffico                       | rollback istantaneo              |
| **Canary**       | nuova versione a una piccola % di utenti, poi si estende            | rischio limitato, metriche reali |
| **Feature flag** | il codice è in produzione ma la funzione è spenta/accesa per gruppi | separa _deploy_ da _release_     |

Un rilascio sicuro ha sempre un **piano di rollback**: tornare alla versione precedente deve essere un'azione di minuti, non un'emergenza. Le **migrazioni di database** vanno rese retrocompatibili (_expand/contract_: aggiungi, migra, poi rimuovi in un rilascio successivo).

## Rilascio di un'applicazione

1. Il lavoro è nel ramo principale con commit convenzionali ([Conventional Commits](COMMIT.md)).
2. Si decide la versione ([SemVer](COMMIT.md)) e si genera il **changelog**.
3. Si crea il **tag** e la **release** su GitHub con le note.
4. La pipeline, attivata dal tag, costruisce e pubblica gli artefatti (immagine container, pacchetto npm, installer).
5. Si verifica in produzione (smoke test, dashboard) e si monitora.

## Pubblicare un pacchetto npm

- `files` o `.npmignore` per includere solo ciò che serve; `npm pack --dry-run` per controllare.
- Pubblicazione con **provenance** dalla CI e token a permessi minimi (Trusted Publishing/OIDC dove disponibile).
- Pre-release su un _dist-tag_ (`next`, `beta`) e `latest` solo per le versioni stabili.
- Una versione pubblicata **non si modifica**: se è sbagliata, se ne pubblica una nuova (e si depreca la vecchia).

## Metriche DORA

Quattro misure di salute del processo di consegna:

| Metrica                   | Cosa dice                         |
| ------------------------- | --------------------------------- |
| **Deployment frequency**  | quanto spesso rilasci             |
| **Lead time for changes** | dal commit alla produzione        |
| **Change failure rate**   | % di rilasci che causano problemi |
| **Time to restore**       | quanto ci metti a ripristinare    |

I team migliori rilasciano spesso, in piccoli passi, **e** ripristinano in fretta: velocità e stabilità non sono in conflitto.

## Quando qualcosa va storto

- **Rollback** prima, analisi dopo.
- **Postmortem senza colpe**: cronologia, causa radice, cosa ha funzionato, azioni di miglioramento con responsabile e scadenza.
- Ogni incidente produce **un test o un controllo** che lo avrebbe intercettato ([Testing](TESTING.md), [Tooling di qualità](TOOLING.md)).

## Collegamenti con il resto

I rami, le PR e le protezioni che alimentano la pipeline sono in [Workflow di GitHub](ORGANIZE.md); la cadenza dei rilasci dipende da come ci si organizza ([Agile](ORGANIZE.md)).
