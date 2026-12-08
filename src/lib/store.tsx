import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { aplicar, gravarDados, lerDados, recusadas, type Escrita } from '../data/banco'
import historico from '../historico.json'
import type { Dados, Jogador, Partida, Play } from './tipos'

/** online = todo celular ve o mesmo; sem-internet = guarda aqui e envia quando voltar; local = npm run dev, sem servidor. */
export type Conexao = 'online' | 'sem-internet' | 'local'

type Store = {
  dados: Dados
  conexao: Conexao
  /** Mudancas feitas aqui que o servidor ainda nao recebeu. */
  pendentes: number
  /** Recado para o toast (placar que outro celular lancou antes). */
  aviso: string | null
  limparAviso: () => void
  salvarJogador: (j: Jogador) => void
  salvarPlay: (p: Play) => void
  apagarPlay: (id: string) => void
  salvarPartidas: (ps: Partida[], opcoes?: { desfazer?: boolean }) => void
  apagarPartidas: (ids: string[]) => void
  nome: (id: string) => string
}

type Servidor = { dados: Dados; etag: string | null }

const Ctx = createContext<Store | null>(null)

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore fora do StoreProvider')
  return s
}

const LOCAL = import.meta.env.DEV
const API = `${import.meta.env.BASE_URL}api/dados`
const CHAVE_SERVIDOR = 'ping-pong:servidor'
const CHAVE_PENDENTES = 'ping-pong:pendentes'
const A_CADA_MS = 5000

function ler<T>(chave: string, padrao: T): T {
  try {
    const raw = localStorage.getItem(chave)
    return raw ? (JSON.parse(raw) as T) : padrao
  } catch {
    return padrao
  }
}
function guardar(chave: string, valor: unknown) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor))
  } catch {
    /* sem espaco ou modo anonimo: segue so na memoria */
  }
}

/**
 * Todos anotam pelo link (dono, 08/12/2026). A tela mostra o arquivo do servidor
 * com as mudancas daqui ainda nao enviadas por cima. Cada mudanca entra na fila
 * (guardada no aparelho: falta de sinal nao perde placar) e vai ao servidor com a
 * etiqueta do arquivo em que se baseou; se outro celular gravou no meio, o servidor
 * devolve o arquivo novo e a fila e refeita por cima dele. Pergunta ao servidor a
 * cada 5 s com a tela aberta, e na hora em que o app volta para a frente.
 */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [servidor, setServidor] = useState<Servidor>(() => ler(CHAVE_SERVIDOR, { dados: historico as Dados, etag: null }))
  const [fila, setFila] = useState<Escrita[]>(() => ler(CHAVE_PENDENTES, []))
  const [conexao, setConexao] = useState<Conexao>(LOCAL ? 'local' : 'online')
  const [local, setLocal] = useState<Dados>(lerDados)
  const [aviso, setAviso] = useState<string | null>(null)
  // as funcoes de rede leem sempre o estado de agora, sem esperar o render
  const ref = useRef({ servidor, fila, enviando: false })

  const mudarServidor = useCallback((s: Servidor) => {
    ref.current.servidor = s
    setServidor(s)
    guardar(CHAVE_SERVIDOR, s)
  }, [])
  const mudarFila = useCallback((f: Escrita[]) => {
    ref.current.fila = f
    setFila(f)
    guardar(CHAVE_PENDENTES, f)
  }, [])

  const enviar = useCallback(async () => {
    const r = ref.current
    if (LOCAL || r.enviando || r.fila.length === 0) return
    r.enviando = true
    try {
      for (let tentativa = 0; tentativa < 5 && r.fila.length > 0; tentativa++) {
        const base = r.servidor
        const enviadas = r.fila
        const fora: Partida[] = []
        let novo = base.dados
        for (const e of enviadas) {
          fora.push(...recusadas(novo, e))
          novo = aplicar(novo, e)
        }
        const resp = await fetch(API, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', ...(base.etag ? { 'If-Match': base.etag } : {}) },
          body: JSON.stringify(novo),
        })
        if (resp.status === 412) {
          // outro celular gravou no meio: refaz a fila por cima do que ele gravou
          const atual = (await resp.json()) as { dados: Dados | null; etag: string | null }
          mudarServidor({ dados: atual.dados ?? (historico as Dados), etag: atual.etag })
          continue
        }
        if (!resp.ok) {
          if (resp.status >= 500) throw new Error(String(resp.status)) // servidor fora: tenta de novo depois
          // o servidor recusou o arquivo: tentar de novo daria o mesmo erro
          mudarFila(r.fila.slice(enviadas.length))
          setAviso('Não consegui salvar a última mudança. Confira e tente de novo.')
          return
        }
        const { etag } = (await resp.json()) as { etag: string }
        mudarServidor({ dados: novo, etag })
        mudarFila(r.fila.slice(enviadas.length))
        setConexao('online')
        if (fora.length > 0) setAviso(`${fora.length === 1 ? 'Essa partida já tinha placar' : `${fora.length} partidas já tinham placar`}, lançado em outro celular. Ficou o de lá ✋`)
      }
    } catch {
      setConexao('sem-internet')
    } finally {
      r.enviando = false
    }
  }, [mudarFila, mudarServidor])

  const atualizar = useCallback(async () => {
    if (LOCAL) return
    try {
      const etag = ref.current.servidor.etag
      const resp = await fetch(API, { headers: etag ? { 'If-None-Match': etag } : {}, cache: 'no-store' })
      if (resp.status === 200) mudarServidor({ dados: (await resp.json()) as Dados, etag: resp.headers.get('etag') })
      else if (resp.status === 404) {
        // banco ainda vazio: o historico que veio no app e o ponto de partida
        if (etag) mudarServidor({ dados: historico as Dados, etag: null })
      } else if (resp.status !== 304) throw new Error(String(resp.status))
      setConexao('online')
      await enviar()
    } catch {
      setConexao('sem-internet')
    }
  }, [enviar, mudarServidor])

  useEffect(() => {
    if (LOCAL) return
    void atualizar()
    const aoVoltar = () => document.visibilityState === 'visible' && void atualizar()
    const id = setInterval(aoVoltar, A_CADA_MS)
    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('online', aoVoltar)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('online', aoVoltar)
    }
  }, [atualizar])

  const escrever = useCallback(
    (e: Escrita) => {
      if (LOCAL) {
        setLocal((d) => {
          const novo = aplicar(d, e)
          gravarDados(novo)
          return novo
        })
        return
      }
      mudarFila([...ref.current.fila, e])
      void enviar()
    },
    [enviar, mudarFila],
  )

  const dados = useMemo(() => (LOCAL ? local : fila.reduce(aplicar, servidor.dados)), [local, fila, servidor.dados])
  const nomes = useMemo(() => new Map(dados.jogadores.map((j) => [j.id, j.apelido?.trim() || j.nome])), [dados.jogadores])

  const valor: Store = {
    dados,
    conexao,
    pendentes: fila.length,
    aviso,
    limparAviso: () => setAviso(null),
    salvarJogador: (jogador) => escrever({ tipo: 'jogador', jogador }),
    salvarPlay: (play) => escrever({ tipo: 'play', play }),
    apagarPlay: (playId) => escrever({ tipo: 'apagarPlay', playId }),
    salvarPartidas: (partidas, opcoes) => partidas.length > 0 && escrever({ tipo: 'partidas', partidas, ...(opcoes?.desfazer ? { desfazer: true } : {}) }),
    apagarPartidas: (ids) => ids.length > 0 && escrever({ tipo: 'apagarPartidas', ids }),
    nome: (id) => nomes.get(id) ?? '?',
  }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}
