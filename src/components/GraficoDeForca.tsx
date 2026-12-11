import { useMemo, useState } from 'react'
import { FORCA_MEDIA, historicoDeForca } from '../lib/forca'
import { useStore } from '../lib/store'
import { dataCurta, plural, type Dados } from '../lib/tipos'
import { BalaoDoGrafico, Extremos, LARGURA_DA_REGUA, LegendaDoGrafico, ReguaDeForca, rotuloEmbaixo, useArrastarNoGrafico } from './grafico'

/**
 * A FORCA DO JOGADOR AO LONGO DO TEMPO, no desenho do Play de Todas (faixa do vale ao pico, regua, balao e o
 * arrastar do dedo). Aqui ela anda PARTIDA A PARTIDA: no ping-pong uma festa e um play so, e por play o grafico
 * so apareceria na segunda festa. Ponto cheio = partida; vazado = falta que baixou a nota.
 */
export default function GraficoDeForca({ dados, id }: { dados: Dados; id: string }) {
  const { nome } = useStore()
  const pontos = useMemo(() => historicoDeForca(dados, id), [dados, id])
  const [tocado, setTocado] = useState<number | null>(null)
  const W = 320
  const esq = 34
  const dir = 14
  const arrastar = useArrastarNoGrafico({ n: pontos.length, larguraDoDesenho: W, esq, dir, larguraTotal: W + LARGURA_DA_REGUA, tocado, setTocado })

  const jogadas = pontos.filter((p) => p.partida)
  if (jogadas.length === 0) {
    return <p className="tiny muted" style={{ margin: '10px 0 0' }}>O gráfico aparece depois da primeira partida.</p>
  }

  // a tendencia: a nota de agora contra a de 5 partidas atras
  const agora = pontos[pontos.length - 1]
  const atras = pontos[Math.max(0, pontos.length - 6)]
  const dif = agora.nota - atras.nota
  const nPartidas = Math.min(5, pontos.length - 1)
  const periodo = nPartidas === 1 ? 'na última partida' : `nas últimas ${nPartidas} partidas`
  const tendencia = Math.abs(dif) < 8 ? 'estável' : dif > 0 ? 'subindo' : 'descendo'

  const H = 172
  const topo = 22
  const base = 14
  const notas = [...pontos.map((p) => p.nota), FORCA_MEDIA]
  const min = Math.min(...notas) - 8
  const max = Math.max(...notas) + 8
  const x = (i: number) => esq + (pontos.length === 1 ? 0 : (i * (W - esq - dir)) / (pontos.length - 1))
  const y = (v: number) => topo + ((max - v) * (H - topo - base)) / Math.max(1, max - min)
  const valores = pontos.map((p) => p.nota)
  const jogados = pontos.filter((p) => p.playId !== 'inicio').map((p) => p.nota)
  const pico = Math.max(...jogados)
  const vale = Math.min(...jogados)
  const area = `M ${x(0)} ${H - base} ${pontos.map((p, i) => `L ${x(i)} ${y(p.nota)}`).join(' ')} L ${x(pontos.length - 1)} ${H - base} Z`
  const ultimo = pontos.length - 1

  const sel = tocado !== null ? pontos[tocado] : null
  const mudou = tocado !== null && tocado > 0 ? pontos[tocado].nota - pontos[tocado - 1].nota : null
  // o balao: "11/12 · ganhou de Lorena 2x0" em cima e "1512 +12 na partida" embaixo
  let titulo = ''
  if (sel) {
    if (sel.playId === 'inicio') titulo = 'ponto de partida'
    else if (!sel.partida) titulo = `${dataCurta(sel.data)} · faltou`
    else {
      const p = sel.partida
      const eu = p.a === id
      const meu = (eu ? p.placar_a : p.placar_b) as number
      const dele = (eu ? p.placar_b : p.placar_a) as number
      const outro = nome(eu ? p.b : p.a).split(' ')[0]
      titulo = `${dataCurta(sel.data)} · ${meu > dele ? 'ganhou de' : 'perdeu para'} ${outro} ${meu}x${dele}`
    }
  }

  return (
    <div style={{ marginTop: 12 }}>
      <strong className="small" style={{ display: 'block' }}>📈 Força partida a partida</strong>
      <div>
        <span className="tiny" style={{ fontWeight: 800, color: tendencia === 'subindo' ? 'var(--verde)' : tendencia === 'descendo' ? 'var(--danger)' : 'var(--muted)' }}>
          {dif > 0 ? `+${dif}` : dif} {periodo} · {tendencia}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W + LARGURA_DA_REGUA} ${H}`}
        width="100%"
        role="img"
        aria-label={`Força: de ${pontos[0].nota} para ${agora.nota} em ${plural(jogadas.length, 'partida')}`}
        style={{ display: 'block', marginTop: 6, overflow: 'visible', touchAction: 'pan-y' }}
        {...arrastar}
      >
        <defs>
          <linearGradient id="grad-forca" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--marca)" stopOpacity="0.32" />
            <stop offset="1" stopColor="var(--marca)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <Extremos y={y} esq={esq} fim={W - dir} max={pico} min={vale} referencia={FORCA_MEDIA} topo={topo - 4} baixo={H - base - 4} />
        <path d={area} fill="url(#grad-forca)" />
        {tocado !== null && <line x1={x(tocado)} x2={x(tocado)} y1={topo - 6} y2={H - base} stroke="var(--muted)" strokeDasharray="2 3" />}
        {/* cheia entre partidas, tracejada quando a queda veio de falta */}
        {pontos.slice(1).map((p, i) => (
          <line
            key={'l' + i}
            x1={x(i)} y1={y(pontos[i].nota)} x2={x(i + 1)} y2={y(p.nota)}
            stroke="var(--marca)" strokeWidth={2.4} strokeDasharray={p.partida ? undefined : '3 3'} strokeLinecap="round"
          />
        ))}
        {pontos.map((p, i) => {
          const destaque = i === ultimo || i === tocado
          return (
            <g key={'c' + i}>
              {i === ultimo && <circle cx={x(i)} cy={y(p.nota)} r={8} fill="var(--marca)" opacity={0.18} />}
              <circle
                cx={x(i)} cy={y(p.nota)} r={destaque ? 5 : pontos.length > 40 ? 2.6 : 3.6}
                fill={p.playId === 'inicio' ? 'var(--muted)' : p.partida ? 'var(--marca)' : 'var(--card)'}
                stroke={p.playId === 'inicio' ? 'var(--muted)' : 'var(--marca)'}
                strokeWidth={2}
              />
              {i === ultimo && tocado !== ultimo && (
                <text
                  x={x(i)} y={rotuloEmbaixo(valores, i) ? y(p.nota) + 15 : y(p.nota) - 9}
                  textAnchor="middle" fontSize={10} fontWeight={800} fill="var(--marca)" style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {p.nota}
                </text>
              )}
            </g>
          )
        })}
        <ReguaDeForca cx={W + 16} y={y} max={pico} min={vale} atual={(sel ?? agora).nota} />
        {sel && tocado !== null && (
          <BalaoDoGrafico
            x={x(tocado)} y={y(sel.nota)} titulo={titulo} nota={sel.nota} delta={mudou}
            deltaTexto={sel.partida ? 'na partida' : 'por falta'} minX={esq} maxX={W - dir + 6} topo={topo}
          />
        )}
      </svg>
      <LegendaDoGrafico
        inicio={dataCurta(pontos[0].data)}
        fim={dataCurta(agora.data)}
        cheio="partida"
        vazado={pontos.some((p, i) => i > 0 && !p.partida) ? 'falta' : undefined}
      />
    </div>
  )
}
