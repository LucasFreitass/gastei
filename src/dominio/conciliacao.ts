import type { Data, Gasto, LinhaDaFatura } from './tipos.ts'

export interface Conciliacao {
  /** Compras da fatura que já estavam anotadas. */
  casados: { linha: LinhaDaFatura; gasto: Gasto }[]
  /** Compras da fatura que ninguém anotou: entram como gastos novos. */
  novas: LinhaDaFatura[]
  /** Gastos no cartão que não apareceram na fatura: vão para "conferir". */
  semPar: Gasto[]
}

const TOLERANCIA_EM_DIAS = 3
const UM_DIA = 24 * 60 * 60 * 1000

const distancia = (a: Data, b: Data) => Math.abs(Date.parse(a) - Date.parse(b)) / UM_DIA

/**
 * Junta a fatura com o que já foi anotado, sem duplicar nem engolir compras.
 *
 * Cada linha da fatura casa com um único gasto. Assim, dois pedágios de mesmo
 * valor no mesmo dia continuam sendo dois, e importar a mesma fatura de novo
 * não cria nada.
 */
export function conciliar(fatura: LinhaDaFatura[], gastos: Gasto[]): Conciliacao {
  const noCartao = gastos.filter((gasto) => gasto.meio === 'cartao')

  const candidatos = fatura
    .flatMap((linha) =>
      noCartao
        .filter((gasto) => gasto.valor === linha.valor)
        .map((gasto) => ({ linha, gasto, dias: distancia(linha.data, gasto.data) })),
    )
    .filter(({ dias }) => dias <= TOLERANCIA_EM_DIAS)
    .sort((a, b) => a.dias - b.dias)

  const linhasUsadas = new Set<LinhaDaFatura>()
  const gastosUsados = new Set<Gasto>()
  const casados: Conciliacao['casados'] = []

  for (const { linha, gasto } of candidatos) {
    if (linhasUsadas.has(linha) || gastosUsados.has(gasto)) continue
    linhasUsadas.add(linha)
    gastosUsados.add(gasto)
    casados.push({ linha, gasto })
  }

  return {
    casados,
    novas: fatura.filter((linha) => !linhasUsadas.has(linha)),
    semPar: noCartao.filter((gasto) => !gastosUsados.has(gasto)),
  }
}
