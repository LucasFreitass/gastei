import { mesDe } from '../dominio/datas.ts'
import type { Centavos, ContaDoMes, Gasto } from '../dominio/tipos.ts'
import { type Banco, type Mudanca, mudar } from './banco.ts'

export interface Importacao {
  novos: Gasto[]
  /** Anotados por engano: a pessoa conferiu e mandou apagar. */
  apagar: Gasto[]
  /** A conta desta fatura, que passa a ter o valor dela. */
  conta: ContaDoMes | null
  total: Centavos
}

/** Grava a fatura conferida, tudo ou nada. */
export async function importar(banco: Banco, importacao: Importacao): Promise<void> {
  const { novos, apagar, conta, total } = importacao
  const mudancas: Mudanca[] = [
    ...novos.map((dados): Mudanca => ({ tabela: 'gastos', acao: 'gravar', dados })),
    ...apagar.map(({ id }): Mudanca => ({ tabela: 'gastos', acao: 'apagar', dados: { id } })),
  ]
  // O valor de uma conta paga é o que foi pago, e não muda mais.
  if (conta && !conta.pagaEm && conta.valor !== total) {
    const dados = { conta: conta.id, mes: mesDe(conta.vencimento), valor: total, pagaEm: null }
    mudancas.push({ tabela: 'registros', acao: 'gravar', dados })
  }
  if (mudancas.length > 0) await mudar(banco, ...mudancas)
}
