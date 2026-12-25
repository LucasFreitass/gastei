import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'wouter'
import { banco } from '../dados/atual.ts'
import {
  dozeMesesAte,
  mediaDosFechados,
  type TotalDoMes,
  totaisPorMes,
} from '../dominio/comparacao.ts'
import { mesCurto, mesDe, nomeDoMes, somarMeses } from '../dominio/datas.ts'
import { formatar } from '../dominio/dinheiro.ts'
import type { Centavos, Mes } from '../dominio/tipos.ts'
import { useHoje, useTelaLarga } from '../ganchos.ts'

/** Um gráfico só, para uma pergunta só: este mês está mais caro que o normal? */
export function TelaDeComparar({ mes }: { mes: Mes }) {
  const hoje = useHoje()
  const atual = mesDe(hoje)
  const larga = useTelaLarga()
  // Um mês futuro só tem as contas fixas, então não dá para comparar.
  const [escolhido, setEscolhido] = useState(mes < atual ? mes : atual)
  const [fim, setFim] = useState(() => {
    let ultimo = atual
    while (somarMeses(ultimo, -11) > escolhido) ultimo = somarMeses(ultimo, -12)
    return ultimo
  })

  const dados = useLiveQuery(async () => {
    const [contas, registros, gastos, historico] = await Promise.all([
      banco.contas.toArray(),
      banco.registros.toArray(),
      banco.gastos.toArray(),
      banco.historico.toArray(),
    ])
    const ver = (ate: Mes) =>
      totaisPorMes({ contas, registros, gastos, historico }, dozeMesesAte(ate))
    return { totais: ver(fim), haAntes: ver(somarMeses(fim, -12)).length > 0 }
  }, [fim])
  if (!dados) return null

  const { totais, haAntes } = dados
  const media = mediaDosFechados(totais, atual)
  const doEscolhido = totais.find((t) => t.mes === escolhido) ?? totais.at(-1)

  const andar = (meses: number) => {
    setFim(somarMeses(fim, meses))
    setEscolhido(somarMeses(fim, meses))
  }

  return (
    <main className="lado-a-lado comparar">
      <nav className="linha">
        <Link href={`/${mes}`}>‹ Voltar</Link>
      </nav>
      {!doEscolhido || media === null ? (
        <section>
          <h1>Comparar meses</h1>
          <p>O gráfico aparece quando o primeiro mês terminar.</p>
        </section>
      ) : (
        <>
          <div className="painel">
            <section aria-live="polite">
              <h1>
                {doEscolhido.mes === atual ? 'Até agora, em ' : 'Gastei em '}
                {nomeDoMes(doEscolhido.mes, hoje)}
              </h1>
              <p className="total menor">{formatar(doEscolhido.total)}</p>
              <p>{compararComMedia(doEscolhido.total, media)}</p>
            </section>

            <Colunas
              totais={totais}
              fim={fim}
              media={media}
              escolhido={doEscolhido.mes}
              hoje={hoje}
              aoEscolher={setEscolhido}
            />

            <section>
              {!doEscolhido.antigo && (
                <Link href={`/${doEscolhido.mes}/gastos`} className="atalho">
                  Ver onde gastei em {nomeDoMes(doEscolhido.mes, hoje)}
                </Link>
              )}
              {totais.some(({ antigo }) => antigo) && (
                <p className="apoio">
                  Os meses anteriores ao app têm só o total, das anotações antigas.
                </p>
              )}
            </section>
          </div>

          <details className="grupo principal" open={larga}>
            <summary>
              <span className="abre">Ver os valores em lista</span>
            </summary>
            <ul className="lista">
              {totais.toReversed().map(({ mes: m, total }) => (
                <li key={m}>
                  <span className="nome mes">{nomeDoMes(m, hoje)}</span>
                  <span className="valor">{formatar(total)}</span>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
      {(haAntes || fim < atual) && (
        <div className="linha">
          {haAntes && (
            <button type="button" className="discreto" onClick={() => andar(-12)}>
              12 meses antes
            </button>
          )}
          {fim < atual && (
            <button type="button" className="discreto" onClick={() => andar(12)}>
              12 meses depois
            </button>
          )}
        </div>
      )}
    </main>
  )
}

function compararComMedia(total: Centavos, media: Centavos): string {
  const diferenca = total - media
  // Menos de 1% não muda a leitura.
  if (Math.abs(diferenca) < media / 100) return 'Igual à média.'
  return `${formatar(Math.abs(diferenca))} ${diferenca > 0 ? 'acima' : 'abaixo'} da média.`
}

interface PropsColunas {
  totais: TotalDoMes[]
  fim: Mes
  media: Centavos
  escolhido: Mes
  hoje: string
  aoEscolher: (mes: Mes) => void
}

function Colunas({ totais, fim, media, escolhido, hoje, aoEscolher }: PropsColunas) {
  const porMes = new Map(totais.map((t) => [t.mes, t.total]))
  const maior = Math.max(...porMes.values(), media, 1)
  const altura = (valor: Centavos) => `${(Math.max(valor, 0) / maior) * 100}%`

  return (
    <figure className="colunas">
      <div className="area">
        {dozeMesesAte(fim).map((mes) => {
          const total = porMes.get(mes)
          return (
            <button
              key={mes}
              type="button"
              disabled={total === undefined}
              aria-pressed={mes === escolhido}
              aria-label={`${nomeDoMes(mes, hoje)}: ${total === undefined ? 'sem dados' : formatar(total)}`}
              title={total === undefined ? undefined : formatar(total)}
              onClick={() => aoEscolher(mes)}
            >
              <span className="trecho">
                <span className="coluna" style={{ height: altura(total ?? 0) }} />
              </span>
              <span className="rotulo">
                {mesCurto(mes)}
                {mes.endsWith('-01') && <small>{mes.slice(0, 4)}</small>}
              </span>
            </button>
          )
        })}
        <div className="trecho linha-da-media" aria-hidden="true">
          <div style={{ bottom: altura(media) }} />
        </div>
      </div>
      <figcaption className="apoio">Média dos meses terminados: {formatar(media)}</figcaption>
    </figure>
  )
}
