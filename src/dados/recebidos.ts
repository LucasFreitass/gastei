import { aprender } from '../dominio/categorias.ts'
import { gastoDoRecebido } from '../dominio/compra.ts'
import type { Gasto, Recebido } from '../dominio/tipos.ts'
import { type Banco, type Mudanca, mudar } from './banco.ts'

/** Troca um texto recebido pelo gasto dele. */
export const trocarPorGasto = ({ id }: Recebido, dados: Gasto): Mudanca[] => [
  { tabela: 'gastos', acao: 'gravar', dados },
  { tabela: 'recebidos', acao: 'apagar', dados: { id } },
]

/**
 * Anota as compras que dá para ler com certeza. Se dois aparelhos fizerem isso
 * ao mesmo tempo, o resultado é um gasto só.
 */
export async function anotarRecebidos(banco: Banco): Promise<void> {
  const recebidos = await banco.recebidos.toArray()
  if (recebidos.length === 0) return

  const aprendidas = aprender(await banco.gastos.toArray())
  const contas = await banco.contas.toArray()
  const mudancas = recebidos.flatMap((recebido) => {
    const gasto = gastoDoRecebido(recebido, aprendidas, contas)
    return gasto ? trocarPorGasto(recebido, gasto) : []
  })
  if (mudancas.length > 0) await mudar(banco, ...mudancas)
}
