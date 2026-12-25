import { Link, Redirect } from 'wouter'
import { ListaDeGastos } from '../componentes/ListaDeGastos.tsx'
import { nomeDoMes } from '../dominio/datas.ts'
import { formatar, somar } from '../dominio/dinheiro.ts'
import { minhaParte } from '../dominio/divisao.ts'
import type { Mes } from '../dominio/tipos.ts'
import { useHoje, useMes, useTelaLarga } from '../ganchos.ts'

export function TelaDosGastos({ mes }: { mes: Mes }) {
  const hoje = useHoje()
  const dados = useMes(mes)
  // Na tela larga, esta lista já fica ao lado do total.
  if (useTelaLarga()) return <Redirect to={`/${mes}`} replace />
  if (!dados) return null

  const { gastos, fixas } = dados
  return (
    <main>
      <nav className="linha">
        <Link href={`/${mes}`}>‹ Voltar</Link>
      </nav>
      <ListaDeGastos
        mes={mes}
        gastos={gastos}
        contas={fixas}
        quanto={minhaParte}
        vazia="Nenhum gasto anotado neste mês."
        cabecalho={(soma, visao, procura) => (
          <section>
            <h1>Onde gastei em {nomeDoMes(mes, hoje)}</h1>
            <p className="total menor">{formatar(soma)}</p>
            {fixas.length > 0 && !procura && (
              <p className="apoio">
                {visao === 'todos'
                  ? 'Compras, parcelas e contas fixas. A fatura do cartão fica na tela do mês.'
                  : `Compras e parcelas. As contas fixas, ${formatar(somar(fixas))}, estão em Todos.`}
              </p>
            )}
          </section>
        )}
      />
    </main>
  )
}
