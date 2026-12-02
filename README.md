# impegno-giusto

Modifica (mod) per Claude Code, tutta in italiano.

Prima che Claude inizi a lavorare su un tuo messaggio, la mod chiede a un modello veloce (Haiku) quanto impegno serve: **Basso**, **Medio**, **Alto**, **Molto alto** o **Massimo**. Per decidere usa quattro domande, in ordine:

1. È una cosa veloce o un botta e risposta? → Basso
2. Un errore nascosto farebbe danni (dati persi, PC o telefono che non parte, privacy, una cosa pubblicata sbagliata)? → Alto
3. È un lavoro lungo, difficile e critico da lasciar fare da solo? → Molto alto (Massimo solo se lo chiedi esplicitamente)
4. Tutto il resto → Medio

Se il livello giusto è diverso da quello attuale:
- in modalità **suggerimento** (predefinita) ti chiede "Passo ad Alto?" con tre risposte: passa, passa e d'ora in poi fai da solo, resta così;
- in modalità **automatico** lo cambia da sola e te lo dice nella barra sopra la casella, con il pulsante per tornare al tuo livello.

La mod cambia il livello solo per i messaggi di quella chat: la tua impostazione generale non viene mai toccata. Se cambi tu il livello a mano, la mod si fa da parte. Le risposte brevissime ("sì", "ok vai") non vengono valutate.

## Installazione

Dal prompt di Claude Code nel terminale:

```
/plugin install impegno-giusto --marketplace Extenebrishub/impegno-giusto
```

Rispondi `y` per aggiungere il marketplace, poi scegli dove installarla (Invio per l'utente).

Da una shell:

```
claude plugin install impegno-giusto --marketplace Extenebrishub/impegno-giusto
```

Nell'app desktop, dove `/plugin` non funziona: clicca **+** accanto alla casella del messaggio, poi **Plugins**, **Add marketplace** con `Extenebrishub/impegno-giusto`, poi **Add plugin**.

## Comandi

- `/impegno`: stato attuale
- `/impegno auto` · `/impegno suggerimento`: cambia modalità
- `/impegno pausa` · `/impegno riprendi`: la sospende in questa chat

## Impostazioni

- **Modalità**: suggerimento oppure automatico.
- **Modello che sceglie il livello**: haiku (predefinito, veloce ed economico) oppure sonnet (più accurato). Il controllo costa poco, ma conta nei consumi della sessione.

## Quadro comandi

La mod si può accendere e spegnere dal pannello della mod [quadro-comandi](https://github.com/Extenebrishub/quadro-comandi) (comando `/quadro`). Lo stato sta nel file comune `~/.claude/mod-italiane/interruttori.json`: se il file manca, la mod è accesa. Spenta, non fa niente: nessuna domanda, nessuna chiamata al modello, il livello resta il tuo.

## Ringraziamenti

L'idea e le quattro domande vengono dalla mod *effort-optimizer* di [Ben AI](https://www.benai.co). Questa versione è stata riscritta da zero, in italiano, con esempi pensati per chi usa Claude Code per PC, app, IA locale e telefoni.

## Difetti e suggerimenti

Se trovi un errore o hai un'idea, apri una issue in questa pagina: le leggiamo tutte.

## Autori

Alessio e Claude Code. Licenza MIT.
