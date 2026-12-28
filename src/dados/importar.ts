import { faturaDe, mesmaFatura } from '../dominio/contas.ts'
import type { Centavos, ContaDoMes, Gasto } from '../dominio/tipos.ts'
import { type Banco, type Mudanca, mudar } from './banco.ts'

export interface Importacao {
  novos: Gasto[]
  /** Já estavam anotados e agora ficam ligados a esta fatura. */
  casados: Gasto[]
  /** Anotados por engano: a pessoa conferiu e mandou apagar. */
  apagar: Gasto[]
  /** A conta desta fatura, que passa a ter o valor e as compras dela. */
  conta: ContaDoMes | null
  total: Centavos
  /** A fatura não muda mais: o que não veio nela é da próxima. */
  fechada: boolean
}

/** Grava a fatura conferida, tudo ou nada. */
export async function importar(banco: Banco, importacao: Importacao): Promise<void> {
  const { novos, casados, apagar, conta } = importacao
  const fatura = conta && faturaDe(conta)
  const ligar = fatura ? casados.filter((gasto) => !mesmaFatura(gasto.fatura, fatura)) : []
  const mudancas: Mudanca[] = [
    ...[...novos, ...ligar].map(
      (gasto): Mudanca => ({ tabela: 'gastos', acao: 'gravar', dados: { ...gasto, fatura } }),
    ),
    ...apagar.map(({ id }): Mudanca => ({ tabela: 'gastos', acao: 'apagar', dados: { id } })),
  ]
  if (fatura && conta) {
    // O valor de uma conta paga é o que foi pago, e não muda mais.
    const valor = conta.pagaEm ? conta.valor : importacao.total
    const fechada = conta.fechada || importacao.fechada
    if (valor !== conta.valor || fechada !== conta.fechada) {
      const dados = { ...fatura, valor, pagaEm: conta.pagaEm, fechada }
      mudancas.push({ tabela: 'registros', acao: 'gravar', dados })
    }
  }
  if (mudancas.length > 0) await mudar(banco, ...mudancas)
}
