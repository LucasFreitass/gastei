import type {
  Ajustes,
  Chave,
  Conta,
  Gasto,
  MesAntigo,
  Recebido,
  Registro,
} from '../dominio/tipos.ts'
import { aplicar, type Banco, type Mudanca, UNICA } from './banco.ts'
import { anotarRecebidos } from './recebidos.ts'

export interface Estado {
  contas: Conta[]
  registros: Registro[]
  gastos: Gasto[]
  ajustes: Ajustes | null
  recebidos: Recebido[]
  chave: Chave | null
  historico: MesAntigo[]
}

export interface Nuvem {
  /** Grava as mudanças e devolve como tudo ficou. Repetir o envio é seguro. */
  sincronizar(mudancas: Mudanca[]): Promise<Estado>
}

/**
 * Envia a fila e troca a cópia local pelo que está na nuvem.
 *
 * O que a pessoa anotou enquanto o envio estava no ar é reaplicado por cima da
 * resposta, para não sumir da tela, e segue na fila para a próxima vez. As
 * compras que a automação entregou viram gastos e entram na mesma fila.
 */
export async function sincronizar(nuvem: Nuvem, banco: Banco): Promise<void> {
  const enviadas = await banco.pendencias.orderBy('ordem').toArray()
  const estado = await nuvem.sincronizar(enviadas.map(({ mudanca }) => mudanca))

  await banco.transaction('rw', banco.tables, async () => {
    await banco.pendencias.bulkDelete(enviadas.map(({ ordem }) => ordem as number))
    const { contas, registros, gastos, ajustes, recebidos, chave, historico } = banco
    const copias = [contas, registros, gastos, ajustes, recebidos, chave, historico]
    await Promise.all(copias.map((tabela) => tabela.clear()))
    await contas.bulkPut(estado.contas)
    await registros.bulkPut(estado.registros)
    await gastos.bulkPut(estado.gastos)
    await recebidos.bulkPut(estado.recebidos)
    await historico.bulkPut(estado.historico)
    if (estado.ajustes) await ajustes.put(estado.ajustes, UNICA)
    if (estado.chave) await chave.put(estado.chave, UNICA)

    for (const { mudanca } of await banco.pendencias.orderBy('ordem').toArray()) {
      await aplicar(banco, mudanca)
    }
    await anotarRecebidos(banco)
    const sessao = await banco.sessao.get(UNICA)
    if (sessao) await banco.sessao.put({ ...sessao, ultimaSincronia: Date.now() }, UNICA)
  })
}
