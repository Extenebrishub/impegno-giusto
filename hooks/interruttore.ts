// Interruttore comune delle mod italiane (versione 1).
//
// Tutte le mod leggono lo stesso file: ~/.claude/mod-italiane/interruttori.json,
// per esempio {"riordina-messaggi": true, "impegno-giusto": false}.
// Se il file manca, è illeggibile o non nomina la mod, la mod è accesa.
// Solo il valore false spegne.
//
// Per collegare una mod nuova al quadro comandi:
//   1. copia questo file, identico, nella cartella hooks/ della mod;
//   2. in ogni hook che fa qualcosa, come prima riga:
//        if (!(await accesa($, 'nome-della-mod'))) return next(e)
//      (nei hook che trasmettono, `turn.step`: return yield* next(e)).
// Il quadro comandi riconosce le mod collegate da questo file in hooks/.

import type { EngineInterface } from 'claude-code'

export type Interruttori = Record<string, boolean>

/** Il file degli interruttori, dentro la cartella di Claude. */
export const FILE_INTERRUTTORI = 'mod-italiane/interruttori.json'

/** La cartella di Claude (~/.claude, o CLAUDE_CONFIG_DIR se impostata); null se non si trova. */
export async function cartellaClaude($: EngineInterface): Promise<string | null> {
  const propria = await $.env.get('CLAUDE_CONFIG_DIR')
  if (propria) return propria.replace(/[\\/]+$/, '')
  const casa = (await $.env.get('USERPROFILE')) || (await $.env.get('HOME'))
  return casa ? `${casa.replace(/[\\/]+$/, '')}/.claude` : null
}

/** Il percorso completo del file degli interruttori; null se la cartella di Claude non si trova. */
export async function percorsoInterruttori($: EngineInterface): Promise<string | null> {
  const cartella = await cartellaClaude($)
  return cartella ? `${cartella}/${FILE_INTERRUTTORI}` : null
}

/** Legge il testo del file: tiene solo i valori vero/falso, scarta il resto. */
export function leggiInterruttori(testo: string): Interruttori {
  try {
    const dati: unknown = JSON.parse(testo.replace(/^﻿/, ''))
    if (!dati || typeof dati !== 'object' || Array.isArray(dati)) return {}
    const fuori: Interruttori = {}
    for (const [nome, valore] of Object.entries(dati as Record<string, unknown>)) {
      if (typeof valore === 'boolean') fuori[nome] = valore
    }
    return fuori
  } catch {
    return {}
  }
}

/** Tutti gli interruttori scritti nel file ({} se il file manca). */
export async function interruttori($: EngineInterface): Promise<Interruttori> {
  try {
    const percorso = await percorsoInterruttori($)
    if (!percorso) return {}
    return leggiInterruttori(await $.fs.read(percorso))
  } catch {
    return {}
  }
}

/** Se la mod è accesa: sì, tranne quando il file dice esattamente false. */
export async function accesa($: EngineInterface, mod: string): Promise<boolean> {
  return (await interruttori($))[mod] !== false
}

/** Accende o spegne una mod, tenendo gli altri interruttori com'erano. */
export async function imposta($: EngineInterface, mod: string, acceso: boolean): Promise<void> {
  const percorso = await percorsoInterruttori($)
  if (!percorso) throw new Error('cartella di Claude non trovata')
  const tutti = { ...(await interruttori($)), [mod]: acceso }
  await $.fs.write(percorso, `${JSON.stringify(tutti, null, 2)}\n`)
}
