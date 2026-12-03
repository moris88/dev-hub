# Git essenziale

Comandi e concetti che servono ogni giorno, più quelli che salvano la giornata quando qualcosa va storto.

## Il modello mentale

```
working directory → (git add) → staging area → (git commit) → repository locale → (git push) → remoto
```

Un **commit** è un'istantanea con un puntatore al genitore. Un **ramo** è solo un'etichetta mobile su un commit; `HEAD` indica dove ti trovi.

## Uso quotidiano

```bash
git status                       # cosa è cambiato
git diff                         # modifiche non in stage
git diff --staged                # modifiche in stage
git add -p                       # scegliere a pezzi cosa mettere in stage
git commit -m "feat: ..."
git switch -c feat/nome          # nuovo ramo
git switch main                  # cambiare ramo
git pull --rebase                # aggiornare senza commit di merge inutili
git push -u origin feat/nome
git log --oneline --graph --decorate -20
```

## Merge e rebase

- **merge**: unisce i rami creando (di solito) un commit di merge; la storia resta fedele.
- **rebase**: riapplica i tuoi commit sopra un'altra base; storia lineare.
- Regola d'oro: **si fa rebase solo di commit non ancora condivisi**.

```bash
git switch feat/nome
git fetch origin
git rebase origin/main           # aggiorna il tuo ramo
git rebase -i HEAD~4             # riordina, unisce (squash), rinomina commit
git push --force-with-lease      # dopo un rebase: più sicuro di --force
```

Conflitti: aprire i file con `<<<<<<<`, scegliere il risultato, `git add`, poi `git rebase --continue` (o `git merge --continue`). `git rebase --abort` annulla tutto.

## Annullare le cose

| Voglio…                                         | Comando                                       |
| ----------------------------------------------- | --------------------------------------------- |
| scartare le modifiche a un file                 | `git restore file`                            |
| togliere un file dallo stage                    | `git restore --staged file`                   |
| correggere l'ultimo commit                      | `git commit --amend` (solo se non pubblicato) |
| annullare un commit già pubblicato              | `git revert <sha>` (crea un commit inverso)   |
| spostare il ramo indietro, tenendo le modifiche | `git reset --soft HEAD~1`                     |
| spostare il ramo indietro, scartando tutto      | `git reset --hard <sha>` (**distruttivo**)    |

## Mettere da parte il lavoro

```bash
git stash push -m "wip filtro"   # salva e pulisce
git stash list
git stash pop                    # riapplica e rimuove
```

## Recuperare ciò che sembra perso

`git reflog` elenca dove è stato `HEAD` negli ultimi mesi: quasi ogni commit «perso» (reset, rebase sbagliato, ramo cancellato) si recupera con `git switch -c recupero <sha>`.

## Cercare nella storia

```bash
git log -S"nomeFunzione"         # quando è comparsa/sparita una stringa
git log -p -- percorso/file      # storia di un file con i diff
git blame -L 10,30 file          # chi ha toccato quelle righe
git bisect start                 # ricerca binaria del commit che ha rotto
git bisect bad                   # il commit corrente è rotto
git bisect good v1.2.0           # questo era buono; poi si ripete fino al colpevole
```

## Cherry-pick e tag

```bash
git cherry-pick <sha>            # porta un singolo commit sul ramo corrente
git tag -a v1.4.0 -m "Release 1.4.0"
git push origin v1.4.0
```

I tag marcano i rilasci ([SemVer](COMMIT.md)).

## Worktree

`git worktree add ../fix-urgente fix/urgente` apre un secondo checkout dello stesso repo: si lavora su due rami senza stash né cloni.

## Buoni `.gitignore` e segreti

- Ignorare `node_modules`, `dist`, `.env`, file di editor e di sistema.
- Mai committare chiavi o password. Se succede: **ruotare il segreto**; riscrivere la storia (git filter-repo) è secondario perché il segreto è comunque da considerare compromesso.
- Committare `.env.example` con i nomi delle variabili e nessun valore.

## Configurazione utile

```bash
git config --global pull.rebase true
git config --global rebase.autoStash true
git config --global init.defaultBranch main
git config --global rerere.enabled true      # ricorda come hai risolto un conflitto
git config --global alias.lg "log --oneline --graph --decorate"
```

## Messaggi e dimensioni

Per i messaggi vedi [Conventional Commits](COMMIT.md). I file grandi o binari vanno in **Git LFS**, non nella storia normale.
