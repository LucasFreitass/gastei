import Dexie, { type Table } from 'dexie'
import type {
  Ajustes,
  Chave,
  Conta,
  Gasto,
  MesAntigo,
  Recebido,
  Registro,
} from '../dominio/tipos.ts'

/** Uma mudança feita no aparelho, no mesmo formato que o servidor recebe. */
export type Mudanca =
  | { tabela: 'contas'; acao: 'gravar'; dados: Conta }
  | { tabela: 'contas'; acao: 'apagar'; dados: Pick<Conta, 'id'> }
  | { tabela: 'registros'; acao: 'gravar'; dados: Registro }
  | { tabela: 'registros'; acao: 'apagar'; dados: Pick<Registro, 'conta' | 'mes'> }
  | { tabela: 'gastos'; acao: 'gravar'; dados: Gasto }
  | { tabela: 'gastos'; acao: 'apagar'; dados: Pick<Gasto, 'id'> }
  | { tabela: 'recebidos'; acao: 'apagar'; dados: Pick<Recebido, 'id'> }
  | { tabela: 'ajustes'; acao: 'gravar'; dados: Ajustes }

export interface Sessao {
  pessoa: string
  email: string
  ultimaSincronia: number | null
  /** Para onde vão os avisos deste aparelho. Só existe com eles ligados. */
  aparelho?: string
}

/** Cópia local dos dados e a fila do que ainda não chegou à nuvem. */
export class Banco extends Dexie {
  contas!: Table<Conta, string>
  registros!: Table<Registro, [conta: string, mes: string]>
  gastos!: Table<Gasto, string>
  ajustes!: Table<Ajustes, number>
  recebidos!: Table<Recebido, string>
  chave!: Table<Chave, number>
  historico!: Table<MesAntigo, string>
  pendencias!: Table<{ ordem?: number; mudanca: Mudanca }, number>
  sessao!: Table<Sessao, number>

  constructor(nome: string) {
    super(nome)
    this.version(1).stores({
      contas: 'id',
      registros: '[conta+mes], mes, conta',
      gastos: 'id, data',
      // Tabelas de uma linha só, sempre na chave 1.
      ajustes: '',
      sessao: '',
      pendencias: '++ordem',
    })
    this.version(2).stores({ recebidos: 'id, recebidoEm', chave: '' })
    this.version(3).stores({ gastos: 'id, data, [fatura.conta+fatura.mes]', historico: 'mes' })
  }
}

export const UNICA = 1

/** Grava no aparelho e põe na fila, tudo ou nada. Não espera a internet. */
export async function mudar(banco: Banco, ...mudancas: Mudanca[]): Promise<void> {
  await banco.transaction('rw', banco.tables, async () => {
    for (const mudanca of mudancas) await aplicar(banco, mudanca)
    await banco.pendencias.bulkAdd(mudancas.map((mudanca) => ({ mudanca })))
  })
}

export async function aplicar(banco: Banco, { tabela, acao, dados }: Mudanca): Promise<void> {
  if (tabela === 'ajustes') {
    await banco.ajustes.put(dados, UNICA)
  } else if (acao === 'gravar') {
    await banco.table(tabela).put(dados)
  } else if (tabela === 'registros') {
    await banco.registros.delete([dados.conta, dados.mes])
  } else {
    await banco.table(tabela).delete(dados.id)
    if (tabela === 'contas') await banco.registros.where({ conta: dados.id }).delete()
  }
}

export async function esvaziar(banco: Banco): Promise<void> {
  await banco.transaction('rw', banco.tables, () =>
    Promise.all(banco.tables.map((tabela) => tabela.clear())),
  )
}
