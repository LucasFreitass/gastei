import type { Ajustes, Conta, Gasto, Registro } from '../dominio/tipos.ts'
import { aplicar, type Banco, type Mudanca, UNICA } from './banco.ts'

export interface Estado {
  contas: Conta[]
  registros: Registro[]
  gastos: Gasto[]
  ajustes: Ajustes | null
}

export interface Nuvem {
  /** Grava as mudanças e devolve como tudo ficou. Repetir o envio é seguro. */
  sincronizar(mudancas: Mudanca[]): Promise<Estado>
}

/**
 * Envia a fila e troca a cópia local pelo que está na nuvem.
 *
 * O que a pessoa anotou enquanto o envio estava no ar é reaplicado por cima da
 * resposta, para não sumir da tela, e segue na fila para a próxima vez.
 */
export async function sincronizar(nuvem: Nuvem, banco: Banco): Promise<void> {
  const enviadas = await banco.pendencias.orderBy('ordem').toArray()
  const estado = await nuvem.sincronizar(enviadas.map(({ mudanca }) => mudanca))

  await banco.transaction('rw', banco.tables, async () => {
    await banco.pendencias.bulkDelete(enviadas.map(({ ordem }) => ordem as number))
    const { contas, registros, gastos, ajustes } = banco
    await Promise.all([contas.clear(), registros.clear(), gastos.clear(), ajustes.clear()])
    await contas.bulkPut(estado.contas)
    await registros.bulkPut(estado.registros)
    await gastos.bulkPut(estado.gastos)
    if (estado.ajustes) await ajustes.put(estado.ajustes, UNICA)

    for (const { mudanca } of await banco.pendencias.orderBy('ordem').toArray()) {
      await aplicar(banco, mudanca)
    }
    const sessao = await banco.sessao.get(UNICA)
    if (sessao) await banco.sessao.put({ ...sessao, ultimaSincronia: Date.now() }, UNICA)
  })
}
