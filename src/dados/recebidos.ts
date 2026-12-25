import { aprender, categorizar } from '../dominio/categorias.ts'
import { lerCompra } from '../dominio/compra.ts'
import type { Gasto, Recebido } from '../dominio/tipos.ts'
import { type Banco, type Mudanca, mudar } from './banco.ts'

/** Troca um texto recebido pelo gasto dele. */
export const trocarPorGasto = ({ id }: Recebido, dados: Gasto): Mudanca[] => [
  { tabela: 'gastos', acao: 'gravar', dados },
  { tabela: 'recebidos', acao: 'apagar', dados: { id } },
]

/**
 * Anota as compras que dá para ler com certeza. O gasto usa o id do texto: se
 * dois aparelhos fizerem isso ao mesmo tempo, o resultado é um gasto só.
 */
export async function anotarRecebidos(banco: Banco): Promise<void> {
  const recebidos = await banco.recebidos.toArray()
  if (recebidos.length === 0) return

  const aprendidas = aprender(await banco.gastos.toArray())
  const mudancas = recebidos.flatMap((recebido) => {
    const compra = lerCompra(recebido)
    if (!compra) return []
    return trocarPorGasto(recebido, {
      ...compra,
      id: recebido.id,
      categoria: categorizar(compra.loja, aprendidas),
      origem: 'automacao',
      meio: 'cartao',
      parcela: null,
      fatura: null,
      divisao: null,
    })
  })
  if (mudancas.length > 0) await mudar(banco, ...mudancas)
}
