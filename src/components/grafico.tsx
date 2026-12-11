import { useEffect, useId, useRef, type MouseEvent, type PointerEvent } from 'react'

/*
 * AS PECAS DO GRAFICO DE FORCA, as mesmas do Play de Todas: a faixa do vale ao pico com as linhas de max, min e
 * media, a regua ao lado, o balao do ponto tocado, a legenda de baixo e o arrastar do dedo.
 */

/** Largura extra do desenho para a regua, ao lado do grafico (em unidades do viewBox). */
export const LARGURA_DA_REGUA = 34

/**
 * O numero vai EMBAIXO quando o ponto e um vale (mais baixo que os dois vizinhos): em cima ele cairia na linha.
 * As pontas ficam sempre em cima.
 */
export function rotuloEmbaixo(notas: number[], i: number): boolean {
  if (i === 0 || i === notas.length - 1) return false
  return notas[i] < notas[i - 1] && notas[i] < notas[i + 1]
}

/**
 * A FORCA MAIS ALTA E A MAIS BAIXA que ja teve e a media: tres linhas finas atravessando o grafico, com o numero
 * no eixo. Quando os numeros encostariam um no outro, eles se afastam um pouco; a linha fica no lugar certo.
 */
export function Extremos({ y, esq, fim, max, min, referencia, topo, baixo }: {
  y: (v: number) => number
  esq: number
  fim: number
  max: number
  min: number
  referencia: number
  topo: number
  baixo: number
}) {
  type Linha = { v: number; rotulo: string; cor: string; traco: string; peso: number }
  const naMedia = [max === referencia ? 'máx' : '', min === referencia && min !== max ? 'mín' : ''].filter(Boolean)
  const linhas: Linha[] = [{ v: referencia, rotulo: ['média', ...naMedia].join(' · '), cor: 'var(--muted)', traco: '4 3', peso: 400 }]
  if (max !== referencia) linhas.push({ v: max, rotulo: 'máx', cor: 'var(--verde)', traco: '1 3', peso: 800 })
  if (min !== referencia && min !== max) linhas.push({ v: min, rotulo: 'mín', cor: 'var(--bronze)', traco: '1 3', peso: 800 })

  const ALTURA = 17
  const ordem = [...linhas].sort((a, b) => y(a.v) - y(b.v))
  const pos = ordem.map((l) => y(l.v))
  for (let i = 1; i < pos.length; i++) pos[i] = Math.max(pos[i], pos[i - 1] + ALTURA)
  const sobra = pos[pos.length - 1] - baixo
  if (sobra > 0) for (let i = 0; i < pos.length; i++) pos[i] -= sobra
  for (let i = pos.length - 2; i >= 0; i--) pos[i] = Math.min(pos[i], pos[i + 1] - ALTURA)
  if (pos[0] < topo) {
    const falta = topo - pos[0]
    for (let i = 0; i < pos.length; i++) pos[i] += falta
  }

  return (
    <g aria-hidden="true">
      {max !== min && <rect x={esq} y={y(max)} width={fim - esq} height={y(min) - y(max)} fill="var(--verde)" fillOpacity={0.1} />}
      {ordem.map((l, i) => (
        <g key={l.rotulo}>
          <line
            x1={esq} x2={fim} y1={y(l.v)} y2={y(l.v)}
            stroke={l.cor === 'var(--muted)' ? 'var(--line-2)' : l.cor}
            strokeOpacity={l.cor === 'var(--muted)' ? 1 : 0.6}
            strokeWidth={1}
            strokeDasharray={l.traco}
          />
          <text x={esq - 6} y={pos[i] + 1} textAnchor="end" fontSize="9" fontWeight={l.peso} fill={l.cor} style={{ fontVariantNumeric: 'tabular-nums' }}>
            {l.v}
          </text>
          <text x={esq - 6} y={pos[i] + 8.5} textAnchor="end" fontSize="6.5" fill={l.cor} opacity={0.85}>{l.rotulo}</text>
        </g>
      ))}
    </g>
  )
}

/**
 * A REGUA do vale ao pico: uma capsula na mesma escala do grafico, com uma bolinha na nota do ponto tocado (ou a
 * de agora). A bolinha desliza por transform; parada com movimento reduzido.
 */
export function ReguaDeForca({ cx, y, max, min, atual }: { cx: number; y: (v: number) => number; max: number; min: number; atual: number }) {
  const grad = useId()
  if (max === min) return null
  const alto = y(max)
  const baixo = y(min)
  const nota = Math.max(min, Math.min(max, atual))
  return (
    <g aria-hidden="true">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--verde)" />
          <stop offset="1" stopColor="var(--bronze)" />
        </linearGradient>
      </defs>
      <rect x={cx - 5} y={alto} width={10} height={baixo - alto} rx={5} fill={`url(#${grad})`} fillOpacity={0.55} />
      <text x={cx} y={alto - 13} textAnchor="middle" fontSize="9" fontWeight={800} letterSpacing=".3" fill="var(--verde)">pico</text>
      <text x={cx} y={baixo + 20} textAnchor="middle" fontSize="9" fontWeight={800} letterSpacing=".3" fill="var(--bronze)">vale</text>
      <g className="regua-bolinha" style={{ transform: `translateY(${y(nota)}px)` }}>
        <circle cx={cx} cy={0} r={7} fill="var(--text)" stroke="var(--card)" strokeWidth={2.5} />
      </g>
    </g>
  )
}

/**
 * Arrastar o dedo no grafico escolhe o ponto mais perto. Tocar de novo no mesmo ponto limpa; tocar fora do
 * grafico tira o balao. O click escolhe sozinho quando o navegador nao entregou os eventos de ponteiro.
 */
export function useArrastarNoGrafico(opts: {
  n: number
  larguraDoDesenho: number
  esq: number
  dir: number
  larguraTotal: number
  tocado: number | null
  setTocado: (i: number | null) => void
}) {
  const { n, larguraDoDesenho, esq, dir, larguraTotal, tocado, setTocado } = opts
  const estado = useRef<{ i: number; moveu: boolean; eraIgual: boolean } | null>(null)
  const tratado = useRef(false)
  const indice = (e: { clientX: number; currentTarget: SVGSVGElement }) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * larguraTotal
    const f = ((px - esq) / (larguraDoDesenho - esq - dir)) * (n - 1)
    return Math.max(0, Math.min(n - 1, Math.round(f)))
  }
  const svg = useRef<SVGSVGElement>(null)
  useEffect(() => {
    if (tocado === null) return
    const fora = (e: Event) => {
      if (!svg.current?.contains(e.target as Node)) setTocado(null)
    }
    document.addEventListener('pointerdown', fora)
    return () => document.removeEventListener('pointerdown', fora)
  }, [tocado, setTocado])
  return {
    ref: svg,
    onPointerDown: (e: PointerEvent<SVGSVGElement>) => {
      const i = indice(e)
      estado.current = { i, moveu: false, eraIgual: tocado === i }
      tratado.current = true
      setTocado(i)
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // sem captura o arraste segue enquanto o dedo estiver sobre o grafico
      }
    },
    onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
      if (!estado.current) return
      const i = indice(e)
      if (i !== estado.current.i) {
        estado.current.i = i
        estado.current.moveu = true
        setTocado(i)
      }
    },
    onPointerUp: () => {
      if (estado.current && !estado.current.moveu && estado.current.eraIgual) setTocado(null)
      estado.current = null
    },
    onPointerCancel: () => {
      estado.current = null
    },
    onClick: (e: MouseEvent<SVGSVGElement>) => {
      if (tratado.current) {
        tratado.current = false
        return
      }
      const i = indice(e)
      setTocado(tocado === i ? null : i)
    },
  }
}

/**
 * O BALAO do ponto tocado: em cima, o dia e a partida numa linha pequena; embaixo, a nota com quanto mexeu. Fica
 * dentro do grafico: encosta nas bordas e vai para baixo do ponto se nao cabe em cima.
 */
export function BalaoDoGrafico({ x, y, titulo, nota, delta, deltaTexto, minX, maxX, topo }: {
  x: number
  y: number
  titulo: string
  nota: number
  delta: number | null
  deltaTexto: string
  minX: number
  maxX: number
  topo: number
}) {
  const sinal = delta === null ? '' : delta > 0 ? `+${delta}` : delta < 0 ? `−${Math.abs(delta)}` : '±0'
  const linha2 = `${nota}${sinal ? ` ${sinal} ${deltaTexto}` : ''}`
  const largura = Math.max(titulo.length * 4.7, linha2.length * 5.4) + 18
  const altura = 31
  const esq = Math.max(minX, Math.min(maxX - largura, x - largura / 2))
  const emCima = y - altura - 12 >= topo - 8
  const topoDoBalao = emCima ? y - altura - 12 : y + 12
  const cor = delta === null || delta === 0 ? 'var(--muted)' : delta > 0 ? 'var(--verde)' : 'var(--danger)'
  return (
    <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
      <rect x={esq} y={topoDoBalao} width={largura} height={altura} rx={9} fill="var(--card-2)" stroke="var(--line-2)" />
      <text x={esq + largura / 2} y={topoDoBalao + 12} textAnchor="middle" fontSize="8.5" fontWeight={600} fill="var(--muted)">{titulo}</text>
      <text x={esq + largura / 2} y={topoDoBalao + 25} textAnchor="middle" fontSize="11" fontWeight={800} fill="var(--text)" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {nota}
        {sinal && <tspan fontSize="9.5" fill={cor} dx="4">{sinal} {deltaTexto}</tspan>}
      </text>
    </g>
  )
}

/** A linha de baixo do grafico: a primeira data, a legenda dos pontos e a ultima data. */
export function LegendaDoGrafico({ inicio, fim, cheio, vazado }: { inicio: string; fim: string; cheio: string; vazado?: string }) {
  return (
    <div className="legenda-grafico">
      <span className="nowrap">{inicio}</span>
      <span className="legenda-grafico-meio">
        <span><i className="bolinha cheia" /> {cheio}</span>
        {vazado && <span><i className="bolinha vazada" /> {vazado}</span>}
        <span>👆 toque num ponto</span>
      </span>
      <span className="nowrap">{fim}</span>
    </div>
  )
}
