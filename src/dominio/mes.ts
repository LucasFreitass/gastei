import { somar } from './dinheiro.ts'
import { minhaParte } from './divisao.ts'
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

/**
 * Responde "quanto já gastei no mês?".
 *
 * As contas fixas contam desde o dia 1, mesmo antes de pagas, porque esse
 * dinheiro já está comprometido. A fatura do cartão aparece no que falta pagar,
 * mas não no total: as compras dela já contaram, cada uma no seu dia. De um
 * gasto dividido, só entra a minha parte.
 */
export function resumirMes({ mes, contas, gastos, limiteDiaADia }: Entrada): ResumoDoMes {
  const fixas = contas.filter((conta) => conta.tipo === 'fixa')
  const gastosDoMes = gastos.filter((gasto) => gasto.data.startsWith(mes))

  const [avulsos = [], previstos = []] = [false, true].map((previsto) =>
    gastosDoMes.filter((gasto) => ehPrevisto(gasto) === previsto),
  )

  const fixo = somar(fixas) + somar(previstos, minhaParte)
  const diaADia = somar(avulsos, minhaParte)

  return {
    fixo,
    diaADia,
    total: fixo + diaADia,
    faltaPagar: somar(contas.filter((conta) => !conta.pagaEm)),
    limite: limiteDiaADia === null ? null : fixo + limiteDiaADia,
    aviso: limiteDiaADia === null ? null : avisar(diaADia, limiteDiaADia),
  }
}

function avisar(gasto: Centavos, limite: Centavos): Aviso {
  if (gasto >= limite) return 'estourou'
  if (gasto >= limite * 0.8) return 'atencao'
  return 'tranquilo'
}
