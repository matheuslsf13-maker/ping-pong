import { useMemo, useState } from 'react'
import { vencedor } from '../lib/placar'
import { confrontosQueFaltam, filaPrevista } from '../lib/rodizio'
import { useStore } from '../lib/store'
import { jogada, normalizar, plural, type Partida, type Play } from '../lib/tipos'
import CampoDeBusca from './CampoDeBusca'
import { Empty } from './ui'

const LIMITE = 10

/**
 * A LISTA COMPLETA DO PLAY (dono, 11/12): a fila na ordem em que as mesas vao chamar e as ja jogadas na ordem em
 * que terminaram, com o numero de cada uma na noite (as jogadas sao 1..N e a fila continua dali), a busca pelo
 * nome e, embaixo, a conferencia do todos contra todos.
 */
export default function PartidasDoPlay({ play, partidas, naMesa, onCorrigir }: {
  play: Play
  partidas: Partida[]
  /** As partidas que estao (ou foram sugeridas) numa mesa agora: nao sao fila. */
  naMesa: Set<string>
  onCorrigir: (p: Partida) => void
}) {
  const { nome, dados } = useStore()
  const fila = useMemo(() => filaPrevista(partidas, naMesa), [partidas, naMesa])
  // as jogadas na ordem em que terminaram: o numero de cada uma e a posicao dela na noite
  const jogadas = useMemo(
    () => partidas.filter(jogada).sort((a, b) => (a.terminada_em ?? '').localeCompare(b.terminada_em ?? '') || a.ordem - b.ordem),
    [partidas],
  )
  const [aba, setAba] = useState<'fila' | 'jogadas'>(fila.length > 0 ? 'fila' : 'jogadas')
  const [aberta, setAberta] = useState(false)
  const [busca, setBusca] = useState('')
  const naMesaAgora = partidas.filter((p) => !jogada(p) && naMesa.has(p.id)).length
  const numero = new Map<string, number>()
  jogadas.forEach((p, i) => numero.set(p.id, i + 1))
  fila.forEach((p, i) => numero.set(p.id, jogadas.length + naMesaAgora + i + 1))

  const lista = aba === 'fila' ? fila : [...jogadas].reverse()
  const termo = normalizar(busca)
  const achados = useMemo(() => {
    if (!termo) return []
    const ids = new Set(partidas.flatMap((p) => [p.a, p.b]))
    return [...ids].filter((id) => {
      const j = dados.jogadores.find((x) => x.id === id)
      return [nome(id), j?.nome ?? ''].some((n) => normalizar(n).includes(termo))
    })
  }, [termo, partidas, dados.jogadores, nome])
  const filtradas = termo ? lista.filter((p) => achados.includes(p.a) || achados.includes(p.b)) : lista
  const visiveis = aberta || termo ? filtradas : filtradas.slice(0, LIMITE)

  const resumo = (id: string) => {
    if (aba === 'fila') {
      const dele = fila.filter((p) => p.a === id || p.b === id)
      return dele.length ? `${plural(dele.length, 'partida')} na fila, a próxima é a ${numero.get(dele[0].id)}ª` : 'nada na fila'
    }
    const dele = jogadas.filter((p) => p.a === id || p.b === id)
    const v = dele.filter((p) => vencedor(p) === id).length
    return `${v}V ${dele.length - v}D`
  }

  // a conferencia do todos contra todos: cada par uma vez so
  const n = play.jogador_ids.length
  const faltam = confrontosQueFaltam(play.jogador_ids, partidas).length
  const vezes = new Map<string, number>()
  for (const p of partidas) {
    const k = p.a < p.b ? `${p.a}|${p.b}` : `${p.b}|${p.a}`
    vezes.set(k, (vezes.get(k) ?? 0) + 1)
  }
  const repetidas = [...vezes].filter(([, v]) => v > 1).map(([k]) => k.split('|').map(nome).join(' × '))

  return (
    <div className="card">
      <div className="row spread">
        <div className="section-title" style={{ margin: 0 }}>📋 Partidas do play</div>
        {!termo && filtradas.length > LIMITE && (
          <button className="btn ghost sm" onClick={() => setAberta((v) => !v)}>
            {aberta ? 'Ver menos' : `Ver todas (${filtradas.length})`}
          </button>
        )}
      </div>
      <div className="segmented" style={{ marginTop: 12 }}>
        <button className={aba === 'fila' ? 'on' : ''} onClick={() => { setAba('fila'); setAberta(false) }}>🕑 Na fila · {fila.length}</button>
        <button className={aba === 'jogadas' ? 'on' : ''} onClick={() => { setAba('jogadas'); setAberta(false) }}>✅ Jogadas · {jogadas.length}</button>
      </div>
      {partidas.length > 0 && <CampoDeBusca valor={busca} onMudar={setBusca} placeholder="Procurar pelo nome" style={{ marginTop: 10 }} />}
      {termo && (
        <p className="tiny muted" style={{ margin: '6px 0 0' }}>
          {achados.length === 0 ? 'Ninguém com esse nome neste play.' : achados.slice(0, 3).map((id) => `${nome(id)}: ${resumo(id)}`).join(' · ')}
        </p>
      )}

      {lista.length === 0 ? (
        <Empty>{aba === 'fila' ? (jogadas.length ? 'A fila acabou: não falta ninguém.' : 'Nenhuma partida na fila.') : 'Nenhuma partida jogada ainda.'}</Empty>
      ) : filtradas.length === 0 ? (
        <Empty>Nenhuma partida com esse nome {aba === 'fila' ? 'na fila' : 'nas jogadas'}.</Empty>
      ) : (
        <div key={aba} className={`fila surge-lista${aba === 'jogadas' ? ' jogadas' : ''}`} style={{ marginTop: 8 }}>
          {visiveis.map((p, i) => {
            const v = jogada(p) ? vencedor(p) : null
            return (
              // as que o "ver todas" trouxe entram descendo, em escada
              <div key={p.id} className={`fila-item${i >= LIMITE ? ' surge' : ''}`} style={i >= LIMITE ? { ['--k' as string]: Math.min(6, i - LIMITE) } : undefined}>
                <span className="fila-pos tabular">{numero.get(p.id)}</span>
                {v ? (
                  <>
                    <span className="grow fila-nomes">
                      <span className={v === p.a ? 'venceu' : 'perdeu'}>{nome(p.a)}</span>
                      <strong className="tabular fila-placar">{p.placar_a}x{p.placar_b}</strong>
                      <span className={v === p.b ? 'venceu' : 'perdeu'}>{nome(p.b)}</span>
                      {p.sets && p.sets.length > 1 ? <span className="fila-sets tabular">{p.sets.map((x) => `${x[0]}-${x[1]}`).join(' · ')}</span> : null}
                    </span>
                    <button className="btn ghost sm" onClick={() => onCorrigir(p)} aria-label={`Corrigir ${nome(p.a)} × ${nome(p.b)}`}>✏️</button>
                  </>
                ) : (
                  <span className="grow fila-nomes">
                    <span>{nome(p.a)}</span> <span className="muted">×</span> <span>{nome(p.b)}</span>
                  </span>
                )}
              </div>
            )
          })}
        </div>
      )}
      {aba === 'fila' && fila.length > 0 && !termo && (
        <p className="tiny muted" style={{ marginBottom: 0 }}>
          Esta é a ordem em que a mesa vai chamar: sempre quem está parado há mais tempo, com os dois livres.
        </p>
      )}

      {n >= 2 && (
        <div className={`conferencia${faltam || repetidas.length ? ' erro' : ''}`}>
          {faltam === 0 && repetidas.length === 0
            ? `✅ Todos contra todos certinho: cada um dos ${n} enfrenta os outros ${n - 1}, uma vez cada (${plural((n * (n - 1)) / 2, 'partida')}).`
            : repetidas.length
              ? `⚠️ Confronto repetido: ${repetidas.slice(0, 3).join(', ')}${repetidas.length > 3 ? '…' : ''}.`
              : `⚠️ ${plural(faltam, 'confronto falta', 'confrontos faltam')} para fechar o todos contra todos.`}
        </div>
      )}
    </div>
  )
}
