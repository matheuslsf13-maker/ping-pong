import historico from '../historico.json'
import type { Dados, Jogador, Partida, Play } from '../lib/tipos'

/**
 * Sem banco e sem login: tudo fica no celular de quem anota (localStorage).
 * Na primeira abertura vem o historico do play de 11/10/2026 (a forca de quem
 * ja jogou continua dali). A copia de seguranca e o arquivo do "💾 Cópia".
 */
export type Escrita =
  | { tipo: 'jogador'; jogador: Jogador }
  | { tipo: 'play'; play: Play }
  | { tipo: 'apagarPlay'; playId: string }
  | { tipo: 'partidas'; partidas: Partida[] }
  | { tipo: 'apagarPartidas'; ids: string[] }

export function aplicar(d: Dados, e: Escrita): Dados {
  switch (e.tipo) {
    case 'jogador':
      return { ...d, jogadores: trocar(d.jogadores, [e.jogador]) }
    case 'play':
      return { ...d, plays: trocar(d.plays, [e.play]) }
    case 'apagarPlay':
      return { ...d, plays: d.plays.filter((p) => p.id !== e.playId), partidas: d.partidas.filter((p) => p.play_id !== e.playId) }
    case 'partidas':
      return { ...d, partidas: trocar(d.partidas, e.partidas) }
    case 'apagarPartidas': {
      const fora = new Set(e.ids)
      return { ...d, partidas: d.partidas.filter((p) => !fora.has(p.id)) }
    }
  }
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

/** Le o arquivo da copia; null se nao for uma copia deste app. */
export function lerCopia(texto: string): Dados | null {
  try {
    const d = JSON.parse(texto) as Dados
    return Array.isArray(d.jogadores) && Array.isArray(d.plays) && Array.isArray(d.partidas) ? d : null
  } catch {
    return null
  }
}
