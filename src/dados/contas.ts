import { mesDe } from '../dominio/datas.ts'
import type { ContaDoMes, Data } from '../dominio/tipos.ts'
import { type Banco, mudar } from './banco.ts'

/** Guarda o valor junto com o pagamento: mudar a conta depois não altera o que foi pago. */
export async function pagar(banco: Banco, conta: ContaDoMes, dia: Data): Promise<void> {
  const mes = mesDe(conta.vencimento)
  const dados = { conta: conta.id, mes, valor: conta.valor, pagaEm: dia }
  await mudar(banco, { tabela: 'registros', acao: 'gravar', dados })
}

/** Volta a conta ao que era antes de paga, mantendo o valor próprio do mês, se houver. */
export async function desfazerPagamento(banco: Banco, conta: ContaDoMes): Promise<void> {
  const { id, valor } = conta
  const mes = mesDe(conta.vencimento)
  const valorPadrao = (await banco.contas.get(id))?.valor
  await mudar(
    banco,
    valor === valorPadrao
      ? { tabela: 'registros', acao: 'apagar', dados: { conta: id, mes } }
      : { tabela: 'registros', acao: 'gravar', dados: { conta: id, mes, valor, pagaEm: null } },
  )
}
