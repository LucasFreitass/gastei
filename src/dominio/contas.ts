import { dataNoMes, mesDe, mesesEntre, somarMeses } from './datas.ts'
import type { Conta, ContaDoMes, Data, FaturaDoGasto, Mes, Parcela, Registro } from './tipos.ts'

const ULTIMO_DIA_DO_ACERTO = 15

/**
 * Em que mês vence a conta de um mês. A que vence na primeira quinzena fecha o
 * mês anterior: o que se gasta em dezembro é pago no começo de janeiro.
 */
export const mesDoVencimento = (dia: number, mes: Mes): Mes =>
  dia <= ULTIMO_DIA_DO_ACERTO ? somarMeses(mes, 1) : mes

/** O caminho de volta: a que mês pertence o que vence em uma data. */
export function mesQueFecha(vencimento: Data): Mes {
  const mes = mesDe(vencimento)
  return Number(vencimento.slice(8, 10)) <= ULTIMO_DIA_DO_ACERTO ? somarMeses(mes, -1) : mes
}

/** Como as compras apontam para a fatura em que vieram. */
export const faturaDe = ({ id, vencimento }: ContaDoMes): FaturaDoGasto => ({
  conta: id,
  mes: mesDe(vencimento),
})

export const mesmaFatura = (a: FaturaDoGasto | null, b: FaturaDoGasto | null): boolean =>
  a?.conta === b?.conta && a?.mes === b?.mes

/** As contas a pagar de um mês, da que vence primeiro para a última. */
export const contasDoMes = (contas: Conta[], registros: Registro[], mes: Mes): ContaDoMes[] =>
  montar(
    contas.filter(({ tipo }) => tipo !== 'entrada'),
    registros,
    (dia) => mesDoVencimento(dia, mes),
  )

/** O que entra em um mês. Vale o mês em que o dinheiro cai, qualquer que seja o dia. */
export const entradasDoMes = (contas: Conta[], registros: Registro[], mes: Mes): ContaDoMes[] =>
  montar(
    contas.filter(({ tipo }) => tipo === 'entrada'),
    registros,
    () => mes,
  )

function montar(
  contas: Conta[],
  registros: Registro[],
  mesDoDia: (dia: number) => Mes,
): ContaDoMes[] {
  const porContaEMes = new Map(registros.map((r) => [`${r.conta} ${r.mes}`, r]))

  return contas
    .map((conta) => ({ conta, vence: mesDoDia(conta.dia) }))
    .filter(
      ({ conta, vence }) => conta.desde <= vence && (conta.ate === null || vence <= conta.ate),
    )
    .map(({ conta, vence }) => {
      const registro = porContaEMes.get(`${conta.id} ${vence}`)
      return {
        id: conta.id,
        nome: conta.nome,
        tipo: conta.tipo,
        valor: registro?.valor ?? conta.valor,
        vencimento: dataNoMes(vence, conta.dia),
        pagaEm: registro?.pagaEm ?? null,
        parcela: parcelaNoMes(conta, vence),
        // Uma cópia local antiga ainda não tem o campo.
        cor: conta.cor ?? null,
      }
    })
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.nome.localeCompare(b.nome))
}

/** A parcela que vence em um mês. */
export function parcelaNoMes(conta: Conta, mes: Mes): Parcela | null {
  if (conta.parcelas === null || conta.ate === null) return null
  return { numero: conta.parcelas - mesesEntre(mes, conta.ate), total: conta.parcelas }
}

/** Em que mês vence a última parcela, a partir da parcela que vence em um mês. */
export const mesDaUltimaParcela = (mes: Mes, { numero, total }: Parcela): Mes =>
  somarMeses(mes, total - numero)
