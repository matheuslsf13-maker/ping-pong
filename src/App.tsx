import { useCallback, useEffect, useRef, useState } from 'react'
import { AbrirPerfil } from './components/Nome'
import { baixarOuCompartilhar, Modal, Toast, useToast } from './components/ui'
import { lerCopia } from './data/banco'
import { useStore } from './lib/store'
import { aplicarTema, temaSalvo, type Tema } from './lib/tema'
import { hojeISO, jogada, plural } from './lib/tipos'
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
  const { naoGuarda } = useStore()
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
  const [copia, setCopia] = useState(false)
  const [tema, setTema] = useState<Tema>(() => temaSalvo())
  const { msg, show } = useToast()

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
              <div className="sub"><span>da galera · 1 contra 1</span></div>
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
            <button className="btn ghost sm" onClick={() => setCopia(true)}>💾 Cópia</button>
          </div>
        </header>

        {naoGuarda && (
          <div className="banner err">
            Este navegador não está guardando os dados (aba anônima?). Abra o site numa aba normal, ou salve uma
            cópia em 💾 antes de fechar.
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

        {copia && <Copia onClose={() => setCopia(false)} onToast={show} />}
        <Toast message={msg} />
      </div>
    </AbrirPerfil.Provider>
  )
}

/** Tudo mora neste celular: a copia em arquivo e o seguro (e o jeito de passar para outro celular). */
function Copia({ onClose, onToast }: { onClose: () => void; onToast: (m: string) => void }) {
  const { dados, trocarTudo } = useStore()
  const arquivo = useRef<HTMLInputElement>(null)

  async function salvar() {
    const nome = `ping-pong-${hojeISO()}.json`
    const file = new File([JSON.stringify(dados)], nome, { type: 'application/json' })
    const r = await baixarOuCompartilhar(file, 'Cópia do ping-pong 🏓')
    onToast(r === 'compartilhou' ? 'Cópia enviada ✅' : 'Cópia baixada ✅')
  }

  async function abrir(f: File | undefined) {
    if (!f) return
    const d = lerCopia(await f.text())
    if (!d) return onToast('Esse arquivo não é uma cópia do ping-pong')
    const resumo = `${plural(d.jogadores.length, 'jogador', 'jogadores')} e ${plural(d.partidas.filter(jogada).length, 'partida jogada', 'partidas jogadas')}`
    if (!confirm(`Trocar tudo o que está neste celular pela cópia (${resumo})?`)) return
    trocarTudo(d)
    onClose()
    onToast('Cópia aberta ✅')
  }

  return (
    <Modal title="💾 Cópia de segurança" onClose={onClose}>
      <div className="stack">
        <p className="small muted" style={{ margin: 0 }}>
          Tudo fica guardado neste celular ({plural(dados.jogadores.length, 'jogador', 'jogadores')},{' '}
          {plural(dados.partidas.filter(jogada).length, 'partida jogada', 'partidas jogadas')}). Salve uma cópia no fim da festa, ou mande no WhatsApp, para não
          perder se o celular for limpo. Abrir a cópia em outro celular leva tudo para ele.
        </p>
        <button className="btn pink block" onClick={() => void salvar()}>📤 Salvar cópia</button>
        <button className="btn ghost block" onClick={() => arquivo.current?.click()}>📥 Abrir uma cópia</button>
        <input
          ref={arquivo} type="file" accept="application/json,.json" hidden
          onChange={(e) => {
            void abrir(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
    </Modal>
  )
}
