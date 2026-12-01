import { expect, test } from 'claude-code/testing'

import { comeLivello, contaParole, decidi, domandaPerIlModello, leggiScelta } from './livello'

// Le decisioni pure: lettura della scelta e livello con cui parte ogni richiesta.

test('la scelta si legge dal JSON; keep, livelli sconosciuti e testo libero non danno niente', () => {
  expect(leggiScelta('{"level":"high","why":"tocca i driver"}')).toEqual({ livello: 'high', perche: 'tocca i driver' })
  expect(leggiScelta('Ecco: {"level": "Extra high", "why": "progetto intero"} fatto')?.livello).toBe('xhigh')
  expect(leggiScelta('{"level":"keep","why":"approvazione"}')).toBeNull()
  expect(leggiScelta('{"level":"turbo"}')).toBeNull()
  expect(leggiScelta('niente json')).toBeNull()
  expect(leggiScelta(`{"level":"low","why":"${'x'.repeat(200)}"}`)?.perche.length).toBe(90)
})

test('i livelli si riconoscono', () => {
  expect(comeLivello('medium')).toBe('medium')
  expect(comeLivello('x-high')).toBe('xhigh')
  expect(comeLivello('alto')).toBe('')
  expect(comeLivello(3)).toBe('')
})

test('con quale livello parte una richiesta', () => {
  const tenuta = { livello: 'high', base: 'medium' } as const
  expect(decidi('medium', null, false)).toEqual({ lascia: false, invia: null })
  expect(decidi('medium', tenuta, false)).toEqual({ lascia: false, invia: 'high' })
  // La persona ha scelto da sé "low": la mod si fa da parte.
  expect(decidi('low', tenuta, false)).toEqual({ lascia: true, invia: null })
  expect(decidi('medium', tenuta, true)).toEqual({ lascia: false, invia: null })
  expect(decidi('medium', { livello: 'medium', base: 'medium' }, false)).toEqual({ lascia: false, invia: null })
})

test('le parole si contano', () => {
  expect(contaParole('  sì   vai ')).toBe(2)
  expect(contaParole('')).toBe(0)
})

test('la domanda al modello porta il messaggio e il livello attuale', () => {
  const d = domandaPerIlModello('aggiorna il BIOS', '', 'medium')
  expect(d).toContain('aggiorna il BIOS')
  expect(d).toContain('Livello attuale della chat: medium')
  expect(d).toContain('(nessuna, è il primo messaggio)')
})

// I comandi.

const inizio = { cwd: '/', surface: 'desktop', isInteractive: true } as const

test('/impegno mostra lo stato e i comandi', async ($, on) => {
  on('command.register', () => ({ value: { command: 'impegno' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start(inizio)
  const r = JSON.stringify(await $.command.run({ command: 'impegno', args: '' } as never))
  expect(r).toContain('modalità suggerimento')
  expect(r).toContain('sceglie con haiku')
  expect(r).toContain('non tocca mai')
})

test('/impegno auto salva la modalità nelle impostazioni', async ($, on) => {
  const salvati: unknown[] = []
  on('command.register', () => ({ value: { command: 'impegno' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('config.set', (_, e) => {
    salvati.push(e)
    return { value: (e as { value: string }).value } as never
  })
  await $.session.start(inizio)
  const r = JSON.stringify(await $.command.run({ command: 'impegno', args: 'auto' } as never))
  expect(r).toContain('modalità automatica')
  expect(JSON.stringify(salvati)).toContain('impegno-giusto.modalita')
  expect(JSON.stringify(salvati)).toContain('automatico')
})

test('/impegno pausa e riprendi', async ($, on) => {
  on('command.register', () => ({ value: { command: 'impegno' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start(inizio)
  expect(JSON.stringify(await $.command.run({ command: 'impegno', args: 'pausa' } as never))).toContain('in pausa')
  expect(JSON.stringify(await $.command.run({ command: 'impegno', args: '' } as never))).toContain('in pausa in questa chat')
  expect(JSON.stringify(await $.command.run({ command: 'impegno', args: 'riprendi' } as never))).toContain('attivo')
})

test('le impostazioni scelte si leggono', { options: { modalita: 'automatico', modello: 'sonnet' } }, async ($, on) => {
  on('command.register', () => ({ value: { command: 'impegno' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start(inizio)
  const r = JSON.stringify(await $.command.run({ command: 'impegno', args: '' } as never))
  expect(r).toContain('modalità automatico')
  expect(r).toContain('sceglie con sonnet')
})

test('un messaggio passa sempre, anche con la mod attiva', async ($, on) => {
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const r = await $.prompt.submit({ text: 'aggiorna i driver della scheda video', wait: false, origin: { kind: 'composer' } })
  expect('text' in r && r.text).toBe('aggiorna i driver della scheda video')
})
