import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionMessage } from 'claude-code'

import type { Avviso, Livello, Tenuta } from '../types'
import { NOMI, comeLivello, contaParole, decidi, domandaPerIlModello, leggiScelta } from './livello'
import type { Scelta } from './livello'
import { accesa } from './interruttore'

// Il nome nel file comune degli interruttori (quadro comandi).
const MOD = 'impegno-giusto'

const tenutaAtom = atom({ plugin: 'impegno-giusto', key: 'tenuta' } as const, null as Tenuta | null, {
  shape: 'tenuta-1',
})
const avvisoAtom = atom({ plugin: 'impegno-giusto', key: 'avviso' } as const, null as Avviso | null, {
  shape: 'avviso-1',
})
const pausaAtom = atom({ plugin: 'impegno-giusto', key: 'inPausa' } as const, false)

type Modalita = 'suggerimento' | 'automatico'

// Origini che non sono la persona: per queste la mod non sceglie niente.
// I messaggi mandati da un'altra mod (per esempio riordina-messaggi) invece si valutano.
const NON_PERSONA = new Set([
  'task-notification',
  'scheduled-trigger',
  'peer',
  'peer-send-message',
  'projects-relay',
  'channel',
  'coordinator',
  'observer',
  'observer-activity',
  'auto-continuation',
])

// Le variabili del modulo ripartono a ogni ricarica; tenuta, avviso e pausa stanno in $.state.
let modalita: Modalita = 'suggerimento'
let modello = 'haiku'
// Il messaggio che aspetta la scelta alla prima richiesta del suo turno.
let inAttesa: string | null = null
// Una modalità scelta nella domanda, salvata nelle impostazioni a turno finito (il salvataggio ricarica la mod).
let modalitaDaSalvare: Modalita | null = null

function ultimaRispostaDiClaude(messaggi: readonly SessionMessage[]): string {
  for (let i = messaggi.length - 1; i >= 0; i -= 1) {
    const m = messaggi[i]!
    if (m.role === 'assistant' && m.text.trim()) return m.text
  }
  return ''
}

async function scegli($: EngineInterface, testo: string, attuale: Livello | ''): Promise<Scelta | null> {
  const messaggi = await $.session.messages()
  const ultima = ultimaRispostaDiClaude(messaggi).slice(0, 600)
  const r = await $.model.complete({
    model: modello,
    prompt: domandaPerIlModello(testo.slice(0, 4000), ultima, attuale),
    maxTokens: 150,
    effort: 'low',
    timeoutMs: 20_000,
  })
  return r.isAnswered ? leggiScelta(r.text) : null
}

async function prendi($: EngineInterface, livello: Livello, base: string, da: Livello | '', perche: string) {
  await update($, tenutaAtom, (): Tenuta | null => ({ livello, base }))
  await update($, avvisoAtom, (): Avviso | null => ({ livello, da, perche }))
}

async function lascia($: EngineInterface) {
  await update($, tenutaAtom, (): Tenuta | null => null)
}

async function salvaModalita($: EngineInterface, m: Modalita): Promise<boolean> {
  modalita = m
  const r = await $.config
    .set({ key: 'impegno-giusto.modalita', value: m })
    .catch((err: unknown) => ({ deny: String(err) }))
  return !('deny' in r && r.deny)
}

async function stato($: EngineInterface, testo: string | undefined) {
  try {
    await $.ui.status(testo)
  } catch {
    // La riga di stato è solo un aiuto.
  }
}

/** Alla prima richiesta del turno: sceglie il livello e, se serve, lo cambia o chiede. */
async function valuta($: EngineInterface, testo: string, arrivo: string) {
  const tenuta = await read($, tenutaAtom)
  const attuale: Livello | '' = tenuta ? tenuta.livello : comeLivello(arrivo)
  await stato($, 'valuto l’impegno…')
  let s: Scelta | null = null
  try {
    s = await scegli($, testo, attuale)
  } finally {
    await stato($, undefined)
  }
  if (!s || s.livello === attuale) return

  const base = tenuta ? tenuta.base : arrivo
  if (modalita === 'automatico') {
    await prendi($, s.livello, base, attuale, s.perche)
    return
  }

  const passa = `Passa a ${NOMI[s.livello]}`
  const sempre = `Passa a ${NOMI[s.livello]} e d'ora in poi fai da solo`
  const resta = attuale ? `Resta su ${NOMI[attuale]}` : 'Lascia com’è'
  let risposta = ''
  try {
    risposta = await $.ui.ask(
      `Questo sembra un lavoro da impegno ${NOMI[s.livello]}${s.perche ? ` (${s.perche})` : ''}. Cambio prima che Claude inizi?`,
      { options: [passa, sempre, resta], header: 'Impegno' },
    )
  } catch {
    // Domanda chiusa senza risposta: il livello resta e il messaggio parte.
    return
  }
  if (risposta !== passa && risposta !== sempre) return
  if (risposta === sempre) {
    modalita = 'automatico'
    modalitaDaSalvare = 'automatico'
  }
  await prendi($, s.livello, base, attuale, s.perche)
}

export const register: Register = (on, options) => {
  const opzioni = options as { modalita?: unknown; modello?: unknown }
  modalita = opzioni.modalita === 'automatico' ? 'automatico' : 'suggerimento'
  modello = opzioni.modello === 'sonnet' ? 'sonnet' : 'haiku'

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'impegno',
      description:
        'Impegno giusto: stato attuale. Con "auto" o "suggerimento" cambia modalità, con "pausa" o "riprendi" la sospende in questa chat',
    })
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    if (e.command || e.isMeta || NON_PERSONA.has(e.origin?.kind ?? '')) return next(e)
    // Spenta dal quadro comandi: nessuna scelta, nessuna domanda, nessuna chiamata al modello.
    if (!(await accesa($, MOD))) {
      inAttesa = null
      return next(e)
    }
    if (await read($, pausaAtom)) return next(e)
    const testo = e.text.trim()
    // I messaggi vuoti, i comandi e le risposte brevissime ("sì", "ok vai") non si valutano.
    inAttesa = testo === '' || testo.startsWith('/') || contaParole(testo) <= 3 ? null : testo
    // Un nuovo messaggio chiude l'avviso del cambio precedente.
    if ((await read($, avvisoAtom)) !== null) await update($, avvisoAtom, (): Avviso | null => null)
    return next(e)
  }).catch(($, e, next) => next(e))

  // Ogni richiesta della chat principale: la scelta alla prima, poi il livello tenuto su tutte.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId !== undefined || typeof e.effort !== 'string') return yield* next(e)
    // Spenta dal quadro comandi: la richiesta parte con il livello della persona.
    if (!(await accesa($, MOD))) {
      inAttesa = null
      return yield* next(e)
    }
    const arrivo = e.effort
    const inPausa = await read($, pausaAtom)

    // La persona ha cambiato da sé il livello: la mod si fa da parte.
    if (decidi(arrivo, await read($, tenutaAtom), inPausa).lascia) await lascia($)

    if (inAttesa !== null && e.index === 0 && !inPausa) {
      const testo = inAttesa
      inAttesa = null
      await valuta($, testo, arrivo).catch(() => undefined)
    }

    const { invia } = decidi(arrivo, await read($, tenutaAtom), inPausa)
    return invia ? yield* next({ ...e, effort: invia }) : yield* next(e)
  })

  // Una modalità scelta nella domanda arriva nelle impostazioni a turno finito.
  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId === undefined && modalitaDaSalvare) {
      const m = modalitaDaSalvare
      modalitaDaSalvare = null
      void salvaModalita($, m).catch(() => undefined)
    }
    return r
  })

  on('command.run', { command: 'impegno' }, async ($, e) => {
    if (!(await accesa($, MOD))) {
      return { text: 'Impegno giusto è spenta dal quadro comandi: riaccendila con /quadro.' }
    }
    const arg = e.args.trim().toLowerCase()
    if (arg === 'auto' || arg === 'automatico' || arg === 'suggerimento') {
      const m: Modalita = arg === 'suggerimento' ? 'suggerimento' : 'automatico'
      const ok = await salvaModalita($, m)
      const nota = ok ? '' : ' (solo per questa chat: le impostazioni non l’hanno accettata)'
      return {
        text:
          m === 'automatico'
            ? `Impegno giusto: modalità automatica${nota}. Ogni messaggio riceve da solo il livello che serve.`
            : `Impegno giusto: modalità suggerimento${nota}. Quando serve un altro livello, ti chiedo prima di cambiarlo.`,
      }
    }
    if (arg === 'pausa' || arg === 'riprendi') {
      const pausa = arg === 'pausa'
      await update($, pausaAtom, () => pausa)
      if (pausa) {
        await lascia($)
        await update($, avvisoAtom, (): Avviso | null => null)
      }
      return {
        text: pausa
          ? 'Impegno giusto è in pausa in questa chat. Scrivi /impegno riprendi per riattivarlo.'
          : `Impegno giusto è attivo (modalità ${modalita}).`,
      }
    }
    const tenuta = await read($, tenutaAtom)
    const pausa = await read($, pausaAtom)
    return {
      text: [
        `Impegno giusto è ${pausa ? 'in pausa in questa chat' : 'attivo'}, modalità ${modalita}, sceglie con ${modello}.`,
        tenuta
          ? `In questa chat i messaggi partono con impegno ${NOMI[tenuta.livello]}, deciso dalla mod.`
          : 'In questa chat la mod non ha cambiato il livello: vale il tuo.',
        'La mod non tocca mai la tua impostazione generale dell’impegno.',
        'Comandi: /impegno auto, /impegno suggerimento, /impegno pausa, /impegno riprendi.',
      ].join('\n'),
    }
  })

  // Il menu dell'app non mostra il livello messo dalla mod: lo scrive l'etichetta in basso.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const tenuta = await read($, tenutaAtom)
    if (!tenuta || (await read($, pausaAtom)) || !(await accesa($, MOD))) return next(e)
    const etichetta = `Impegno ${NOMI[tenuta.livello]}`
    if (e.surface === 'desktop' || e.surface === 'vscode') {
      const { Text } = $.ui.resolve(e)
      return <Text color="#d97757">{etichetta}</Text>
    }
    return next({ ...e, props: { ...e.props, modes: [...e.props.modes, etichetta] } })
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const avviso = await read($, avvisoAtom)
    if (!avviso || e.props.hasSurvey || !(await accesa($, MOD))) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    // Il pulsante riporta al livello della persona, quello che c'era prima della mod.
    const tenuta = await read($, tenutaAtom)
    const mio = tenuta ? comeLivello(tenuta.base) : ''
    return (
      <Box flexDirection="column">
        <Text>
          <Text color="#16a34a">✓</Text> Impegno: <Text bold>{NOMI[avviso.livello]}</Text>
          {avviso.da ? <Text dimColor> (eri su {NOMI[avviso.da]})</Text> : null}
          {avviso.perche ? <Text dimColor> · {avviso.perche}</Text> : null}
        </Text>
        <Box flexDirection="row" gap={1}>
          <Button
            key="indietro"
            label={mio ? `Torna a ${NOMI[mio]}` : 'Torna al mio livello'}
            onPress={async () => {
              await lascia($)
              await update($, avvisoAtom, (): Avviso | null => null)
            }}
          />
          <Button
            key="ok"
            label="Ok"
            onPress={() => update($, avvisoAtom, (): Avviso | null => null)}
          />
        </Box>
      </Box>
    )
  })
}
