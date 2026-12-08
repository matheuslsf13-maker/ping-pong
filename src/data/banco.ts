import historico from '../historico.json'
import { jogada, type Dados, type Jogador, type Partida, type Play } from '../lib/tipos'

/**
 * Cada mudanca e uma Escrita, aplicada por cima do arquivo (api/dados.js). Varios
 * celulares anotam juntos (dono, 08/12/2026), entao a Escrita nunca desfaz um placar
 * que outro celular ja lancou: so o "desfazer placar" tira um placar. Sem servidor
 * (npm run dev) tudo fica neste aparelho, comecando pelo historico de 11/10/2026.
 */
export type Escrita =
  | { tipo: 'jogador'; jogador: Jogador }
  | { tipo: 'play'; play: Play }
  | { tipo: 'apagarPlay'; playId: string }
  | { tipo: 'partidas'; partidas: Partida[]; desfazer?: boolean }
  | { tipo: 'apagarPartidas'; ids: string[] }

export function aplicar(d: Dados, e: Escrita): Dados {
  switch (e.tipo) {
    case 'jogador':
      return { ...d, jogadores: trocar(d.jogadores, [e.jogador]) }
    case 'play':
      return { ...d, plays: trocar(d.plays, [e.play]) }
    case 'apagarPlay':
      return { ...d, plays: d.plays.filter((p) => p.id !== e.playId), partidas: d.partidas.filter((p) => p.play_id !== e.playId) }
    case 'partidas': {
      const antes = new Map(d.partidas.map((p) => [p.id, p]))
      // partida que ja tem placar so muda pelo "corrigir" (mesmo fim) ou pelo "desfazer"
      const valem = e.partidas.filter((p) => {
        const s = antes.get(p.id)
        if (!s || !jogada(s) || e.desfazer) return true
        return jogada(p) && p.terminada_em === s.terminada_em
      })
      return { ...d, partidas: trocar(d.partidas, valem) }
    }
    case 'apagarPartidas': {
      const fora = new Set(e.ids)
      // finalizar ou "foi embora" num celular atrasado nao apaga partida que outro ja lancou
      return { ...d, partidas: d.partidas.filter((p) => !fora.has(p.id) || jogada(p)) }
    }
  }
}

/** Placares que a Escrita queria lancar e outro celular ja tinha lancado antes. */
export function recusadas(d: Dados, e: Escrita): Partida[] {
  if (e.tipo !== 'partidas' || e.desfazer) return []
  return e.partidas.filter((p) => {
    const s = d.partidas.find((x) => x.id === p.id)
    return !!s && jogada(s) && jogada(p) && p.terminada_em !== s.terminada_em
  })
}

function trocar<T extends { id: string }>(lista: T[], novos: T[]): T[] {
  const porId = new Map(novos.map((x) => [x.id, x]))
  const out = lista.map((x) => porId.get(x.id) ?? x)
  for (const x of novos) if (!lista.some((y) => y.id === x.id)) out.push(x)
  return out
}

const CHAVE = 'ping-pong:dados'

export function lerDados(): Dados {
  try {
    const raw = localStorage.getItem(CHAVE)
    if (raw) return JSON.parse(raw) as Dados
  } catch {
    /* guardado estragado: volta ao historico */
  }
  return historico as Dados
}

/** false = o navegador nao deixou guardar (modo anonimo ou sem espaco). */
export function gravarDados(d: Dados): boolean {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(d))
    return true
  } catch {
    return false
  }
}
