import { normalizar } from './categorias.ts'
import type { Centavos, Divisao, Gasto, LinhaDaFatura } from './tipos.ts'

/** Quanto de um gasto entra em uma soma. */
export type Medida = (gasto: Gasto) => Centavos

/** O que conta no mês. O resto alguém devolve. */
export const minhaParte: Medida = ({ valor, divisao }) => divisao?.minhaParte ?? valor

/** O que saiu da conta ou entrou na fatura. */
export const valorInteiro: Medida = ({ valor }) => valor

export const parteDosOutros: Medida = (gasto) => gasto.valor - minhaParte(gasto)

export const faltaDevolver = ({ divisao }: Gasto): boolean => Boolean(divisao && !divisao.devolvida)

/** Meio a meio. O centavo que sobra fica comigo. */
export const metade = (valor: Centavos): Centavos => Math.ceil(valor / 2)

/** Uma parcela nova segue a divisão da parcela anterior da mesma compra. */
export function herdarDivisao(linha: LinhaDaFatura, gastos: Gasto[]): Divisao | null {
  const { parcela, valor, loja } = linha
  if (!parcela) return null
  const anterior = gastos
    .filter(
      (gasto) =>
        gasto.parcela?.total === parcela.total &&
        gasto.parcela.numero < parcela.numero &&
        gasto.valor === valor &&
        normalizar(gasto.loja) === normalizar(loja),
    )
    .sort((a, b) => (b.parcela?.numero ?? 0) - (a.parcela?.numero ?? 0))[0]
  return anterior?.divisao ? { ...anterior.divisao, devolvida: false } : null
}
