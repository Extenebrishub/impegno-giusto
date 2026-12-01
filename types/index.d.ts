export type Livello = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

/** Il livello che la mod mette sulle richieste, e quello che la richiesta aveva quando l'ha preso. */
export type Tenuta = { livello: Livello; base: string }

/** L'avviso nella barra sopra la casella dopo un cambio di livello. */
export type Avviso = { livello: Livello; da: Livello | ''; perche: string }

declare module 'claude-code' {
  interface PluginState {
    'impegno-giusto': {
      tenuta: Shaped<Tenuta | null>
      avviso: Shaped<Avviso | null>
      inPausa: boolean
    }
  }
}
