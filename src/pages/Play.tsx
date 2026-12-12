import { useEffect, useMemo, useState } from 'react'
import CampoDeBusca from '../components/CampoDeBusca'
import { Nome } from '../components/Nome'
import PainelDaNoite, { AguardandoInicio, AoVivo } from '../components/PainelDaNoite'
import PartidasDoPlay from '../components/PartidasDoPlay'
import { Empty, Modal, shareOrCopy, StatBox, Stepper } from '../components/ui'
import { calcularForca } from '../lib/forca'
import { placarDosSets, setsParaVencer, setValido, unidade } from '../lib/placar'
import { previsaoDaNoite } from '../lib/previsao'
import { rankingDoDia, saldo } from '../lib/ranking'
import { completarRodizio, confrontosQueFaltam, descansoDe, filaPrevista, maxRodadas, mesasAgora, montarPartidas } from '../lib/rodizio'
import { useStore } from '../lib/store'
import { dataCurta, hojeISO, jogada, normalizar, plural, uid, type Partida, type Play } from '../lib/tipos'

export default function PlayPage({ onToast }: { onToast: (m: string) => void }) {
  const { dados } = useStore()
  const [aberto, setAberto] = useState<string | null>(() => dados.plays.find((p) => p.status === 'aberto')?.id ?? null)
  const [criando, setCriando] = useState(false)
  const play = dados.plays.find((p) => p.id === aberto)
  // trocar de tela dentro do Play (lista, novo play, play aberto) comeca do topo
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [aberto, criando])

  if (criando) {
    return (
      <CriarPlay
        onToast={onToast}
        onVoltar={() => setCriando(false)}
        onCriou={(id) => {
          setCriando(false)
          setAberto(id)
        }}
      />
    )
  }
  if (play) return <PlayAberto play={play} onToast={onToast} onVoltar={() => setAberto(null)} />

  const plays = [...dados.plays].sort((a, b) => b.data.localeCompare(a.data) || b.created_at.localeCompare(a.created_at))
  return (
    <div className="card">
      <div className="row spread">
        <div className="section-title" style={{ margin: 0 }}>🏓 Plays</div>
        <button className="btn pink sm" onClick={() => setCriando(true)}>➕ Novo play</button>
      </div>
      <div className="stack" style={{ marginTop: 12 }}>
        {plays.length === 0 && <Empty>Monte o primeiro play no botão acima.</Empty>}
        {plays.map((p) => {
          const ps = dados.partidas.filter((m) => m.play_id === p.id)
          return (
            <div key={p.id} className="row" style={{ borderBottom: '1px dashed var(--line)', paddingBottom: 10, cursor: 'pointer' }} onClick={() => setAberto(p.id)}>
              <div className="grow">
                <div className="row" style={{ gap: 8 }}>
                  <strong className="ellipsis">{p.titulo}</strong>
                  <span className={`badge ${p.status === 'aberto' ? 'open' : 'finished'}`}>{p.status === 'aberto' ? 'em andamento' : 'finalizado'}</span>
                  {!p.ranked && <span className="badge avulso">avulso</span>}
                </div>
                <div className="tiny muted">
                  {dataCurta(p.data)} · {plural(p.jogador_ids.length, 'jogador', 'jogadores')} · {ps.filter(jogada).length}/{ps.length} partidas
                </div>
              </div>
              <button className="btn ghost sm">Abrir</button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- criar */

function CriarPlay({ onToast, onVoltar, onCriou }: { onToast: (m: string) => void; onVoltar: () => void; onCriou: (id: string) => void }) {
  const { dados, salvarJogador, salvarPlay, salvarPartidas, nome } = useStore()
  const forca = useMemo(() => calcularForca(dados), [dados])
  const ativos = dados.jogadores.filter((j) => j.ativo).sort((a, b) => nome(a.id).localeCompare(nome(b.id)))
  const [sel, setSel] = useState<string[]>([])
  const [novo, setNovo] = useState('')

  function cadastrar() {
    const n = novo.trim()
    if (!n) return
    const id = uid()
    salvarJogador({ id, nome: n, apelido: null, forca_inicial: null, ativo: true, created_at: new Date().toISOString() })
    setSel((s) => [...s, id])
    setNovo('')
    onToast(`${n} entrou na lista ✅`)
  }
  const [data, setData] = useState(hojeISO())
  const [titulo, setTitulo] = useState('')
  const [mesas, setMesas] = useState(1)
  const [melhorDe, setMelhorDe] = useState(3)
  const pontosSet = 11 // o set e sempre de 11, como no oficial
  const [ranked, setRanked] = useState(true)
  // sempre todos contra todos: cada um enfrenta cada um uma vez
  const rodadas = maxRodadas(sel.length)
  const total = Math.floor(sel.length / 2) * rodadas
  // uns 12 min por partida de melhor de 3, 18 de melhor de 5, 6 de partida unica (por mesa)
  const minutos = Math.ceil(total / Math.max(1, Math.min(mesas, Math.floor(sel.length / 2)))) * (melhorDe * 4 + 2)

  const alternar = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  function criar() {
    if (sel.length < 2) return onToast('Escolha pelo menos 2 jogadores')
    const id = uid()
    // o mais forte primeiro: o circulo do rodizio parte da ordem, e assim as
    // primeiras rodadas ja misturam niveis
    const ordem = [...sel].sort((a, b) => forca.nota(b) - forca.nota(a))
    const play: Play = {
      id, data, titulo: titulo.trim() || 'Play de ping-pong', mesas, melhor_de: melhorDe, pontos_set: pontosSet,
      jogador_ids: ordem, status: 'aberto', ranked, created_at: new Date().toISOString(),
    }
    salvarPlay(play)
    salvarPartidas(montarPartidas(id, ordem, rodadas))
    onToast('Play criado 🏓')
    onCriou(id)
  }

  return (
    <>
      <div className="card">
        <div className="row spread">
          <div className="section-title" style={{ margin: 0 }}>➕ Novo play</div>
          <button className="btn ghost sm" onClick={onVoltar}>← Voltar</button>
        </div>
        <div className="row spread" style={{ marginTop: 12 }}>
          <strong className="small">Quem joga ({sel.length})</strong>
          <button className="btn ghost sm" onClick={() => setSel(sel.length === ativos.length ? [] : ativos.map((j) => j.id))}>
            {sel.length === ativos.length ? 'Nenhum' : 'Todos'}
          </button>
        </div>
        <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
          {ativos.map((j) => (
            <button key={j.id} type="button" className={`chip ${sel.includes(j.id) ? 'on' : ''}`} onClick={() => alternar(j.id)}>
              {nome(j.id)}
              {forca.jogos.has(j.id) && <span className="tiny" style={{ opacity: 0.7, marginLeft: 4 }}>{Math.round(forca.nota(j.id))}</span>}
            </button>
          ))}
        </div>
        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          <input
            className="input grow" placeholder="Nome de quem vai jogar" value={novo} enterKeyHint="done"
            onChange={(e) => setNovo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && cadastrar()}
          />
          <button className="btn ghost" disabled={!novo.trim()} onClick={cadastrar}>➕ Novo</button>
        </div>
        <em className="hint">Quem é novo entra só com o nome e já fica marcado. Começa com força 1500.</em>
      </div>

      <div className="card">
        <div className="section-title">🎯 Placar</div>
        <div className="field">
          <span>Partida</span>
          <div className="segmented">
            {[1, 3, 5, 7].map((n) => (
              <button key={n} className={melhorDe === n ? 'on' : ''} onClick={() => setMelhorDe(n)}>melhor de {n}</button>
            ))}
          </div>
          {melhorDe === 1 ? (
            <em className="hint">
              Um set só, de 11 pontos (com 2 de vantagem no 10x10): quem vence o set vence a partida. O placar é lançado em
              pontos (11x7, 12x10…). É o jeito mais rápido de rodar todo mundo.
            </em>
          ) : (
            <em className="hint">
              Sets de 11 pontos (com 2 de vantagem no 10x10), como no ping-pong oficial. Ganha quem fechar{' '}
              {setsParaVencer(melhorDe)} sets; o placar é lançado em sets ({setsParaVencer(melhorDe)}x0, {setsParaVencer(melhorDe)}x1…).
              Com muita gente, melhor de 3 deixa a noite mais curta.
            </em>
          )}
        </div>
      </div>

      <div className="card">
        <div className="section-title">⚙️ Detalhes</div>
        <div className="stack">
          <label className="field">
            <span>Data</span>
            <input className="input" type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </label>
          <label className="field">
            <span>Nome do play</span>
            <input className="input" placeholder="Play de ping-pong" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
          </label>
          <div className="field">
            <span>Mesas</span>
            <Stepper value={mesas} min={1} max={8} onChange={setMesas} />
          </div>
          {sel.length >= 2 && (
            <em className="hint">
              Todos contra todos: cada um enfrenta cada um uma vez · {plural(total, 'partida')} · uns{' '}
              {minutos >= 60 ? `${Math.floor(minutos / 60)}h${String(minutos % 60).padStart(2, '0')}` : `${minutos} min`}
              {sel.length % 2 === 1 ? ' · com número ímpar, um folga em cada rodada' : ''}
            </em>
          )}
          <label className={`toggle-card row${ranked ? '' : ' avulso'}`} style={{ gap: 10, cursor: 'pointer' }}>
            <input type="checkbox" checked={ranked} onChange={(e) => setRanked(e.target.checked)} />
            <span className="grow">
              <strong>{ranked ? '🏆 Vale para o ranking do mês' : '🎈 Play avulso'}</strong>
              <span className="hint" style={{ marginTop: 2 }}>
                {ranked
                  ? 'os pontos entram no ranking do mês; quem falta perde força a partir da 2ª falta seguida'
                  : 'não soma no ranking do mês e faltar não conta — mas entra na força e no histórico'}
              </span>
            </span>
          </label>
        </div>
      </div>

      <button className="btn pink block" disabled={sel.length < 2} onClick={criar}>
        🏓 Criar o play {sel.length >= 2 ? `(${plural(total || 1, 'partida')})` : ''}
      </button>
    </>
  )
}

/* ---------------------------------------------------------- play aberto */

function PlayAberto({ play, onToast, onVoltar }: { play: Play; onToast: (m: string) => void; onVoltar: () => void }) {
  const { dados, salvarPlay, salvarPartidas, apagarPartidas, apagarPlay, nome } = useStore()
  const partidas = useMemo(() => dados.partidas.filter((p) => p.play_id === play.id).sort((a, b) => a.ordem - b.ordem), [dados.partidas, play.id])
  const [lancando, setLancando] = useState<Partida | null>(null)
  const [apagando, setApagando] = useState(false)
  const [entraSai, setEntraSai] = useState(false)
  const [trocando, setTrocando] = useState<{ partida: Partida; mesa: number } | null>(null)
  const forca = useMemo(() => calcularForca(dados), [dados])
  const noite = previsaoDaNoite(play, partidas)
  const editavel = play.status === 'aberto'
  const mesas = useMemo(() => mesasAgora(partidas, play.mesas), [partidas, play.mesas])
  const feitas = partidas.filter(jogada).sort((a, b) => (b.terminada_em ?? '').localeCompare(a.terminada_em ?? '') || b.ordem - a.ordem)
  const naMesa = useMemo(() => new Set(mesas.flatMap((m) => (m.partida ? [m.partida.id] : []))), [mesas])
  const ranking = useMemo(() => rankingDoDia(dados, play.id), [dados, play.id])
  const un = unidade(play.melhor_de)
  const faltam = confrontosQueFaltam(play.jogador_ids, partidas)

  function completar() {
    salvarPartidas(completarRodizio(play.id, play.jogador_ids, partidas))
    if (play.status !== 'aberto') salvarPlay({ ...play, status: 'aberto' })
    onToast(`${plural(faltam.length, 'confronto entrou', 'confrontos entraram')} na fila 🏓`)
  }

  function iniciar(p: Partida, mesa: number) {
    salvarPartidas([{ ...p, mesa, iniciada_em: new Date().toISOString() }])
  }
  function voltarParaFila(p: Partida) {
    salvarPartidas([{ ...p, mesa: null, iniciada_em: null }])
  }
  function finalizar() {
    const sobrando = partidas.filter((p) => !jogada(p))
    if (sobrando.length > 0 && !confirm(`${plural(sobrando.length, 'partida não foi jogada', 'partidas não foram jogadas')} e ${sobrando.length === 1 ? 'sai' : 'saem'} do play. Finalizar mesmo assim?`)) return
    apagarPartidas(sobrando.map((p) => p.id))
    salvarPlay({ ...play, status: 'finalizado' })
    onToast('Play finalizado 🏁')
  }
  function textoDoDia(): string {
    const linhas = ranking.filter((r) => r.jogos > 0).map((r, i) => `${['🥇', '🥈', '🥉'][i] ?? `${i + 1}º`} ${nome(r.id)} — ${r.v}V ${r.d}D (saldo ${saldo(r) > 0 ? '+' : ''}${saldo(r)})`)
    return `🏓 *${play.titulo}* — ${dataCurta(play.data)}\n\n${linhas.join('\n')}`
  }

  return (
    <>
      <div className="card">
        <div className="row spread">
          <button className="btn ghost sm" onClick={onVoltar}>← Plays</button>
          <span className="row" style={{ gap: 6 }}>
            {!play.ranked && <span className="badge avulso">avulso</span>}
            <span className={`badge ${play.status === 'aberto' ? 'open' : 'finished'}`}>{play.status === 'aberto' ? 'em andamento' : 'finalizado'}</span>
          </span>
        </div>
        <div style={{ fontSize: 19, fontWeight: 800, marginTop: 10 }}>{play.titulo}</div>
        <div className="small muted">
          {dataCurta(play.data)} · {plural(play.jogador_ids.length, 'jogador', 'jogadores')} ·{' '}
          melhor de {play.melhor_de} · {play.melhor_de > 1 ? 'sets' : 'set'} de {play.pontos_set}
        </div>
        {editavel ? (
          <PainelDaNoite p={noite} />
        ) : (
          <div className="grid3" style={{ marginTop: 12 }}>
            <StatBox k="Partidas" v={feitas.length} />
            <StatBox k="Jogadores" v={new Set(feitas.flatMap((p) => [p.a, p.b])).size} />
            <StatBox k="Campeão" v={<span style={{ fontSize: 13 }}>{ranking[0]?.jogos ? nome(ranking[0].id) : '—'}</span>} />
          </div>
        )}
      </div>

      {faltam.length > 0 && (
        <div className="banner warn">
          <div>
            ⚠️ Não é todos contra todos: {plural(faltam.length, 'confronto ficou', 'confrontos ficaram')} de fora (
            {faltam.slice(0, 4).map(([a, b]) => `${nome(a)} × ${nome(b)}`).join(', ')}
            {faltam.length > 4 ? '…' : ''}).
          </div>
          <button className="btn pink sm block" style={{ marginTop: 8 }} onClick={completar}>
            ➕ Completar o todos contra todos{play.status === 'aberto' ? '' : ' (reabre o play)'}
          </button>
        </div>
      )}

      {play.status === 'aberto' && (
        <div className="card">
          <div className="row spread">
            <div className="section-title" style={{ margin: 0 }}>🏓 Mesas</div>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn ghost sm" disabled={play.mesas <= 1 || mesas.some((m) => m.emJogo && m.mesa === play.mesas)} onClick={() => salvarPlay({ ...play, mesas: play.mesas - 1 })} aria-label="Tirar uma mesa">−</button>
              <span className="small tabular">{plural(play.mesas, 'mesa')}</span>
              <button className="btn ghost sm" disabled={play.mesas >= 8} onClick={() => salvarPlay({ ...play, mesas: play.mesas + 1 })} aria-label="Abrir mais uma mesa">+</button>
            </div>
          </div>
          <div className="stack" style={{ marginTop: 12 }}>
            {mesas.map(({ mesa, partida: p, emJogo }) => (
              <div key={mesa + (p?.id ?? '')} className={`mesa surge${emJogo ? ' viva' : ''}`}>
                <div className="row spread mesa-topo">
                  <span className="mesa-nome">Mesa {mesa}</span>
                  {p && (emJogo && p.iniciada_em ? <AoVivo desde={p.iniciada_em} /> : <AguardandoInicio />)}
                </div>
                {p ? (
                  <>
                    <div className="duelo-caixas">
                      {([p.a, p.b] as const).map((id, i) => (
                        <div key={id} className="jogador-caixa">
                          <span className="nome-caixa ellipsis"><Nome id={id} /></span>
                          <span className="forca-caixa"><small>Força</small><b>{Math.round(forca.nota(id))}</b></span>
                          {i === 0 && <span className="vs-bolinha" aria-hidden="true">X</span>}
                        </div>
                      ))}
                    </div>
                    {emJogo ? (
                      <div className="row" style={{ gap: 8 }}>
                        <button className="btn pink grow" onClick={() => setLancando(p)}>🏁 Lançar placar</button>
                        <button className="btn ghost sm" onClick={() => voltarParaFila(p)} aria-label="Não começou: volta para a fila">↩️</button>
                      </div>
                    ) : (
                      <div className="row" style={{ gap: 8 }}>
                        <button className="btn teal grow" onClick={() => iniciar(p, mesa)}>▶️ Partida iniciada</button>
                        {partidas.some((x) => x.id !== p.id && !jogada(x) && !x.iniciada_em) && (
                          <button className="btn ghost sm" onClick={() => setTrocando({ partida: p, mesa })}>🔀 Trocar</button>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="tiny muted" style={{ marginTop: 6 }}>
                    {partidas.some((x) => !jogada(x)) ? 'Livre: quem falta jogar está em outra mesa.' : 'Livre: não falta ninguém.'}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="play-gestao">
            <span className="play-gestao-rotulo">Arrumar o play</span>
            <button className="btn ghost block" onClick={() => setEntraSai(true)}>🔁 Entra / sai (chegou ou foi embora)</button>
          </div>
          {partidas.length > 0 && partidas.every(jogada) && editavel && (
            <button className="btn purple block" style={{ marginTop: 12 }} onClick={finalizar}>🏁 Finalizar o play</button>
          )}
        </div>
      )}

      <PartidasDoPlay play={play} partidas={partidas} naMesa={naMesa} onCorrigir={setLancando} />

      <div className="card">
        <div className="row spread">
          <div className="section-title" style={{ margin: 0 }}>🏆 Ranking do dia</div>
          <button className="btn ghost sm" onClick={async () => onToast((await shareOrCopy(textoDoDia())) ? 'Resultado copiado 💬' : 'Não consegui copiar')}>💬 Enviar</button>
        </div>
        <table className="table tabular" style={{ marginTop: 8 }}>
          <thead>
            <tr><th>Jogador</th><th>V</th><th>D</th><th>Saldo</th><th>{un === 'sets' ? 'Sets' : 'Pts'}</th></tr>
          </thead>
          <tbody>
            {ranking.map((r, i) => (
              <tr key={r.id}>
                <td><span className="muted" style={{ marginRight: 6 }}>{['🥇', '🥈', '🥉'][i] ?? `${i + 1}º`}</span><Nome id={r.id} /></td>
                <td><strong>{r.v}</strong></td>
                <td>{r.d}</td>
                <td>{saldo(r) > 0 ? `+${saldo(r)}` : saldo(r)}</td>
                <td>{r.pro}–{r.contra}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="tiny muted" style={{ marginBottom: 0 }}>O dia é por vitórias; o saldo de {un} desempata.</p>
      </div>

      <div className="row" style={{ gap: 8 }}>
        {play.status === 'aberto' ? (
          !partidas.every(jogada) && <button className="btn ghost grow" onClick={finalizar}>🏁 Finalizar agora</button>
        ) : (
          <button className="btn ghost grow" onClick={() => salvarPlay({ ...play, status: 'aberto' })}>↩️ Reabrir</button>
        )}
        <button className="btn ghost grow" onClick={() => salvarPlay({ ...play, ranked: !play.ranked })}>
          {play.ranked ? '🎈 Tornar avulso' : '🏆 Valer para o mês'}
        </button>
        <button className="btn danger" onClick={() => setApagando(true)}>🗑</button>
      </div>

      {lancando && (
        <LancarPlacar
          play={play}
          partida={lancando}
          onClose={() => setLancando(null)}
          onSalvar={(sets) => {
            const { a, b } = placarDosSets(sets, play.melhor_de)
            salvarPartidas([{ ...lancando, sets, placar_a: a, placar_b: b, terminada_em: lancando.terminada_em ?? new Date().toISOString(), iniciada_em: lancando.iniciada_em ?? new Date().toISOString() }])
            setLancando(null)
            onToast(`${nome(a > b ? lancando.a : lancando.b)} venceu ${Math.max(a, b)}x${Math.min(a, b)} ✅`)
          }}
          onDesfazer={() => {
            if (!confirm(`Desfazer o placar de ${nome(lancando.a)} × ${nome(lancando.b)}? A partida volta para a fila.`)) return
            salvarPartidas([{ ...lancando, placar_a: null, placar_b: null, sets: null, mesa: null, iniciada_em: null, terminada_em: null }], { desfazer: true })
            setLancando(null)
            onToast('Placar desfeito: a partida voltou para a fila ↩️')
          }}
        />
      )}
      {trocando && (
        <TrocarPartida
          atual={trocando.partida}
          mesa={trocando.mesa}
          partidas={partidas}
          mesas={mesas}
          onClose={() => setTrocando(null)}
          onTrocar={(nova) => {
            // a escolhida fica marcada com a mesa (sem comecar); a de antes, se era escolha na mao, volta para a fila
            salvarPartidas([...(trocando.partida.mesa ? [{ ...trocando.partida, mesa: null }] : []), { ...nova, mesa: trocando.mesa }])
            setTrocando(null)
            onToast(`Mesa ${trocando.mesa}: ${nome(nova.a)} × ${nome(nova.b)} 🔀`)
          }}
        />
      )}
      {entraSai && <EntraSai play={play} partidas={partidas} onClose={() => setEntraSai(false)} onToast={onToast} />}
      {apagando && (
        <ApagarPlay
          play={play}
          jogadas={feitas.length}
          onClose={() => setApagando(false)}
          onApagar={() => {
            apagarPlay(play.id)
            onToast('Play apagado')
            onVoltar()
          }}
        />
      )}
    </>
  )
}

/**
 * O PLACAR SET POR SET: em cada set, quem venceu e com quantos pontos (11x0 ...
 * 11x9, ou o deuce digitado). O placar da partida (3x1) sai dos sets, e os
 * pontos de cada set entram na forca.
 */
function LancarPlacar({ play, partida, onClose, onSalvar, onDesfazer }: { play: Play; partida: Partida; onClose: () => void; onSalvar: (sets: [number, number][]) => void; onDesfazer: () => void }) {
  const { nome } = useStore()
  const [sets, setSets] = useState<[number, number][]>(partida.sets ?? [])
  const [quem, setQuem] = useState<'a' | 'b' | null>(null)
  const [deuce, setDeuce] = useState(false)
  const [vDeuce, setVDeuce] = useState(12)
  const [pDeuce, setPDeuce] = useState(10)
  const placar = placarDosSets(sets, play.melhor_de)
  const fechou = placar.completo
  const alvo = setsParaVencer(play.melhor_de)

  function anotar(v: number, p: number) {
    if (!quem) return
    setSets([...sets, quem === 'a' ? [v, p] : [p, v]])
    setQuem(null)
    setDeuce(false)
  }

  return (
    <Modal title={partida.placar_a !== null ? 'Corrigir placar' : play.melhor_de > 1 ? 'Placar set a set' : 'Placar'} onClose={onClose}>
      <div className="stack">
        <div className="duelo">
          <span className="lado ellipsis">{nome(partida.a)}</span>
          <span className="placar-grande">{placar.a}x{placar.b}</span>
          <span className="lado ellipsis">{nome(partida.b)}</span>
        </div>
        {sets.length > 0 && (
          <div className="stack" style={{ gap: 4 }}>
            {sets.map((st, i) => (
              <div key={i} className="row small">
                <span className="muted" style={{ width: 46 }}>Set {i + 1}</span>
                <strong className="grow tabular">{st[0]}x{st[1]} · {nome(st[0] > st[1] ? partida.a : partida.b)}</strong>
                {i === sets.length - 1 && <button className="btn ghost sm" onClick={() => setSets(sets.slice(0, -1))}>desfazer</button>}
              </div>
            ))}
          </div>
        )}

        {!fechou && (
          <>
            <div className="ask">Set {sets.length + 1}: quem venceu?</div>
            <div className="grid2">
              {(['a', 'b'] as const).map((l) => (
                <button key={l} className={`btn ${quem === l ? 'pink' : 'ghost'}`} onClick={() => { setQuem(l); setDeuce(false) }}>
                  {nome(partida[l])}
                </button>
              ))}
            </div>
            {quem && !deuce && (
              <>
                <div className="ask">Quantos pontos fez quem perdeu o set?</div>
                <div className="games-row">
                  {Array.from({ length: 10 }, (_, i) => (
                    <button key={i} className="game-btn" onClick={() => anotar(11, i)}>11x{i}</button>
                  ))}
                </div>
                <button className="btn ghost block" onClick={() => setDeuce(true)}>✏️ Placar personalizado (passou do 10x10)</button>
              </>
            )}
            {quem && deuce && (
              <div className="stack">
                <div className="grid2">
                  <div className="field">
                    <span>{nome(partida[quem])} (venceu)</span>
                    <Stepper value={vDeuce} min={11} max={60} onChange={(v) => { setVDeuce(v); if (v > 11) setPDeuce(v - 2) }} />
                  </div>
                  <div className="field">
                    <span>{nome(partida[quem === 'a' ? 'b' : 'a'])}</span>
                    <Stepper value={pDeuce} min={0} max={58} onChange={setPDeuce} />
                  </div>
                </div>
                <button className="btn pink block" disabled={!setValido(vDeuce, pDeuce)} onClick={() => anotar(vDeuce, pDeuce)}>
                  {setValido(vDeuce, pDeuce) ? `Set ${vDeuce}x${pDeuce}` : 'Não fecha: depois do 10x10 vai sempre a 2 (12x10, 13x11…)'}
                </button>
                <button className="btn ghost sm" onClick={() => setDeuce(false)}>← voltar aos placares</button>
              </div>
            )}
          </>
        )}

        {fechou ? (
          <button className="btn pink block" onClick={() => onSalvar(sets)}>
            ✅ Salvar {Math.max(placar.a, placar.b)}x{Math.min(placar.a, placar.b)} para {nome(placar.a > placar.b ? partida.a : partida.b)}
          </button>
        ) : (
          <p className="tiny muted" style={{ margin: 0 }}>
            {play.melhor_de > 1
              ? `Melhor de ${play.melhor_de}: a partida fecha quando alguém fizer ${alvo} sets. Os pontos de cada set entram na força.`
              : 'Melhor de 1: quem vence o set vence a partida. Os pontos entram na força.'}
          </p>
        )}
        {jogada(partida) && (
          <button className="btn ghost block" onClick={onDesfazer}>↩️ Desfazer este placar (a partida volta para a fila)</button>
        )}
      </div>
    </Modal>
  )
}

/**
 * ENTRA / SAI no meio do play (a festa nao comeca com todo mundo junto): quem
 * chega ganha os confrontos com todos que estao no play, no fim da fila (e,
 * como nao jogou ainda, a proxima mesa que vaga ja o chama); quem vai embora
 * sai da fila, e o que jogou continua valendo.
 */
function EntraSai({ play, partidas, onClose, onToast }: { play: Play; partidas: Partida[]; onClose: () => void; onToast: (m: string) => void }) {
  const { dados, salvarJogador, salvarPlay, salvarPartidas, apagarPartidas, nome } = useStore()
  const [novo, setNovo] = useState('')
  const fora = dados.jogadores.filter((j) => j.ativo && !play.jogador_ids.includes(j.id)).sort((a, b) => nome(a.id).localeCompare(nome(b.id)))
  const dentro = [...play.jogador_ids].sort((a, b) => nome(a).localeCompare(nome(b)))

  function entrar(id: string, quem: string) {
    const ids = [...play.jogador_ids, id]
    const novas = completarRodizio(play.id, ids, partidas)
    salvarPlay({ ...play, jogador_ids: ids })
    salvarPartidas(novas)
    onToast(`${quem} entrou: ${plural(novas.length, 'partida nova', 'partidas novas')} na fila 🏓`)
    onClose()
  }
  function cadastrarEEntrar() {
    const n = novo.trim()
    if (!n) return
    const j = { id: uid(), nome: n, apelido: null, forca_inicial: null, ativo: true, created_at: new Date().toISOString() }
    salvarJogador(j)
    entrar(j.id, n)
  }
  function sair(id: string) {
    const dele = partidas.filter((p) => !jogada(p) && (p.a === id || p.b === id))
    if (dele.some((p) => p.iniciada_em)) return onToast(`${nome(id)} está na mesa agora: lance o placar ou volte a partida para a fila`)
    if (!confirm(`${nome(id)} foi embora? ${dele.length ? `${plural(dele.length, 'partida que faltava sai', 'partidas que faltavam saem')} da fila.` : ''}O que já jogou continua valendo.`)) return
    apagarPartidas(dele.map((p) => p.id))
    salvarPlay({ ...play, jogador_ids: play.jogador_ids.filter((x) => x !== id) })
    onToast(`${nome(id)} saiu do play 👋`)
    onClose()
  }

  return (
    <Modal title="🔁 Entra / sai" onClose={onClose}>
      <div className="stack">
        <div>
          <div className="ask" style={{ marginTop: 0 }}>Chegou alguém?</div>
          <div className="row" style={{ gap: 8 }}>
            <input
              className="input grow" placeholder="Nome de quem chegou" value={novo} enterKeyHint="done"
              onChange={(e) => setNovo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && cadastrarEEntrar()}
            />
            <button className="btn pink" disabled={!novo.trim()} onClick={cadastrarEEntrar}>Entrar</button>
          </div>
          {fora.length > 0 && (
            <>
              <div className="tiny muted" style={{ margin: '10px 0 6px' }}>ou toque em quem já tem cadastro:</div>
              <div className="row wrap" style={{ gap: 6 }}>
                {fora.map((j) => (
                  <button key={j.id} type="button" className="chip" onClick={() => entrar(j.id, nome(j.id))}>➕ {nome(j.id)}</button>
                ))}
              </div>
            </>
          )}
        </div>
        <div>
          <div className="ask">Alguém foi embora?</div>
          <div className="row wrap" style={{ gap: 6 }}>
            {dentro.map((id) => (
              <button key={id} type="button" className="chip" onClick={() => sair(id)}>👋 {nome(id)}</button>
            ))}
          </div>
        </div>
        <p className="tiny muted" style={{ margin: 0 }}>
          Quem entra enfrenta todos que estão no play, no fim da fila. Quem sai perde só as partidas que ainda não jogou.
        </p>
      </div>
    </Modal>
  )
}

/**
 * TROCAR A PARTIDA DA MESA (dono, 11/12): antes do "Partida iniciada", escolher outra da fila para adiantar. A
 * lista vem na ordem em que a mesa ia chamar, com busca pelo nome; quem esta jogando em outra mesa trava a
 * partida, e quem acabou de jogar ganha o aviso de que jogaria duas seguidas.
 */
function TrocarPartida({ atual, mesa, partidas, mesas, onClose, onTrocar }: {
  atual: Partida
  mesa: number
  partidas: Partida[]
  mesas: ReturnType<typeof mesasAgora>
  onClose: () => void
  onTrocar: (p: Partida) => void
}) {
  const { dados, nome } = useStore()
  const [busca, setBusca] = useState('')
  const naMesa = new Set(mesas.flatMap((m) => (m.partida ? [m.partida.id] : [])))
  const jogandoNa = new Map(mesas.flatMap((m) => (m.emJogo && m.partida ? [[m.partida.a, m.mesa], [m.partida.b, m.mesa]] as const : [])))
  const descanso = descansoDe(partidas)
  const opcoes = [
    ...mesas.filter((m) => !m.emJogo && m.partida && m.partida.id !== atual.id).map((m) => ({ p: m.partida as Partida, onde: `M${m.mesa}` })),
    ...filaPrevista(partidas, naMesa).map((p, i) => ({ p, onde: `${i + 1}ª` })),
  ]
  const termo = normalizar(busca)
  const bate = (id: string) => [nome(id), dados.jogadores.find((j) => j.id === id)?.nome ?? ''].some((n) => normalizar(n).includes(termo))
  const visiveis = termo ? opcoes.filter(({ p }) => bate(p.a) || bate(p.b)) : opcoes

  return (
    <Modal title={`🔀 Trocar a partida da Mesa ${mesa}`} onClose={onClose}>
      <p className="tiny muted" style={{ marginTop: 0 }}>
        Sai {nome(atual.a)} × {nome(atual.b)}, que volta para a fila. Toque na partida que entra no lugar.
      </p>
      <CampoDeBusca valor={busca} onMudar={setBusca} placeholder="Procurar pelo nome" />
      {visiveis.length === 0 ? (
        <Empty>Nenhuma partida da fila com esse nome.</Empty>
      ) : (
        <div className="stack" style={{ marginTop: 10 }}>
          {visiveis.map(({ p, onde }) => {
            const presos = [p.a, p.b].filter((id) => jogandoNa.has(id))
            const seguidas = [p.a, p.b].filter((id) => !jogandoNa.has(id) && descanso.get(id) === 0)
            return (
              <button key={p.id} type="button" className="duo-row" disabled={presos.length > 0} onClick={() => onTrocar(p)}>
                <span className="fila-pos tabular">{onde}</span>
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="fila-nomes">
                    <span>{nome(p.a)}</span> <span className="muted">×</span> <span>{nome(p.b)}</span>
                  </span>
                  {presos.length > 0 ? (
                    <span className="tiny troca-aviso">⏳ {presos.map((id) => `${nome(id)} está jogando na Mesa ${jogandoNa.get(id)}`).join(', ')}</span>
                  ) : seguidas.length > 0 && (
                    <span className="tiny troca-aviso">⚠️ {seguidas.map(nome).join(' e ')} acab{seguidas.length > 1 ? 'aram' : 'ou'} de jogar: jogaria{seguidas.length > 1 ? 'm' : ''} duas seguidas</span>
                  )}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </Modal>
  )
}

function ApagarPlay({ play, jogadas, onClose, onApagar }: { play: Play; jogadas: number; onClose: () => void; onApagar: () => void }) {
  const [texto, setTexto] = useState('')
  return (
    <Modal title="Apagar este play?" onClose={onClose}>
      <div className="banner err" style={{ marginTop: 0 }}>
        <strong>{play.titulo}</strong> — {dataCurta(play.data)}
        <br />
        Isso apaga {plural(jogadas, 'partida já jogada', 'partidas já jogadas')} (sai do ranking e da força) e não tem como desfazer.
      </div>
      <label className="field">
        <span>Escreva APAGAR para confirmar</span>
        <input className="input" value={texto} onChange={(e) => setTexto(e.target.value.toUpperCase())} />
      </label>
      <button className="btn danger block" style={{ marginTop: 10 }} disabled={texto !== 'APAGAR'} onClick={onApagar}>🗑 Apagar</button>
    </Modal>
  )
}
