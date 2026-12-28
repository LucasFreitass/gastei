import { mesDe } from '../dominio/datas.ts'
import { contaDaParte, idDaParte } from '../dominio/entradas.ts'
import type { ContaDoMes, Data, Parte } from '../dominio/tipos.ts'
import { lerAjustes } from './ajustes.ts'
import { type Banco, type Mudanca, mudar } from './banco.ts'
import { desfazerPagamento } from './contas.ts'

/** O recebimento e a conta com a parte separada, se a pessoa separa alguma. */
export function recebimento(entrada: ContaDoMes, dia: Data, separar: Parte | null): Mudanca[] {
  const { id, valor, vencimento } = entrada
  const parte = separar && contaDaParte(entrada, separar)
  return [
    {
      tabela: 'registros',
      acao: 'gravar',
      dados: { conta: id, mes: mesDe(vencimento), valor, pagaEm: dia, fechada: false },
    },
    ...(parte ? [{ tabela: 'contas', acao: 'gravar', dados: parte } as const] : []),
  ]
}

export async function receber(banco: Banco, entrada: ContaDoMes, dia: Data): Promise<void> {
  const { separar } = await lerAjustes(banco)
  await mudar(banco, ...recebimento(entrada, dia, separar))
}

/** Volta atrás. A parte separada some junto, a não ser que já tenha sido paga. */
export async function desfazerRecebimento(banco: Banco, entrada: ContaDoMes): Promise<void> {
  const mes = mesDe(entrada.vencimento)
  const id = idDaParte(entrada.id, mes)
  const paga = (await banco.registros.get([id, mes]))?.pagaEm
  await desfazerPagamento(banco, entrada)
  if (!paga && (await banco.contas.get(id))) {
    await mudar(banco, { tabela: 'contas', acao: 'apagar', dados: { id } })
  }
}
