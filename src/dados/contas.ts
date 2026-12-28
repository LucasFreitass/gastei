import { mesDe } from '../dominio/datas.ts'
import type { ContaDoMes, Data } from '../dominio/tipos.ts'
import { type Banco, mudar } from './banco.ts'

/** Guarda o valor junto com o pagamento: mudar a conta depois não altera o que foi pago. */
export async function pagar(banco: Banco, conta: ContaDoMes, dia: Data): Promise<void> {
  const mes = mesDe(conta.vencimento)
  const { id, valor, fechada } = conta
  const dados = { conta: id, mes, valor, pagaEm: dia, fechada }
  await mudar(banco, { tabela: 'registros', acao: 'gravar', dados })
}

/** Volta a conta ao que era antes de paga, mantendo o valor próprio do mês, se houver. */
export async function desfazerPagamento(banco: Banco, conta: ContaDoMes): Promise<void> {
  const { id, fechada, aConfirmar } = conta
  const mes = mesDe(conta.vencimento)
  const previsto = Math.max((await banco.contas.get(id))?.valor ?? 0, aConfirmar)
  // As compras sem arquivo voltam a ser somadas, então saem do valor guardado.
  const dados = { conta: id, mes, valor: conta.valor - aConfirmar, pagaEm: null, fechada }
  await mudar(
    banco,
    conta.valor === previsto && !fechada
      ? { tabela: 'registros', acao: 'apagar', dados: { conta: id, mes } }
      : { tabela: 'registros', acao: 'gravar', dados },
  )
}
