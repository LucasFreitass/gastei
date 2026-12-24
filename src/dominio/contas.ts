import { dataNoMes, mesesEntre, somarMeses } from './datas.ts'
import type { Conta, ContaDoMes, Mes, Parcela, Registro } from './tipos.ts'

/** As contas que valem em um mês, da que vence primeiro para a última. */
export function contasDoMes(contas: Conta[], registros: Registro[], mes: Mes): ContaDoMes[] {
  const doMes = new Map(registros.filter((r) => r.mes === mes).map((r) => [r.conta, r]))

  return contas
    .filter((conta) => conta.desde <= mes && (conta.ate === null || mes <= conta.ate))
    .map((conta) => {
      const registro = doMes.get(conta.id)
      return {
        id: conta.id,
        nome: conta.nome,
        tipo: conta.tipo,
        valor: registro?.valor ?? conta.valor,
        vencimento: dataNoMes(mes, conta.dia),
        pagaEm: registro?.pagaEm ?? null,
        parcela: parcelaNoMes(conta, mes),
      }
    })
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.nome.localeCompare(b.nome))
}

export function parcelaNoMes(conta: Conta, mes: Mes): Parcela | null {
  if (conta.parcelas === null || conta.ate === null) return null
  return { numero: conta.parcelas - mesesEntre(mes, conta.ate), total: conta.parcelas }
}

/** Em que mês termina um parcelamento que hoje está na parcela informada. */
export const mesDaUltimaParcela = (mes: Mes, { numero, total }: Parcela): Mes =>
  somarMeses(mes, total - numero)
