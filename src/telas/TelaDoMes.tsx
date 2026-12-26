import { type ReactNode, useState } from 'react'
import { Link } from 'wouter'
import { FolhaDaConta } from '../componentes/FolhaDaConta.tsx'
import { FormularioDeConta } from '../componentes/FormularioDeConta.tsx'
import { FormularioDeGasto } from '../componentes/FormularioDeGasto.tsx'
import { LinhaDaConta, prazo } from '../componentes/LinhaDaConta.tsx'
import { ListaDeGastos } from '../componentes/ListaDeGastos.tsx'
import { ParaDevolver } from '../componentes/ParaDevolver.tsx'
import { resumirTexto } from '../dominio/compra.ts'
import { diaEHora, mesDe, nomeDoMes, parteDoMes, somarMeses } from '../dominio/datas.ts'
import { formatar } from '../dominio/dinheiro.ts'
import { minhaParte } from '../dominio/divisao.ts'
import type { Aviso } from '../dominio/mes.ts'
import type { Centavos, ContaDoMes, Data, Mes, Recebido } from '../dominio/tipos.ts'
import { useHoje, useMes, useRecebidos, useTelaLarga } from '../ganchos.ts'

const RECADO: Record<Aviso, string> = {
  tranquilo: 'Dentro do limite no dia a dia',
  atencao: 'Perto do limite no dia a dia',
  estourou: 'Passou do limite no dia a dia',
}

type Aberta =
  | { folha: 'gasto' | 'nova-conta' }
  | { folha: 'conta'; conta: ContaDoMes }
  | { folha: 'conferir'; recebido: Recebido }
  | null

export function TelaDoMes({ mes }: { mes: Mes }) {
  const hoje = useHoje()
  const dados = useMes(mes)
  const larga = useTelaLarga()
  const [aberta, setAberta] = useState<Aberta>(null)
  const fechar = () => setAberta(null)

  if (!dados) return null
  const { contas, fixas, entradas, gastos, resumo, limiteDiaADia, totalAntigo } = dados
  const esperadas = entradas.filter(({ pagaEm, vencimento }) => !pagaEm && vencimento <= hoje)
  const esteMes = nomeDoMes(mes, hoje)
  const anotar = (
    <button type="button" className="botao" onClick={() => setAberta({ folha: 'gasto' })}>
      Anotar gasto
    </button>
  )

  return (
    <>
      <main className="lado-a-lado do-mes">
        <Navegacao mes={mes} hoje={hoje}>
          {larga && anotar}
        </Navegacao>

        <div className="painel fixo">
          <section aria-labelledby="titulo-total">
            <h1 id="titulo-total">Já gastei em {esteMes}</h1>
            <p className="total">
              <mark>{formatar(totalAntigo ?? resumo.total)}</mark>
            </p>
            {totalAntigo !== null && (
              <p className="apoio">
                Este mês é anterior ao app. Das anotações antigas, ficou só o total.
              </p>
            )}
            {totalAntigo === null && resumo.limite !== null && (
              <p className="apoio">de {formatar(resumo.limite)} planejados para o mês</p>
            )}
            {totalAntigo === null && (
              <dl className="dupla">
                <div>
                  <dt>Fixo e parcelas</dt>
                  <dd>{formatar(resumo.fixo)}</dd>
                </div>
                <div>
                  <dt>Dia a dia</dt>
                  <dd>{formatar(resumo.diaADia)}</dd>
                </div>
              </dl>
            )}
            <div className="linha atalhos">
              {!larga && (
                <Link href={`/${mes}/gastos`} className="atalho">
                  Ver onde gastei
                </Link>
              )}
              <Link href={`/${mes}/comparar`} className="atalho">
                Comparar meses
              </Link>
              <Link href={`/${mes}/entradas`} className="atalho">
                Entradas
              </Link>
            </div>
          </section>

          {mesDe(hoje) === mes && (
            <ParaConferir aoAbrir={(recebido) => setAberta({ folha: 'conferir', recebido })} />
          )}
          {esperadas.length > 0 && (
            <section aria-labelledby="titulo-esperadas">
              <h2 id="titulo-esperadas">Já recebeu?</h2>
              <ul className="lista">
                {esperadas.map((entrada) => (
                  <LinhaDaConta
                    key={entrada.id}
                    conta={entrada}
                    mes={mes}
                    hoje={hoje}
                    aoAbrir={() => setAberta({ folha: 'conta', conta: entrada })}
                  />
                ))}
              </ul>
            </section>
          )}
          {mesDe(hoje) === mes && <FaltaDoMesAnterior mes={mes} hoje={hoje} />}

          {totalAntigo !== null ? null : limiteDiaADia !== null && resumo.aviso !== null ? (
            <section className="cartao" data-aviso={resumo.aviso} aria-labelledby="titulo-ritmo">
              <h2 id="titulo-ritmo">{RECADO[resumo.aviso]}</h2>
              <Regua
                usado={resumo.diaADia}
                limite={limiteDiaADia}
                hoje={mesDe(hoje) === mes ? hoje : null}
              />
            </section>
          ) : (
            <section className="cartao">
              <h2>Quanto você quer gastar no dia a dia?</h2>
              <p className="apoio">Com um limite, o app avisa antes de o mês passar da conta.</p>
              <Link href="/ajustes" className="atalho">
                Escolher o limite
              </Link>
            </section>
          )}
        </div>

        <div className="painel">
          {(totalAntigo === null || contas.length > 0) && (
            <section aria-labelledby="titulo-contas">
              <header className="linha">
                <h2 id="titulo-contas">Contas do mês</h2>
                {contas.length > 0 && (
                  <strong>
                    {resumo.faltaPagar > 0 ? `Falta ${formatar(resumo.faltaPagar)}` : 'Tudo pago'}
                  </strong>
                )}
              </header>
              <ul className="lista">
                {contas.map((conta) => (
                  <LinhaDaConta
                    key={conta.id}
                    conta={conta}
                    mes={mes}
                    hoje={hoje}
                    aoAbrir={() => setAberta({ folha: 'conta', conta })}
                  />
                ))}
              </ul>
              <div className="linha">
                <button
                  type="button"
                  className="discreto"
                  onClick={() => setAberta({ folha: 'nova-conta' })}
                >
                  Adicionar conta
                </button>
                <Link href="/importar" className="atalho">
                  Importar fatura
                </Link>
              </div>
            </section>
          )}

          {mesDe(hoje) === mes && <ParaDevolver />}
        </div>

        {larga && totalAntigo === null && (
          <section className="principal" aria-labelledby="titulo-gastos">
            <ListaDeGastos
              mes={mes}
              gastos={gastos}
              contas={fixas}
              quanto={minhaParte}
              vazia="Nenhum gasto anotado neste mês."
              cabecalho={(soma) => (
                <header className="linha">
                  <h2 id="titulo-gastos">Onde gastei</h2>
                  <strong>{formatar(soma)}</strong>
                </header>
              )}
            />
          </section>
        )}
      </main>

      {!larga && <div className="barra">{anotar}</div>}

      {aberta?.folha === 'gasto' && <FormularioDeGasto aoFechar={fechar} />}
      {aberta?.folha === 'conferir' && (
        <FormularioDeGasto recebido={aberta.recebido} aoFechar={fechar} />
      )}
      {aberta?.folha === 'nova-conta' && <FormularioDeConta mes={mes} aoFechar={fechar} />}
      {aberta?.folha === 'conta' && (
        <FolhaDaConta conta={aberta.conta} mes={mes} aoFechar={fechar} />
      )}
    </>
  )
}

function Navegacao({ mes, hoje, children }: { mes: Mes; hoje: Data; children: ReactNode }) {
  const [anterior, seguinte] = [somarMeses(mes, -1), somarMeses(mes, 1)]
  return (
    <nav className="linha" aria-label="Meses">
      <Link href={`/${anterior}`} aria-label={`Ir para ${nomeDoMes(anterior, hoje)}`}>
        ‹
      </Link>
      <span className="mes">{nomeDoMes(mes, hoje)}</span>
      <Link href={`/${seguinte}`} aria-label={`Ir para ${nomeDoMes(seguinte, hoje)}`}>
        ›
      </Link>
      <Link href="/ajustes" className="ajustes">
        Ajustes
      </Link>
      {children}
    </nav>
  )
}

function Regua(props: { usado: Centavos; limite: Centavos; hoje: Data | null }) {
  const { usado, limite, hoje } = props
  const parte = Math.min(Math.max(usado / limite, 0), 1)
  return (
    <>
      <div className="regua" aria-hidden="true">
        <div className="usado" style={{ width: `${parte * 100}%` }} />
        {hoje && (
          <div className="hoje" style={{ left: `${parteDoMes(hoje) * 100}%` }}>
            <span>hoje</span>
          </div>
        )}
      </div>
      <p className="apoio">
        {formatar(usado)} de {formatar(limite)}
      </p>
    </>
  )
}

/** O que a automação entregou e o app não soube ler. Nada some sem a pessoa ver. */
function ParaConferir({ aoAbrir }: { aoAbrir: (recebido: Recebido) => void }) {
  const recebidos = useRecebidos()
  if (recebidos.length === 0) return null
  return (
    <section aria-labelledby="titulo-conferir">
      <h2 id="titulo-conferir">Para conferir</h2>
      <p className="apoio">Chegou pela automação, e o app não soube anotar.</p>
      <ul className="lista">
        {recebidos.map((recebido) => (
          <li key={recebido.id}>
            <button type="button" className="conferir" onClick={() => aoAbrir(recebido)}>
              <span className="nome">
                {resumirTexto(recebido.texto) || 'Aviso sem valor nem loja'}
                <small>{diaEHora(recebido.recebidoEm)}</small>
              </span>
              <span className="pagar">Conferir</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** No começo do mês, o que está para vencer ainda é a conta do mês que passou. */
function FaltaDoMesAnterior({ mes, hoje }: { mes: Mes; hoje: Data }) {
  const anterior = somarMeses(mes, -1)
  const dados = useMes(anterior)
  const proxima = dados?.contas.find((conta) => !conta.pagaEm && conta.valor > 0)
  if (!dados || !proxima) return null
  return (
    <Link
      href={`/${anterior}`}
      className="cartao anterior"
      data-atrasada={proxima.vencimento < hoje}
    >
      <strong>
        Falta pagar {formatar(dados.resumo.faltaPagar)} de {nomeDoMes(anterior, anterior)}
      </strong>
      <small>
        {proxima.nome}: {prazo(proxima, hoje).toLowerCase()}
      </small>
    </Link>
  )
}
