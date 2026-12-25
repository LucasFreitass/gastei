import { contasDoMes } from './contas.ts'
import { mesDe, somarMeses } from './datas.ts'
import { resumirMes } from './mes.ts'
import type { Centavos, Conta, Gasto, Mes, MesAntigo, Registro } from './tipos.ts'

export interface TotalDoMes {
  mes: Mes
  total: Centavos
  /** O mês é anterior ao app: só o total é conhecido. */
  antigo: boolean
}

interface Entrada {
  contas: Conta[]
  registros: Registro[]
  gastos: Gasto[]
  historico: MesAntigo[]
}

/** Os 12 meses que terminam em um mês, do mais antigo ao mais novo. */
export const dozeMesesAte = (fim: Mes): Mes[] =>
  Array.from({ length: 12 }, (_, i) => somarMeses(fim, i - 11))

/** O total de cada mês em que há algo anotado, como a tela do mês mostra. */
export function totaisPorMes(entrada: Entrada, meses: Mes[]): TotalDoMes[] {
  const antigos = new Map(entrada.historico.map(({ mes, total }) => [mes, total]))
  const gastosPorMes = Map.groupBy(entrada.gastos, ({ data }) => mesDe(data))

  return meses.flatMap((mes): TotalDoMes[] => {
    const antigo = antigos.get(mes)
    if (antigo !== undefined) return [{ mes, total: antigo, antigo: true }]

    const contas = contasDoMes(entrada.contas, entrada.registros, mes)
    const gastos = gastosPorMes.get(mes) ?? []
    if (contas.length + gastos.length === 0) return []
    const { total } = resumirMes({ mes, contas, gastos, limiteDiaADia: null })
    return [{ mes, total, antigo: false }]
  })
}

/** A média dos meses que já terminaram. O atual ainda vai crescer, então fica de fora. */
export function mediaDosFechados(totais: TotalDoMes[], mesAtual: Mes): Centavos | null {
  const fechados = totais.filter(({ mes }) => mes < mesAtual)
  if (fechados.length === 0) return null
  return Math.round(fechados.reduce((soma, { total }) => soma + total, 0) / fechados.length)
}
