import { jogada, type Partida, type Play } from './tipos'

/** Minutos de uma partida antes de medir a noite: uns 4 por set mais a troca (3 → 14, 5 → 22, 7 → 30). */
export const minutosCalibrados = (melhorDe: number) => melhorDe * 4 + 2

/**
 * COMO VAI A NOITE: quantas foram, quantas na mesa, desde quando e quanto falta.
 * O minuto por partida comeca no calibrado e vai para o medido (inicio → placar)
 * conforme as partidas acontecem, com o peso de 4 partidas calibradas: uma
 * partida rapida no comeco nao derruba a previsao.
 */
export function previsaoDaNoite(play: Pick<Play, 'melhor_de' | 'mesas' | 'jogador_ids'>, partidas: Partida[]) {
  const jogadas = partidas.filter(jogada)
  const jogando = partidas.filter((p) => p.iniciada_em && !jogada(p)).length
  const inicios = partidas.map((p) => p.iniciada_em).filter((x): x is string => !!x).sort()
  const medidas = jogadas
    .map((p) => (p.iniciada_em && p.terminada_em ? (Date.parse(p.terminada_em) - Date.parse(p.iniciada_em)) / 60000 : NaN))
    .filter((m) => m >= 2 && m <= 45) // fora disso foi placar lancado depois, nao a partida
  const cal = minutosCalibrados(play.melhor_de)
  const porPartida = (medidas.reduce((s, m) => s + m, 0) + 4 * cal) / (medidas.length + 4)
  const mesas = Math.max(1, Math.min(play.mesas, Math.floor(play.jogador_ids.length / 2)))
  const falta = partidas.length - jogadas.length
  // a partida na mesa ja andou: conta metade
  const minutos = Math.max(0, Math.round(((falta - jogando / 2) / mesas) * porPartida))
  return { jogadas: jogadas.length, total: partidas.length, jogando, falta, inicio: inicios[0] ?? null, porPartida, medidas: medidas.length, minutos }
}

/** "1h20" ou "35 min". */
export function formatarMinutos(m: number): string {
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m} min`
}

/** "21h40" na hora do aparelho. */
export function hora(iso: string | number): string {
  const d = new Date(iso)
  return `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`
}

/** "12:34" ou "1:05:32" desde `iso`. */
export function cronometro(iso: string, agora: number): string {
  const seg = Math.max(0, Math.floor((agora - Date.parse(iso)) / 1000))
  const h = Math.floor(seg / 3600)
  const mm = String(Math.floor((seg % 3600) / 60)).padStart(2, '0')
  const ss = String(seg % 60).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}
