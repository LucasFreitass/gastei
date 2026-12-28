import { mesmaFatura } from './contas.ts'
import { dataNoMes, diasEntre, mesDe } from './datas.ts'
import type { Data, FaturaDoGasto, Gasto, LinhaDaFatura, Mes, Parcela } from './tipos.ts'

export interface Conciliacao {
  /** Compras da fatura que já estavam anotadas. */
  casados: { linha: LinhaDaFatura; gasto: Gasto }[]
  /** Compras da fatura que ninguém anotou: entram como gastos novos. */
  novas: LinhaDaFatura[]
  /** Gastos no cartão que deveriam estar na fatura e não estão: vão para "conferir". */
  semPar: Gasto[]
}

const TOLERANCIA_EM_DIAS = 3
/** Uma compra pode levar dois dias para aparecer na fatura aberta. */
const ATRASO_EM_DIAS = 2

const mesmaParcela = (a: Parcela | null, b: Parcela | null) =>
  a?.numero === b?.numero && a?.total === b?.total

/**
 * A fatura traz cada parcela com a data da compra, que pode ser de meses atrás.
 * O gasto conta no mês da fatura, então a parcela passa para o dia 1 dele.
 */
export function datarParcelas(linhas: LinhaDaFatura[], mes: Mes): LinhaDaFatura[] {
  return linhas.map((linha) =>
    linha.parcela && mesDe(linha.data) !== mes ? { ...linha, data: dataNoMes(mes, 1) } : linha,
  )
}

/**
 * Junta a fatura com o que já foi anotado, sem duplicar nem engolir compras.
 *
 * Cada linha da fatura casa com um único gasto. Assim, dois pedágios de mesmo
 * valor no mesmo dia continuam sendo dois, e importar a mesma fatura de novo
 * não cria nada.
 *
 * Um gasto que já veio em outra fatura só casa com uma linha idêntica. É o caso
 * de quem importou na conta errada e importa de novo na certa. Uma compra
 * parecida em outro cartão é outra compra. O que ainda não veio em nenhuma pode
 * casar em qualquer mês do mesmo cartão, porque o mês dele é só uma previsão.
 */
export function conciliar(
  fatura: LinhaDaFatura[],
  gastos: Gasto[],
  desta: FaturaDoGasto | null,
): Conciliacao {
  const noCartao = gastos.filter((gasto) => gasto.meio === 'cartao')
  const deOutra = ({ fatura }: Gasto) =>
    desta !== null &&
    fatura !== null &&
    (fatura.mes === null ? fatura.conta !== desta.conta : !mesmaFatura(fatura, desta))

  const candidatos = fatura
    .flatMap((linha) =>
      noCartao
        .filter((gasto) => gasto.valor === linha.valor)
        .map((gasto) => ({
          linha,
          gasto,
          dias: Math.abs(diasEntre(linha.data, gasto.data)),
          igual: mesmaParcela(linha.parcela, gasto.parcela),
          outra: deOutra(gasto),
        })),
    )
    .filter(
      ({ linha, gasto, dias, igual, outra }) =>
        !outra || (dias === 0 && igual && linha.loja === gasto.loja),
    )
    // Duas parcelas diferentes nunca são a mesma. Sem parcela anotada, podem ser.
    .filter(({ linha, gasto, dias, igual }) => {
      return dias <= TOLERANCIA_EM_DIAS && (igual || !linha.parcela || !gasto.parcela)
    })
    .sort(
      (a, b) =>
        Number(a.outra) - Number(b.outra) || Number(b.igual) - Number(a.igual) || a.dias - b.dias,
    )

  const linhasUsadas = new Set<LinhaDaFatura>()
  const gastosUsados = new Set<Gasto>()
  const casados: Conciliacao['casados'] = []

  for (const { linha, gasto } of candidatos) {
    if (linhasUsadas.has(linha) || gastosUsados.has(gasto)) continue
    linhasUsadas.add(linha)
    gastosUsados.add(gasto)
    casados.push({ linha, gasto })
  }

  const noPeriodo = periodoDe(fatura)
  const deveriaEstar = (gasto: Gasto) => {
    // Estava nesta fatura na última importação e não está mais.
    if (gasto.fatura?.mes) return desta !== null && mesmaFatura(gasto.fatura, desta)
    // O que veio de um arquivo já foi confirmado por ele, que pode ser de outro cartão.
    return gasto.origem !== 'importacao' && !deOutra(gasto) && noPeriodo(gasto.data)
  }
  return {
    casados,
    novas: fatura.filter((linha) => !linhasUsadas.has(linha)),
    semPar: noCartao.filter((gasto) => !gastosUsados.has(gasto) && deveriaEstar(gasto)),
  }
}

/** Fora do período das compras à vista, o gasto pode estar em outra fatura. */
function periodoDe(fatura: LinhaDaFatura[]): (data: Data) => boolean {
  const datas = fatura
    .filter((linha) => !linha.parcela)
    .map((linha) => linha.data)
    .sort()
  const [primeira, ultima] = [datas[0], datas.at(-1)]
  if (!primeira || !ultima) return () => false
  return (data) => data >= primeira && diasEntre(data, ultima) >= ATRASO_EM_DIAS
}
