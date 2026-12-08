import { useEffect, useState } from 'react'
import { cronometro, formatarMinutos, hora, type previsaoDaNoite } from '../lib/previsao'
import { plural } from '../lib/tipos'

/** A hora de agora, re-desenhando a cada `ms` (so quem usa re-desenha, nao a tela toda). */
function useAgora(ms: number): number {
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setAgora(Date.now()), ms)
    return () => window.clearInterval(t)
  }, [ms])
  return agora
}

function Cronometro({ desde }: { desde: string }) {
  return <span className="cronometro">{cronometro(desde, useAgora(1000))}</span>
}

/** "● AO VIVO 12:34": bolinha verde pulsando e o tempo desde `desde`. */
export function AoVivo({ desde }: { desde: string }) {
  return (
    <span className="ao-vivo">
      <i className="ponto-vivo" aria-hidden="true" />
      Ao vivo <Cronometro desde={desde} />
    </span>
  )
}

/** Mesa com partida separada, esperando o "Partida iniciada". */
export function AguardandoInicio() {
  return (
    <span className="aguardando-inicio">
      <i className="ponto-vivo vermelho" aria-hidden="true" />
      Aguardando início
    </span>
  )
}

/** O topo do play rolando: quantas foram, a barra (jogadas e na mesa), quanto falta e a hora prevista do fim. */
export default function PainelDaNoite({ p }: { p: ReturnType<typeof previsaoDaNoite> }) {
  const agora = useAgora(20000)
  const total = Math.max(1, p.total)
  const pctJogadas = (100 * p.jogadas) / total
  const pctJogando = Math.min(100 - pctJogadas, (100 * p.jogando) / total)
  const comecou = p.inicio !== null

  return (
    <div className="noite-painel">
      <div className="noite-topo">
        <div className="noite-contagem">
          <b>{p.jogadas}</b>
          <span>de {plural(p.total, 'partida')}</span>
        </div>
        {p.falta > 0 && (
          <div className="noite-fim">
            <small>{comecou ? 'termina' : 'dura'}</small>
            <b>~{comecou ? hora(agora + p.minutos * 60000) : formatarMinutos(p.minutos)}</b>
          </div>
        )}
      </div>
      {p.inicio && (
        <div className="noite-relogio">
          <AoVivo desde={p.inicio} /> <span>· 1ª partida às {hora(p.inicio)}</span>
        </div>
      )}
      <div className="noite-barra" role="progressbar" aria-label="Partidas jogadas" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.jogadas}>
        {/* a parte "na mesa" nasce do zero, por baixo das jogadas: as duas ficam coladas */}
        {pctJogando > 0 && <span className="noite-jogando" style={{ width: `${pctJogadas + pctJogando}%` }} />}
        <span className={`noite-jogadas brilho-vivo${pctJogando > 0 ? ' colada' : ''}`} style={{ width: `${pctJogadas}%` }} />
      </div>
      <div className="noite-legenda">
        <span>
          {p.falta === 0
            ? 'todas jogadas 🎉'
            : comecou
              ? `faltam ${plural(p.falta, 'partida')} · uns ${formatarMinutos(p.minutos)}`
              : 'começa quando a 1ª partida for para a mesa'}
        </span>
        {p.jogando > 0 && (
          <span className="noite-chip-jogando">
            <i /> {p.jogando} na mesa
          </span>
        )}
      </div>
      {p.medidas >= 2 && <div className="noite-rodape">ritmo da noite: uns {Math.round(p.porPartida)} min por partida</div>}
    </div>
  )
}
