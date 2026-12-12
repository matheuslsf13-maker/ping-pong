import { test } from 'node:test'
import assert from 'node:assert/strict'
import { montarPartidas, proximaPartida, rodadasDoRodizio, maxRodadas } from '../src/lib/rodizio'
import { opcoesDePlacar, placarValido, vencedor } from '../src/lib/placar'
import { estatisticas, pontosDoMes, rankingDoDia, rankingDoMes } from '../src/lib/ranking'
import { calcularForca, historicoDeForca } from '../src/lib/forca'
import { cronometro, formatarMinutos, previsaoDaNoite } from '../src/lib/previsao'
import type { Dados, Partida, Play } from '../src/lib/tipos'

/* --------------------------------------------------------------- rodizio */

test('rodizio: cada um enfrenta cada um exatamente uma vez', () => {
  for (const n of [2, 3, 4, 5, 6, 7, 8, 9]) {
    const ids = Array.from({ length: n }, (_, i) => `j${i}`)
    const rodadas = rodadasDoRodizio(ids)
    const vistos = new Set<string>()
    for (const r of rodadas) {
      const naRodada = new Set<string>()
      for (const [a, b] of r) {
        const k = [a, b].sort().join('|')
        assert.ok(!vistos.has(k), `repetiu ${k}`)
        vistos.add(k)
        // ninguem joga duas vezes na mesma rodada
        assert.ok(!naRodada.has(a) && !naRodada.has(b))
        naRodada.add(a)
        naRodada.add(b)
      }
    }
    assert.equal(vistos.size, (n * (n - 1)) / 2)
    assert.equal(rodadas.length, maxRodadas(n))
  }
})

test('menos rodadas: todos jogam o mesmo numero (com numero par de jogadores)', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f']
  const ps = montarPartidas('p', ids, 3)
  assert.equal(ps.length, 9)
  for (const id of ids) assert.equal(ps.filter((x) => x.a === id || x.b === id).length, 3)
  assert.deepEqual(ps.map((x) => x.ordem), ps.map((_, i) => i + 1))
})

test('proxima partida: so com os dois livres, e quem esta parado ha mais tempo primeiro', () => {
  const ps: Partida[] = montarPartidas('p', ['a', 'b', 'c', 'd'], 3)
  // a x ? esta na mesa: nenhuma partida com 'a' pode sair
  const ocupados = new Set(['a', 'b'])
  const p = proximaPartida(ps, ocupados, new Map())
  assert.ok(p && !['a', 'b'].includes(p.a) && !['a', 'b'].includes(p.b))
  // c acabou de jogar (descanso 0); d e b estao parados ha mais tempo
  const descanso = new Map([['c', 0], ['d', 5], ['b', 5], ['a', 5]])
  const q = proximaPartida(ps, new Set(), descanso)
  assert.ok(q && q.a !== 'c' && q.b !== 'c')
})

/* ---------------------------------------------------------------- placar */

test('placar em sets: melhor de 3 termina em 2', () => {
  assert.ok(placarValido(2, 0, 3, 11))
  assert.ok(placarValido(1, 2, 3, 11))
  assert.ok(!placarValido(2, 2, 3, 11))
  assert.ok(!placarValido(3, 1, 3, 11))
  assert.ok(!placarValido(1, 0, 3, 11))
  assert.deepEqual(opcoesDePlacar(5, 11), [[3, 0], [3, 1], [3, 2]])
})

test('placar em pontos (partida unica): ate 11, com 2 de vantagem', () => {
  assert.ok(placarValido(11, 9, 1, 11))
  assert.ok(placarValido(12, 10, 1, 11))
  assert.ok(placarValido(3, 11, 1, 11))
  assert.ok(!placarValido(11, 10, 1, 11))
  assert.ok(!placarValido(13, 10, 1, 11))
  assert.ok(!placarValido(10, 8, 1, 11))
  assert.equal(opcoesDePlacar(1, 11)[0].join('x'), '11x0')
  assert.equal(opcoesDePlacar(1, 11).at(-1)?.join('x'), '12x10')
  assert.equal(vencedor({ a: 'x', b: 'y', placar_a: 1, placar_b: 3 } as Partida), 'y')
})

/* --------------------------------------------------------------- ranking */

function play(id: string, data: string, ids: string[], extra: Partial<Play> = {}): Play {
  return {
    id, data, titulo: id, mesas: 1, melhor_de: 3, pontos_set: 11, jogador_ids: ids,
    status: 'finalizado', ranked: true, created_at: `${data}T20:00:00Z`, ...extra,
  }
}
let n = 0
function partida(play_id: string, a: string, b: string, pa: number, pb: number): Partida {
  n++
  return { id: `m${n}`, play_id, ordem: n, rodada: 1, a, b, placar_a: pa, placar_b: pb, mesa: 1, iniciada_em: null, terminada_em: null }
}
const jogadores = (ids: string[]) => ids.map((id) => ({ id, nome: id, apelido: null, forca_inicial: null, ativo: true, created_at: '' }))

test('pontos do mes: sets do vencedor menos os do perdedor (minimo 1); quem perde nao pontua', () => {
  const p = play('p1', '2026-10-12', ['a', 'b'])
  assert.deepEqual(pontosDoMes(partida('p1', 'a', 'b', 2, 0), p), { a: 2, b: 0 })
  assert.deepEqual(pontosDoMes(partida('p1', 'a', 'b', 2, 1), p), { a: 1, b: 0 })
  // partida unica: a vitoria vale 1
  assert.deepEqual(pontosDoMes(partida('p1', 'a', 'b', 11, 7), { ...p, melhor_de: 1 }), { a: 1, b: 0 })
})

test('ranking do dia por vitorias; o do mes por pontos e so dos plays que valem', () => {
  const d: Dados = { jogadores: jogadores(['a', 'b', 'c']), plays: [], partidas: [] }
  d.plays.push(play('p1', '2026-10-12', ['a', 'b', 'c']))
  d.partidas.push(partida('p1', 'a', 'b', 2, 1), partida('p1', 'a', 'c', 2, 1), partida('p1', 'b', 'c', 2, 0))
  d.plays.push(play('p2', '2026-10-13', ['a', 'b', 'c'], { ranked: false }))
  d.partidas.push(partida('p2', 'c', 'a', 2, 0))
  const dia = rankingDoDia(d, 'p1')
  assert.deepEqual(dia.map((x) => x.id), ['a', 'b', 'c'])
  const mes = rankingDoMes(d, '2026-10')
  assert.equal(mes.find((x) => x.id === 'c')?.pontos, 0)
  assert.equal(mes.find((x) => x.id === 'b')?.pontos, 2)
  const e = estatisticas(d.partidas.filter((m) => m.play_id === 'p1'))
  assert.equal(e.get('a')?.v, 2)
  assert.equal(e.get('a')?.pro, 4)
})

/* ----------------------------------------------------------------- forca */

test('forca: vencer sobe, perder desce, a soma fica no meio', () => {
  const d: Dados = { jogadores: jogadores(['a', 'b']), plays: [play('p1', '2026-10-12', ['a', 'b'])], partidas: [] }
  d.partidas.push(partida('p1', 'a', 'b', 2, 0))
  const f = calcularForca(d)
  assert.ok(f.nota('a') > 1500 && f.nota('b') < 1500)
  assert.ok(Math.abs(f.nota('a') + f.nota('b') - 3000) < 1e-6)
})

test('forca: quem falta perde a partir da 2a falta; avulso nao conta, mas quem vem zera', () => {
  const d: Dados = { jogadores: jogadores(['x', 'a', 'b']), plays: [], partidas: [] }
  d.plays.push(play('p1', '2026-10-01', ['x', 'a']))
  d.partidas.push(partida('p1', 'x', 'a', 2, 0))
  const depois = calcularForca(d).nota('x')
  d.plays.push(play('p2', '2026-10-02', ['a', 'b']))
  d.partidas.push(partida('p2', 'a', 'b', 2, 1))
  assert.equal(calcularForca(d).nota('x'), depois, '1a falta nao tira nada')
  d.plays.push(play('p3', '2026-10-03', ['a', 'b'], { ranked: false }))
  d.partidas.push(partida('p3', 'a', 'b', 2, 1))
  assert.equal(calcularForca(d).queda.get('x')?.faltas, 1, 'avulso nao conta como falta')
  d.plays.push(play('p4', '2026-10-04', ['a', 'b']))
  d.partidas.push(partida('p4', 'a', 'b', 2, 1))
  const f = calcularForca(d)
  assert.equal(f.queda.get('x')?.faltas, 2)
  assert.ok(f.nota('x') < depois)
  const h = historicoDeForca(d, 'x')
  assert.deepEqual(h.map((p) => p.jogou), [false, true, false])
})

/* ------------------------------------------------------ placar por set */
import { desempenho, placarDosSets, setValido } from '../src/lib/placar'

test('set: ate 11 com 2 de vantagem; no deuce, exatamente 2', () => {
  assert.ok(setValido(11, 0) && setValido(9, 11) && setValido(12, 10) && setValido(15, 13))
  assert.ok(!setValido(11, 10) && !setValido(10, 8) && !setValido(13, 10) && !setValido(11, 11))
})

test('o placar final sai dos sets, e so fecha quando alguem chega nos sets da partida', () => {
  assert.deepEqual(placarDosSets([[11, 1], [11, 0], [9, 11], [11, 2]], 5), { a: 3, b: 1, completo: true })
  assert.deepEqual(placarDosSets([[11, 1], [11, 0]], 5), { a: 2, b: 0, completo: false })
  assert.equal(placarDosSets([[11, 1], [11, 0], [11, 2], [11, 3]], 5).completo, false, 'set a mais depois de fechar')
  // melhor de 1: o placar e o do set, em pontos
  assert.deepEqual(placarDosSets([[9, 11]], 1), { a: 9, b: 11, completo: true })
  assert.deepEqual(placarDosSets([], 1), { a: 0, b: 0, completo: false })
})

test('desempenho: 3x0 apertado vale menos que 3x0 atropelando, e mais que 3x2', () => {
  const p = (sets: [number, number][]) =>
    ({ a: 'x', b: 'y', placar_a: placarDosSets(sets, 5).a, placar_b: placarDosSets(sets, 5).b, sets }) as unknown as Partida
  const atropelo = desempenho(p([[11, 1], [11, 0], [11, 2]]))
  const apertado = desempenho(p([[11, 9], [12, 10], [11, 9]]))
  const cinco = desempenho(p([[11, 9], [9, 11], [11, 9], [9, 11], [11, 9]]))
  assert.ok(atropelo > apertado && apertado > cinco && cinco > 0.5)
  // sem o detalhe dos sets (partida antiga), so a fatia de sets
  assert.equal(desempenho({ placar_a: 3, placar_b: 1 } as Partida), 0.75)
})

/* ------------------------------------------- completar o todos contra todos */
import { completarRodizio, confrontosQueFaltam } from '../src/lib/rodizio'

test('completar: cria so os confrontos que faltam, continuando a fila', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f']
  const feitas = montarPartidas('p', ids, 3) // 9 de 15
  assert.equal(confrontosQueFaltam(ids, feitas).length, 6)
  const novas = completarRodizio('p', ids, feitas)
  assert.equal(novas.length, 6)
  const todas = [...feitas, ...novas]
  assert.equal(confrontosQueFaltam(ids, todas).length, 0)
  assert.deepEqual(novas.map((x) => x.ordem), [10, 11, 12, 13, 14, 15])
  assert.ok(novas.every((x) => x.rodada >= 4))
})

import { aplicar, recusadas } from '../src/data/banco'
import historico from '../src/historico.json'

test('varios celulares: placar lancado nao some nem e trocado por outro celular atrasado', () => {
  const d = historico as Dados
  const p = d.partidas[0]
  const fila: Partida = { ...p, id: 'nova', placar_a: null, placar_b: null, sets: null, mesa: null, iniciada_em: null, terminada_em: null }
  const comNova = aplicar(d, { tipo: 'partidas', partidas: [fila] })
  // celular A lanca 2x0
  const lancadaA: Partida = { ...fila, placar_a: 2, placar_b: 0, sets: [[11, 3], [11, 4]], terminada_em: '2026-12-08T22:00:00Z' }
  const depoisA = aplicar(comNova, { tipo: 'partidas', partidas: [lancadaA] })
  // celular B, sem ter visto, lanca 2x1 para a mesma partida: fica o de A e B e avisado
  const lancadaB: Partida = { ...fila, placar_a: 1, placar_b: 2, terminada_em: '2026-12-08T22:01:00Z' }
  assert.deepEqual(recusadas(depoisA, { tipo: 'partidas', partidas: [lancadaB] }).map((x) => x.id), ['nova'])
  assert.equal(aplicar(depoisA, { tipo: 'partidas', partidas: [lancadaB] }).partidas.find((x) => x.id === 'nova')?.placar_a, 2)
  // celular atrasado aperta "Partida iniciada" ou "volta para a fila": o placar fica
  const atrasada = aplicar(depoisA, { tipo: 'partidas', partidas: [{ ...fila, mesa: 1, iniciada_em: '2026-12-08T21:50:00Z' }] })
  assert.equal(atrasada.partidas.find((x) => x.id === 'nova')?.placar_a, 2)
  // finalizar num celular atrasado nao apaga a partida jogada
  assert.ok(aplicar(depoisA, { tipo: 'apagarPartidas', ids: ['nova'] }).partidas.some((x) => x.id === 'nova'))
  // corrigir (mesmo fim) passa
  const corrigida = aplicar(depoisA, { tipo: 'partidas', partidas: [{ ...lancadaA, placar_a: 2, placar_b: 1, sets: [[11, 3], [8, 11], [11, 9]] }] })
  assert.equal(corrigida.partidas.find((x) => x.id === 'nova')?.placar_b, 1)
  assert.equal(recusadas(depoisA, { tipo: 'partidas', partidas: [lancadaA] }).length, 0)
  // desfazer tira o placar e a partida volta para a fila
  const desfeita = aplicar(depoisA, { tipo: 'partidas', partidas: [fila], desfazer: true })
  assert.equal(desfeita.partidas.find((x) => x.id === 'nova')?.placar_a, null)
})

test('historico de 11/10: os 6 jogaram 5 partidas e a forca continua dali', () => {
  const f = calcularForca(historico as Dados)
  assert.equal(f.jogos.size, 6)
  assert.ok([...f.jogos.values()].every((n) => n === 5))
})

/* --------------------------------------------------------------- previsao da noite */

test('previsao: comeca no calibrado, conta metade da partida na mesa e anda para o ritmo medido', () => {
  const play = { melhor_de: 3, mesas: 1, jogador_ids: ['a', 'b', 'c', 'd'] }
  const p = (i: number, ini: string | null, fim: string | null, placar = !!fim): Partida => ({
    id: `p${i}`, play_id: 'x', ordem: i, rodada: 1, a: 'a', b: 'b', mesa: ini ? 1 : null,
    placar_a: placar ? 2 : null, placar_b: placar ? 0 : null, sets: null, iniciada_em: ini, terminada_em: fim,
  })
  // 6 na fila, nada jogado: 6 x 14 min (melhor de 3) numa mesa
  const zero = previsaoDaNoite(play, [0, 1, 2, 3, 4, 5].map((i) => p(i, null, null)))
  assert.equal(zero.minutos, 84)
  assert.equal(zero.inicio, null)
  // uma na mesa: conta metade dela
  const umaNaMesa = previsaoDaNoite(play, [p(0, '2026-12-08T20:00:00Z', null), ...[1, 2, 3, 4, 5].map((i) => p(i, null, null))])
  assert.equal(umaNaMesa.jogando, 1)
  assert.equal(umaNaMesa.minutos, 77)
  // duas jogadas de 24 min: (24+24+4x14)/6 = 17,3 min por partida para as 4 que faltam
  const medida = previsaoDaNoite(play, [
    p(0, '2026-12-08T20:00:00Z', '2026-12-08T20:24:00Z'),
    p(1, '2026-12-08T20:24:00Z', '2026-12-08T20:48:00Z'),
    ...[2, 3, 4, 5].map((i) => p(i, null, null)),
  ])
  assert.equal(medida.jogadas, 2)
  assert.equal(medida.medidas, 2)
  assert.equal(medida.minutos, 69)
  assert.equal(medida.inicio, '2026-12-08T20:00:00Z')
  // placar lancado 2 horas depois nao conta como ritmo
  const atrasado = previsaoDaNoite(play, [p(0, '2026-12-08T20:00:00Z', '2026-12-08T22:00:00Z'), p(1, null, null)])
  assert.equal(atrasado.medidas, 0)
  assert.equal(formatarMinutos(69), '1h09')
  assert.equal(cronometro('2026-12-08T20:00:00Z', Date.parse('2026-12-08T21:00:02Z')), '1:00:02')
})

/* ------------------------------------------------- lista completa e grafico */
import { filaPrevista, mesasAgora } from '../src/lib/rodizio'
import { forcaNasPartidas } from '../src/lib/forca'

test('fila prevista: com uma mesa, e exatamente a ordem em que a mesa vai chamar', () => {
  for (const nJog of [4, 5, 6, 7, 9]) {
    const ids = Array.from({ length: nJog }, (_, i) => `j${i}`)
    let ps = montarPartidas('p', ids, maxRodadas(nJog))
    let relogio = 0
    // a mesa sugere, "Partida iniciada", placar; a cada passo a fila prevista tem de comecar pela proxima de verdade
    for (;;) {
      const [mesa] = mesasAgora(ps, 1)
      if (!mesa.partida) break
      const fila = filaPrevista(ps, new Set([mesa.partida.id]))
      // a lista completa: jogadas + a da mesa + a fila = todas, sem repetir nenhuma
      const jogadas = ps.filter((p) => p.placar_a !== null).map((p) => p.id)
      const todas = new Set([...jogadas, mesa.partida.id, ...fila.map((p) => p.id)])
      assert.equal(todas.size, ps.length)
      assert.equal(jogadas.length + 1 + fila.length, ps.length)
      const fim = new Date(Date.UTC(2026, 11, 11, 20, 0, ++relogio)).toISOString()
      ps = ps.map((p) => (p.id === mesa.partida!.id ? { ...p, placar_a: 2, placar_b: 0, mesa: 1, iniciada_em: fim, terminada_em: fim } : p))
      const [depois] = mesasAgora(ps, 1)
      if (depois.partida) assert.equal(depois.partida.id, fila[0].id, `${nJog} jogadores: a fila prevista furou`)
    }
    assert.ok(ps.every((p) => p.placar_a !== null))
  }
})

test('grafico partida a partida: cada partida um ponto, e o que elas mexeram soma o que a forca andou', () => {
  const d: Dados = { jogadores: jogadores(['a', 'b', 'c']), plays: [play('g1', '2026-12-11', ['a', 'b', 'c'])], partidas: [] }
  const t = (i: number) => `2026-12-11T20:0${i}:00Z`
  d.partidas.push({ ...partida('g1', 'a', 'b', 2, 0), terminada_em: t(1) }, { ...partida('g1', 'a', 'c', 1, 2), terminada_em: t(2) }, { ...partida('g1', 'b', 'c', 2, 1), terminada_em: t(3) })
  const h = historicoDeForca(d, 'a')
  assert.equal(h.length, 3, 'ponto de partida + 2 partidas')
  assert.ok(h.slice(1).every((p) => p.partida && p.jogou))
  const mexeu = forcaNasPartidas(h)
  assert.equal(mexeu.size, 2)
  assert.equal([...mexeu.values()].reduce((s, v) => s + v, 0), h[h.length - 1].nota - h[0].nota)
  assert.ok((mexeu.get(d.partidas[0].id) as number) > 0 && (mexeu.get(d.partidas[1].id) as number) < 0)
})

test('trocar partida: a escolhida na mao fica na mesa ate comecar; com alguem dela jogando, nao vale', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f']
  const ps = montarPartidas('p', ids, maxRodadas(6))
  const [m1] = mesasAgora(ps, 1)
  const outra = ps.find((p) => p.id !== m1.partida!.id)!
  // trocar = a outra ganha a mesa, sem iniciada_em
  const trocadas = ps.map((p) => (p.id === outra.id ? { ...p, mesa: 1 } : p))
  const [depois] = mesasAgora(trocadas, 1)
  assert.equal(depois.partida!.id, outra.id)
  assert.equal(depois.emJogo, false)
  // a de antes volta para a fila, e a escolhida nao aparece nela
  const fila = filaPrevista(trocadas, new Set([outra.id]))
  assert.ok(fila.some((p) => p.id === m1.partida!.id))
  assert.ok(!fila.some((p) => p.id === outra.id))
  // duas mesas: a escolha da mesa 2 com alguem jogando na mesa 1 e ignorada (a mesa 2 sugere outra)
  const jogando = ps[0]
  const presa = ps.find((p) => p.id !== jogando.id && [p.a, p.b].some((id) => id === jogando.a || id === jogando.b))!
  const duas = ps.map((p) => (p.id === jogando.id ? { ...p, mesa: 1, iniciada_em: '2026-12-11T20:00:00Z' } : p.id === presa.id ? { ...p, mesa: 2 } : p))
  const [, mesa2] = mesasAgora(duas, 2)
  assert.notEqual(mesa2.partida?.id, presa.id)
})
