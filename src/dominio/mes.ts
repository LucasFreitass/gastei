import type { Centavos, ContaDoMes, Data, Gasto, Mes } from './tipos.ts'

export type Aviso = 'tranquilo' | 'atencao' | 'estourou'

export interface ResumoDoMes {
  fixo: Centavos
  diaADia: Centavos
  total: Centavos
  limite: Centavos
  limiteDiaADia: Centavos
  faltaPagar: Centavos
  aviso: Aviso
}

interface Entrada {
  mes: Mes
  contas: ContaDoMes[]
  gastos: Gasto[]
  limiteDiaADia: Centavos
}

const somar = (valores: Centavos[]) => valores.reduce((total, valor) => total + valor, 0)

/**
 * Responde "quanto já gastei no mês?".
 *
 * As contas fixas contam desde o dia 1, mesmo antes de pagas, porque esse
 * dinheiro já está comprometido. A fatura do cartão não entra na soma: as
 * compras dela já contaram, cada uma no seu dia.
 */
export function resumirMes({ mes, contas, gastos, limiteDiaADia }: Entrada): ResumoDoMes {
  const contasDoMes = contas.filter((conta) => conta.vencimento.startsWith(mes))
  const gastosDoMes = gastos.filter((gasto) => gasto.data.startsWith(mes))

  const parcelas = gastosDoMes.filter((gasto) => gasto.parcela)
  const avulsos = gastosDoMes.filter((gasto) => !gasto.parcela)

  const fixo = somar([...contasDoMes, ...parcelas].map((item) => item.valor))
  const diaADia = somar(avulsos.map((gasto) => gasto.valor))

  return {
    fixo,
    diaADia,
    total: fixo + diaADia,
    limite: fixo + limiteDiaADia,
    limiteDiaADia,
    faltaPagar: somar(contasDoMes.filter((conta) => !conta.pagaEm).map((conta) => conta.valor)),
    aviso: avisar(diaADia, limiteDiaADia),
  }
}

function avisar(gasto: Centavos, limite: Centavos): Aviso {
  if (gasto >= limite) return 'estourou'
  if (gasto >= limite * 0.8) return 'atencao'
  return 'tranquilo'
}

/** Quanto do mês já passou, de 0 a 1, contando o dia de hoje. */
export function parteDoMes(hoje: Data): number {
  const [ano = 0, mes = 1, dia = 1] = hoje.split('-').map(Number)
  const diasNoMes = new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  return dia / diasNoMes
}
