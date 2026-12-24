import type { Centavos, ContaDoMes, Gasto, Mes } from './tipos.ts'

export type Aviso = 'tranquilo' | 'atencao' | 'estourou'

export interface ResumoDoMes {
  fixo: Centavos
  diaADia: Centavos
  total: Centavos
  faltaPagar: Centavos
  /** Nulos enquanto a pessoa não escolhe um limite. */
  limite: Centavos | null
  aviso: Aviso | null
}

interface Entrada {
  mes: Mes
  contas: ContaDoMes[]
  gastos: Gasto[]
  limiteDiaADia: Centavos | null
}

/** Parcelas e assinaturas já estavam decididas antes de o mês começar. */
const ehPrevisto = (gasto: Gasto) => gasto.parcela !== null || gasto.categoria === 'Assinaturas'

const somar = (valores: Centavos[]) => valores.reduce((total, valor) => total + valor, 0)

/**
 * Responde "quanto já gastei no mês?".
 *
 * As contas fixas contam desde o dia 1, mesmo antes de pagas, porque esse
 * dinheiro já está comprometido. A fatura do cartão aparece no que falta pagar,
 * mas não no total: as compras dela já contaram, cada uma no seu dia.
 */
export function resumirMes({ mes, contas, gastos, limiteDiaADia }: Entrada): ResumoDoMes {
  const fixas = contas.filter((conta) => conta.tipo === 'fixa')
  const gastosDoMes = gastos.filter((gasto) => gasto.data.startsWith(mes))

  const [avulsos = [], previstos = []] = [false, true].map((previsto) =>
    gastosDoMes.filter((gasto) => ehPrevisto(gasto) === previsto),
  )

  const fixo = somar([...fixas, ...previstos].map((item) => item.valor))
  const diaADia = somar(avulsos.map((gasto) => gasto.valor))

  return {
    fixo,
    diaADia,
    total: fixo + diaADia,
    faltaPagar: somar(contas.filter((conta) => !conta.pagaEm).map((conta) => conta.valor)),
    limite: limiteDiaADia === null ? null : fixo + limiteDiaADia,
    aviso: limiteDiaADia === null ? null : avisar(diaADia, limiteDiaADia),
  }
}

function avisar(gasto: Centavos, limite: Centavos): Aviso {
  if (gasto >= limite) return 'estourou'
  if (gasto >= limite * 0.8) return 'atencao'
  return 'tranquilo'
}
