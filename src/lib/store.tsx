import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { aplicar, gravarDados, lerDados, type Escrita } from '../data/banco'
import type { Dados, Jogador, Partida, Play } from './tipos'

type Store = {
  dados: Dados
  /** O navegador nao deixou guardar: o que for lancado some ao fechar. */
  naoGuarda: boolean
  salvarJogador: (j: Jogador) => void
  salvarPlay: (p: Play) => void
  apagarPlay: (id: string) => void
  salvarPartidas: (ps: Partida[]) => void
  apagarPartidas: (ids: string[]) => void
  /** Troca tudo pelo que veio do arquivo da copia. */
  trocarTudo: (d: Dados) => void
  nome: (id: string) => string
}

const Ctx = createContext<Store | null>(null)

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore fora do StoreProvider')
  return s
}

/** Os dados moram neste aparelho: cada escrita muda a tela e o localStorage juntos. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [dados, setDados] = useState<Dados>(lerDados)
  const [naoGuarda, setNaoGuarda] = useState(false)
  // duas escritas seguidas (play + partidas) encadeiam pelo ref, sem esperar o render
  const atual = useRef(dados)

  const guardar = useCallback((d: Dados) => {
    atual.current = d
    setDados(d)
    setNaoGuarda(!gravarDados(d))
  }, [])
  const escrever = useCallback((e: Escrita) => guardar(aplicar(atual.current, e)), [guardar])

  const nomes = useMemo(() => new Map(dados.jogadores.map((j) => [j.id, j.apelido?.trim() || j.nome])), [dados.jogadores])

  const valor: Store = {
    dados,
    naoGuarda,
    salvarJogador: (jogador) => escrever({ tipo: 'jogador', jogador }),
    salvarPlay: (play) => escrever({ tipo: 'play', play }),
    apagarPlay: (playId) => escrever({ tipo: 'apagarPlay', playId }),
    salvarPartidas: (partidas) => partidas.length > 0 && escrever({ tipo: 'partidas', partidas }),
    apagarPartidas: (ids) => ids.length > 0 && escrever({ tipo: 'apagarPartidas', ids }),
    trocarTudo: guardar,
    nome: (id) => nomes.get(id) ?? '?',
  }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}
