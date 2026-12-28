import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, Redirect } from 'wouter'
import { FolhaDaConta } from '../componentes/FolhaDaConta.tsx'
import { ListaDeGastos } from '../componentes/ListaDeGastos.tsx'
import { Selo } from '../componentes/Selo.tsx'
import { banco } from '../dados/atual.ts'
import { comprasSemArquivo, faturaDe } from '../dominio/contas.ts'
import { diaEMes, nomeDoMes } from '../dominio/datas.ts'
import { formatar, somar } from '../dominio/dinheiro.ts'
import { minhaParte, valorInteiro } from '../dominio/divisao.ts'
import type { ContaDoMes, Mes } from '../dominio/tipos.ts'
import { useHoje, useMes } from '../ganchos.ts'

/** As compras de uma fatura, com o valor que o cartão cobrou. */
export function TelaDaFatura({ mes, id }: { mes: Mes; id: string }) {
  const dados = useMes(mes)
  if (!dados) return null
  const conta = dados.contas.find((c) => c.id === id && c.tipo === 'fatura')
  return conta ? <Fatura conta={conta} mes={mes} /> : <Redirect to={`/${mes}`} />
}

function Fatura({ conta, mes }: { conta: ContaDoMes; mes: Mes }) {
  const hoje = useHoje()
  const [mudando, setMudando] = useState(false)
  const fatura = faturaDe(conta)
  const compras = useLiveQuery(async () => {
    const [inteira, registros, doArquivo, semArquivo] = await Promise.all([
      banco.contas.get(fatura.conta),
      banco.registros.toArray(),
      banco.gastos.where('[fatura.conta+fatura.mes]').equals([fatura.conta, fatura.mes]).toArray(),
      banco.gastos.filter((gasto) => gasto.fatura?.mes === null).toArray(),
    ])
    return {
      doArquivo,
      semArquivo: inteira ? comprasSemArquivo(inteira, fatura.mes, semArquivo, registros) : [],
    }
  }, [fatura.conta, fatura.mes])
  if (!compras) return null

  const { doArquivo, semArquivo } = compras
  const gastos = [...doArquivo, ...semArquivo]
  const soma = somar(gastos)
  const dividida = gastos.some(({ divisao }) => divisao)

  const cabecalho = (
    <section className="fixo">
      <h1 className="com-selo">
        <Selo nome={conta.nome} cor={conta.cor} />
        {conta.nome} em {nomeDoMes(mes, hoje)}
      </h1>
      <p className="total menor">{formatar(conta.valor)}</p>
      <p className="apoio">
        {conta.pagaEm
          ? `Paga em ${diaEMes(conta.pagaEm)}`
          : `Vence em ${diaEMes(conta.vencimento)}`}
      </p>
      {gastos.length > 0 && (
        <dl className="dupla">
          <div>
            <dt>{gastos.length === 1 ? '1 compra' : `${gastos.length} compras`}</dt>
            <dd>{formatar(soma)}</dd>
          </div>
          {dividida && (
            <div>
              <dt>Minha parte</dt>
              <dd>{formatar(somar(gastos, minhaParte))}</dd>
            </div>
          )}
        </dl>
      )}
      {semArquivo.length > 0 && !conta.pagaEm && (
        <p className="apoio">
          O valor já conta {formatar(conta.aConfirmar)} de{' '}
          {semArquivo.length === 1
            ? '1 compra que ainda não veio'
            : `${semArquivo.length} compras que ainda não vieram`}{' '}
          no arquivo da fatura.
        </p>
      )}
      {gastos.length > 0 && soma !== conta.valor && (
        <p className="apoio">
          {soma > conta.valor
            ? `As compras somam ${formatar(soma - conta.valor)} a mais que o valor a pagar. É normal quando parte da fatura já foi paga.`
            : `Faltam ${formatar(conta.valor - soma)} em compras para chegar ao valor da fatura. Importe de novo para completar.`}
        </p>
      )}
      <div className="linha">
        <Link href="/importar" className="atalho">
          {doArquivo.length > 0 ? 'Importar de novo' : 'Importar fatura'}
        </Link>
        <button type="button" className="discreto" onClick={() => setMudando(true)}>
          Mudar o valor
        </button>
      </div>
    </section>
  )

  return (
    <main className="lado-a-lado">
      <nav className="linha">
        <Link href={`/${mes}`}>‹ Voltar</Link>
      </nav>
      {gastos.length > 0 ? (
        <ListaDeGastos
          mes={mes}
          gastos={gastos}
          quanto={valorInteiro}
          vazia=""
          cabecalho={() => cabecalho}
        />
      ) : (
        <>
          {cabecalho}
          <section className="cartao principal">
            <h2>Nenhuma compra ainda</h2>
            <p className="apoio">
              Importe o arquivo desta fatura (Excel, CSV ou PDF) para ver cada compra. As que você
              já anotou entram também, sem repetir. Ao anotar um gasto no cartão, você também pode
              escolher esta fatura.
            </p>
          </section>
        </>
      )}
      {mudando && <FolhaDaConta conta={conta} mes={mes} aoFechar={() => setMudando(false)} />}
    </main>
  )
}
