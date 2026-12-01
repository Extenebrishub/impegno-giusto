// Le decisioni pure della mod: leggere la scelta del modello e decidere con quale livello
// parte ogni richiesta. Tenute qui, senza hook, così si possono provare nei test.

import type { Livello, Tenuta } from '../types'

export const LIVELLI: readonly Livello[] = ['low', 'medium', 'high', 'xhigh', 'max']

export const NOMI: Record<Livello, string> = {
  low: 'Basso',
  medium: 'Medio',
  high: 'Alto',
  xhigh: 'Molto alto',
  max: 'Massimo',
}

export type Scelta = { livello: Livello; perche: string }

/** Il livello scritto in un testo, o '' se non è uno dei cinque. */
export function comeLivello(v: unknown): Livello | '' {
  if (typeof v !== 'string') return ''
  const t = v.toLowerCase().replace(/[^a-z]/g, '')
  const n = t === 'extrahigh' ? 'xhigh' : t
  return (LIVELLI as readonly string[]).includes(n) ? (n as Livello) : ''
}

/** La risposta JSON del modello; null per "keep", per un livello sconosciuto o senza JSON. */
export function leggiScelta(testo: string): Scelta | null {
  const m = /\{[\s\S]*\}/.exec(testo)
  if (!m) return null
  try {
    const j = JSON.parse(m[0]) as { level?: unknown; why?: unknown }
    const livello = comeLivello(j.level)
    if (!livello) return null
    const perche =
      typeof j.why === 'string'
        ? j.why.replace(/\s+/g, ' ').trim().replace(/^["'`]+|["'`.]+$/g, '').slice(0, 90)
        : ''
    return { livello, perche }
  } catch {
    return null
  }
}

export function contaParole(testo: string): number {
  return testo.trim().split(/\s+/).filter(Boolean).length
}

/**
 * Con quale livello parte una richiesta della chat principale.
 * `lascia`: la persona ha cambiato da sé il suo livello dopo che la mod l'aveva preso,
 * quindi la mod si fa da parte. `invia`: il livello da mettere al posto di `arrivo`,
 * oppure null per lasciarlo com'è.
 */
export function decidi(
  arrivo: string,
  tenuta: Tenuta | null,
  inPausa: boolean,
): { lascia: boolean; invia: Livello | null } {
  const lascia = tenuta !== null && arrivo !== tenuta.base
  const tieni = lascia || inPausa ? null : tenuta
  const invia = tieni && tieni.livello !== arrivo ? tieni.livello : null
  return { lascia, invia }
}

/** Le quattro domande, in ordine: ci si ferma al primo sì. Esempi da chi usa Claude Code anche per PC, app e telefoni. */
export function domandaPerIlModello(messaggio: string, ultimaRisposta: string, attuale: Livello | ''): string {
  return `Scegli il livello di impegno ("effort") che Claude Code dovrebbe usare per un messaggio. L'impegno decide quanto tempo, quante letture e quanti controlli Claude dedica al lavoro e quante decisioni prende da solo. Non è quanto è intelligente.

Chi scrive può usare Claude non solo per programmare, ma anche per il computer, le app, i telefoni e i propri dati.

Fatti queste quattro domande in ordine e fermati al primo sì:

1. È una cosa veloce o un botta e risposta? Allora low.
   Esempi: domande semplici, spiegare un messaggio d'errore, piccole modifiche a qualcosa di già fatto, rinominare, un comando da lanciare, riassunti brevi, idee da buttare giù.
2. Un errore nascosto farebbe danni (dati persi, PC o telefono che non parte, soldi, privacy, una cosa pubblicata sbagliata)? Allora high.
   Esempi: driver, BIOS, registro di Windows, cancellare o spostare file, root o bootloader del telefono, sicurezza del server, pubblicare online, codice che tratta soldi o dati personali, controllare lavoro fatto da un'altra IA, un guasto che non si capisce da dove venga.
3. Sta affidando un lavoro lungo, difficile e critico da fare da solo, senza tempo per rispondere a domande? Devono essere vere tutte e tre. Allora xhigh.
   Esempi: un progetto nuovo intero, riscrivere un programma grande, una ricerca approfondita con confronto di molte fonti. Rispondi max solo se il messaggio chiede esplicitamente il massimo impegno possibile e dice che è critico; altrimenti xhigh.
4. Tutto il resto è medium: scrivere o modificare un pezzo di codice normale, configurare un programma, aggiungere una piccola funzione, aggiornare documenti di progetto, ricerche rapide. Se non sei sicuro, medium.

Un messaggio lungo non vuol dire per forza high. Il lavoro che segue regole chiare resta low o medium.
Se il messaggio approva soltanto, risponde a una domanda o dice di andare avanti con il lavoro di prima (sì, vai, ok, fallo, la seconda), rispondi keep.

Livello attuale della chat: ${attuale || 'sconosciuto'}

Ultima risposta di Claude (primi 600 caratteri, per contesto):
<risposta>
${ultimaRisposta || '(nessuna, è il primo messaggio)'}
</risposta>

Il nuovo messaggio:
<messaggio>
${messaggio}
</messaggio>

Rispondi solo con JSON: {"level": "low|medium|high|xhigh|max|keep", "why": "il motivo in italiano, al massimo 10 parole semplici"}`
}
