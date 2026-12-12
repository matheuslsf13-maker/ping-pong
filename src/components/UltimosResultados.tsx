import { useState } from 'react'
import { vencedor } from '../lib/placar'
import { useStore } from '../lib/store'
import { dataCurta, hojeISO, jogada } from '../lib/tipos'
import { Nome } from './Nome'
import { AoVivo } from './PainelDaNoite'

const PASSO = 5

/** "20h15" para hoje; "11/10" para outro dia. */
function quando(fim: string | null, dataDoPlay: string): string {
  const d = fim ? new Date(fim) : null
  if (!d || Number.isNaN(d.getTime())) return dataCurta(dataDoPlay)
  const dia = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return dia === hojeISO() ? `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}` : dataCurta(dataDoPlay)
}

/**
 * OS ULTIMOS RESULTADOS (dono, 11/12), na tela inicial: o que esta na mesa agora, ao vivo, e os placares mais
 * recentes de todos os plays, do mais novo para o mais antigo. "Ver mais" traz 5 de cada vez.
 */
export default function UltimosResultados() {
  const { dados } = useStore()
  const [quantos, setQuantos] = useState(PASSO)
  const dataDe = new Map(dados.plays.map((p) => [p.id, p.data]))
  const abertos = new Set(dados.plays.filter((p) => p.status === 'aberto').map((p) => p.id))
  const naMesa = dados.partidas
    .filter((p) => abertos.has(p.play_id) && p.iniciada_em && !jogada(p))
    .sort((a, b) => (a.mesa ?? 0) - (b.mesa ?? 0))
  const feitas = dados.partidas
    .filter(jogada)
    .sort((a, b) => (b.terminada_em ?? '').localeCompare(a.terminada_em ?? '') || (dataDe.get(b.play_id) ?? '').localeCompare(dataDe.get(a.play_id) ?? ''))
  if (feitas.length === 0 && naMesa.length === 0) return null

  return (
    <div className="card">
      <div className="section-title">🕑 Últimos resultados</div>
      {naMesa.map((p) => (
        <div key={p.id} className="resultado agora">
          <span className="resultado-quando">Mesa {p.mesa ?? '?'}</span>
          <span className="grow resultado-nomes">
            <Nome id={p.a} /> <span className="muted">×</span> <Nome id={p.b} />
          </span>
          {p.iniciada_em && <AoVivo desde={p.iniciada_em} />}
        </div>
      ))}
      <div>
        {feitas.slice(0, quantos).map((p, i) => {
          const v = vencedor(p)
          const [ganhou, perdeu] = v === p.a ? [p.a, p.b] : [p.b, p.a]
          const pg = (v === p.a ? p.placar_a : p.placar_b) as number
          const pp = (v === p.a ? p.placar_b : p.placar_a) as number
          // os sets do lado de quem ganhou
          const sets = p.sets?.map((s) => (v === p.a ? `${s[0]}-${s[1]}` : `${s[1]}-${s[0]}`)).join(' · ')
          return (
            // so as linhas que o "ver mais" trouxe entram descendo, em escada
            <div key={p.id} className={`resultado${quantos > PASSO && i >= quantos - PASSO ? ' surge' : ''}`} style={{ ['--k' as string]: Math.min(6, i - (quantos - PASSO)) }}>
              <span className="resultado-quando tabular">{quando(p.terminada_em, dataDe.get(p.play_id) ?? '')}</span>
              <span className="grow resultado-nomes">
                <Nome id={ganhou} className="venceu" /> <strong className="tabular resultado-placar">{pg}x{pp}</strong> <Nome id={perdeu} className="perdeu" />
                {(p.sets?.length ?? 0) > 1 && <span className="resultado-sets tabular">{sets}</span>}
              </span>
            </div>
          )
        })}
      </div>
      {feitas.length > quantos && (
        <button className="btn ghost block sm" style={{ marginTop: 10 }} onClick={() => setQuantos((q) => q + PASSO)}>
          Ver mais ({feitas.length - quantos})
        </button>
      )}
    </div>
  )
}
