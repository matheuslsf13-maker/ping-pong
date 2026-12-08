import { useCallback, useEffect, useState } from 'react'
import { AbrirPerfil } from './components/Nome'
import { Toast, useToast } from './components/ui'
import { useStore } from './lib/store'
import { aplicarTema, temaSalvo, type Tema } from './lib/tema'
import { plural } from './lib/tipos'
import Jogadores from './pages/Jogadores'
import PlayPage from './pages/Play'
import Ranking from './pages/Ranking'
import Stats from './pages/Stats'

type Aba = 'ranking' | 'play' | 'stats' | 'jogadores'

const ABAS: { id: Aba; label: string; icon: string }[] = [
  { id: 'ranking', label: 'Ranking', icon: '🏆' },
  { id: 'play', label: 'Play', icon: '🏓' },
  { id: 'stats', label: 'Stats', icon: '📊' },
  { id: 'jogadores', label: 'Jogadores', icon: '👥' },
]

const CHAVE_DA_ABA = 'ping-pong:aba'

function abaSalva(): Aba {
  try {
    const v = localStorage.getItem(CHAVE_DA_ABA)
    if (v && ABAS.some((a) => a.id === v)) return v as Aba
  } catch {
    /* comeca no ranking */
  }
  return 'ranking'
}

export default function App() {
  const { conexao, pendentes, aviso, limparAviso } = useStore()
  const [aba, setAba] = useState<Aba>(abaSalva)
  // a tela nova entra do lado para onde a aba andou
  const [lado, setLado] = useState<'dir' | 'esq' | ''>('')
  const indice = ABAS.findIndex((a) => a.id === aba)
  const irPara = (nova: Aba) => {
    if (nova === aba) return
    setLado(ABAS.findIndex((a) => a.id === nova) > indice ? 'dir' : 'esq')
    setAba(nova)
  }
  const [perfil, setPerfil] = useState<string | null>(null)
  const [tema, setTema] = useState<Tema>(() => temaSalvo())
  const { msg, show } = useToast()

  // placar que outro celular lancou antes: o aviso vem do store
  useEffect(() => {
    if (!aviso) return
    show(aviso)
    limparAviso()
  }, [aviso, show, limparAviso])

  useEffect(() => {
    try {
      localStorage.setItem(CHAVE_DA_ABA, aba)
    } catch {
      /* paciencia */
    }
    window.scrollTo(0, 0)
  }, [aba])

  const abrirPerfil = useCallback((id: string) => {
    setPerfil(id)
    setLado('dir')
    setAba('stats')
  }, [])

  return (
    <AbrirPerfil.Provider value={abrirPerfil}>
      <div className="app">
        <header className="topbar">
          <div className="row spread">
            <span className="topo-logo" aria-hidden>🏓</span>
            <div className="grow">
              <h1 className="marca-titulo">Ping-Pong</h1>
              <div className="sub">
                <span>da galera · 1 contra 1</span>
                {conexao === 'online' && <span className="sync saved"><span className="dot" /> ao vivo</span>}
              </div>
            </div>
            <button
              className="bt-tema"
              onClick={() => {
                const novo: Tema = tema === 'escuro' ? 'claro' : 'escuro'
                aplicarTema(novo)
                setTema(novo)
              }}
              aria-label={tema === 'escuro' ? 'Mudar para o modo diurno' : 'Mudar para o modo noturno'}
            >
              {tema === 'escuro' ? '☀️' : '🌙'}
            </button>
          </div>
        </header>

        {conexao === 'sem-internet' && (
          <div className="banner err">
            Sem internet agora.{' '}
            {pendentes > 0
              ? `${plural(pendentes, 'mudança ficou guardada', 'mudanças ficaram guardadas')} neste celular e ${pendentes === 1 ? 'vai' : 'vão'} sozinha${pendentes === 1 ? '' : 's'} quando o sinal voltar.`
              : 'O que você lançar fica guardado aqui e vai sozinho quando o sinal voltar.'}
          </div>
        )}

        <main className="desliza-moldura">
          <div key={aba} className={lado ? `desliza ${lado}` : undefined}>
            {aba === 'ranking' && <Ranking />}
            {aba === 'play' && <PlayPage onToast={show} />}
            {aba === 'stats' && <Stats escolhido={perfil} onEscolher={setPerfil} />}
            {aba === 'jogadores' && <Jogadores onToast={show} />}
          </div>
        </main>

        <p className="versao">
          versão {__VERSAO__}
          {' · '}
          <button
            className="linkish"
            onClick={async () => {
              if ('serviceWorker' in navigator) {
                const rs = await navigator.serviceWorker.getRegistrations()
                await Promise.all(rs.map((r) => r.unregister()))
              }
              if (window.caches) {
                const ks = await caches.keys()
                await Promise.all(ks.map((k) => caches.delete(k)))
              }
              location.reload()
            }}
          >
            forçar atualização
          </button>
        </p>

        <nav className="tabbar">
          <span className="tabbar-pilula" aria-hidden="true" style={{ ['--i' as string]: indice, ['--n' as string]: ABAS.length }} />
          {ABAS.map((a) => (
            <button key={a.id} className={aba === a.id ? 'active' : ''} onClick={() => irPara(a.id)}>
              <span className="ic">{a.icon}</span>
              {a.label}
            </button>
          ))}
        </nav>

        <Toast message={msg} />
      </div>
    </AbrirPerfil.Provider>
  )
}
