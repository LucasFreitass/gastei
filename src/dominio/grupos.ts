import { normalizar } from './categorias.ts'
import { somar } from './dinheiro.ts'
import type { Medida } from './divisao.ts'
import type { Centavos, Gasto } from './tipos.ts'

export type Agrupamento = 'dia' | 'categoria' | 'loja'

export interface Grupo {
  chave: string
  total: Centavos
  gastos: Gasto[]
}

const CHAVES: Record<Agrupamento, (gasto: Gasto) => string> = {
  dia: (gasto) => gasto.data,
  categoria: (gasto) => gasto.categoria,
  // "POSTO 01" e "Posto 02" são a mesma loja.
  loja: (gasto) => normalizar(gasto.loja) || gasto.loja,
}

/** Dias do mais recente ao mais antigo; categorias e lojas, da maior soma à menor. */
export function agrupar(gastos: Gasto[], por: Agrupamento, quanto: Medida): Grupo[] {
  const grupos = Map.groupBy(
    gastos.toSorted((a, b) => b.data.localeCompare(a.data)),
    CHAVES[por],
  )
  const lista = [...grupos].map(([chave, doGrupo]) => ({
    chave,
    total: somar(doGrupo, quanto),
    gastos: doGrupo,
  }))
  return por === 'dia' ? lista : lista.sort((a, b) => b.total - a.total)
}

const simplificar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

/** Procura na descrição de cada item, sem ligar para acentos. */
export function buscar<T>(itens: T[], texto: string, descrever: (item: T) => string): T[] {
  const procurado = simplificar(texto)
  return itens.filter((item) => simplificar(descrever(item)).includes(procurado))
}
