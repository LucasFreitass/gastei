import { useState } from 'react'
import { contas as contasDeExemplo, gastos, HOJE, LIMITE_DIA_A_DIA } from '../dados/exemplo.ts'
import { formatar } from '../dominio/dinheiro.ts'
import { type Aviso, parteDoMes, resumirMes } from '../dominio/mes.ts'

const MES = HOJE.slice(0, 7)

const RECADO: Record<Aviso, string> = {
  tranquilo: 'Dentro do limite',
  atencao: 'Perto do limite',
  estourou: 'Passou do limite',
}

const diaEMes = (data: string) => data.split('-').reverse().slice(0, 2).join('/')

const nomeDoMes = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' }).format(
  new Date(HOJE),
)

export function TelaDoMes() {
  const [contas, setContas] = useState(contasDeExemplo)
  const resumo = resumirMes({ mes: MES, contas, gastos, limiteDiaADia: LIMITE_DIA_A_DIA })
  const usado = Math.min(resumo.diaADia / resumo.limiteDiaADia, 1)

  function alternarPagamento(id: string) {
    setContas((atuais) =>
      atuais.map((conta) =>
        conta.id === id ? { ...conta, pagaEm: conta.pagaEm ? undefined : HOJE } : conta,
      ),
    )
  }

  return (
    <main>
      <p className="exemplo">Dados de exemplo. Nada é salvo ainda.</p>

      <section aria-labelledby="titulo-total">
        <h1 id="titulo-total">Já gastei em {nomeDoMes}</h1>
        <p className="total">
          <mark>{formatar(resumo.total)}</mark>
        </p>
        <p className="apoio">de {formatar(resumo.limite)} planejados para o mês</p>

        <dl className="divisao">
          <div>
            <dt>Fixo e parcelas</dt>
            <dd>{formatar(resumo.fixo)}</dd>
          </div>
          <div>
            <dt>Dia a dia</dt>
            <dd>{formatar(resumo.diaADia)}</dd>
          </div>
        </dl>
      </section>

      <section className="ritmo" data-aviso={resumo.aviso} aria-labelledby="titulo-ritmo">
        <h2 id="titulo-ritmo">{RECADO[resumo.aviso]} no dia a dia</h2>
        <div className="regua" aria-hidden="true">
          <div className="usado" style={{ width: `${usado * 100}%` }} />
          <div className="hoje" style={{ left: `${parteDoMes(HOJE) * 100}%` }}>
            <span>hoje</span>
          </div>
        </div>
        <p className="apoio">
          {formatar(resumo.diaADia)} de {formatar(resumo.limiteDiaADia)}
        </p>
      </section>

      <section aria-labelledby="titulo-contas">
        <header>
          <h2 id="titulo-contas">Contas do mês</h2>
          <strong>Falta {formatar(resumo.faltaPagar)}</strong>
        </header>
        <ul>
          {contas.map((conta) => (
            <li key={conta.id} data-paga={Boolean(conta.pagaEm)}>
              <span className="nome">
                {conta.nome}
                <small>
                  {conta.pagaEm
                    ? `Paga em ${diaEMes(conta.pagaEm)}`
                    : `Vence em ${diaEMes(conta.vencimento)}`}
                </small>
              </span>
              <span className="valor">{formatar(conta.valor)}</span>
              <button
                type="button"
                aria-pressed={Boolean(conta.pagaEm)}
                aria-label={`Paguei ${conta.nome}`}
                onClick={() => alternarPagamento(conta.id)}
              >
                {conta.pagaEm ? 'Paga' : 'Paguei'}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
