import { dataNoMes, diasEntre, mesDe, mesesEntre, somarMeses } from './datas.ts'
import { somar } from './dinheiro.ts'
import type {
  Centavos,
  Conta,
  ContaDoMes,
  Data,
  FaturaDoGasto,
  Gasto,
  Mes,
  Parcela,
  Registro,
} from './tipos.ts'

const ULTIMO_DIA_DO_ACERTO = 15
/** Uma fatura fecha cerca de uma semana antes de vencer. O arquivo importado corrige. */
const DIAS_DO_FECHAMENTO = 7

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
export const faturaDe = ({ id, vencimento }: ContaDoMes): { conta: string; mes: Mes } => ({
  conta: id,
  mes: mesDe(vencimento),
})

export const mesmaFatura = (a: FaturaDoGasto | null, b: FaturaDoGasto | null): boolean =>
  a?.conta === b?.conta && a?.mes === b?.mes

/** Se a fatura que vence em uma data já deve ter fechado. */
export const jaFechou = (vencimento: Data, hoje: Data): boolean =>
  diasEntre(hoje, vencimento) <= DIAS_DO_FECHAMENTO

/**
 * Em que mês vence a fatura de uma compra: a primeira que ainda estava aberta
 * ou, se ela fechou sem a compra, a seguinte. Se não veio em nenhuma das duas,
 * foi engano ou é de outro cartão, e não pode pesar em todas as próximas.
 */
function mesDaFatura({ id, dia }: Conta, compra: Data, registros: Registro[]): Mes | undefined {
  let mes = mesDe(compra)
  while (jaFechou(dataNoMes(mes, dia), compra)) mes = somarMeses(mes, 1)
  const fechou = (m: Mes) => registros.some((r) => r.conta === id && r.mes === m && r.fechada)
  return [mes, somarMeses(mes, 1)].find((m) => !fechou(m))
}

/** As compras no cartão que ainda não vieram em um arquivo e devem vir nesta fatura. */
export const comprasSemArquivo = (
  conta: Conta,
  mes: Mes,
  gastos: Gasto[],
  registros: Registro[],
): Gasto[] =>
  gastos.filter(
    ({ data, fatura }) =>
      fatura?.conta === conta.id &&
      fatura.mes === null &&
      mesDaFatura(conta, data, registros) === mes,
  )

/**
 * As contas a pagar de um mês, da que vence primeiro para a última. Com os
 * gastos, a fatura soma as compras feitas depois do último arquivo.
 */
export const contasDoMes = (
  contas: Conta[],
  registros: Registro[],
  mes: Mes,
  gastos: Gasto[] = [],
): ContaDoMes[] =>
  montar(
    contas.filter(({ tipo }) => tipo !== 'entrada'),
    registros,
    (dia) => mesDoVencimento(dia, mes),
    gastos,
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
  gastos: Gasto[] = [],
): ContaDoMes[] {
  const porContaEMes = new Map(registros.map((r) => [`${r.conta} ${r.mes}`, r]))

  return contas
    .map((conta) => ({ conta, vence: mesDoDia(conta.dia) }))
    .filter(
      ({ conta, vence }) => conta.desde <= vence && (conta.ate === null || vence <= conta.ate),
    )
    .map(({ conta, vence }) => {
      const registro = porContaEMes.get(`${conta.id} ${vence}`)
      const aConfirmar =
        conta.tipo === 'fatura' ? somar(comprasSemArquivo(conta, vence, gastos, registros)) : 0
      return {
        id: conta.id,
        nome: conta.nome,
        tipo: conta.tipo,
        valor: valorDoMes(conta, registro, aConfirmar),
        aConfirmar,
        vencimento: dataNoMes(vence, conta.dia),
        pagaEm: registro?.pagaEm ?? null,
        fechada: registro?.fechada ?? false,
        parcela: parcelaNoMes(conta, vence),
        // Uma cópia local antiga ainda não tem o campo.
        cor: conta.cor ?? null,
      }
    })
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.nome.localeCompare(b.nome))
}

function valorDoMes(conta: Conta, registro: Registro | undefined, aConfirmar: Centavos): Centavos {
  // Sem um valor próprio do mês, vale o previsto, até as compras passarem dele.
  if (!registro) return Math.max(conta.valor, aConfirmar)
  // O que foi pago não muda mais.
  if (registro.pagaEm) return registro.valor
  return Math.max(registro.valor + aConfirmar, 0)
}

/** A parcela que vence em um mês. */
export function parcelaNoMes(conta: Conta, mes: Mes): Parcela | null {
  if (conta.parcelas === null || conta.ate === null) return null
  return { numero: conta.parcelas - mesesEntre(mes, conta.ate), total: conta.parcelas }
}

/** Em que mês vence a última parcela, a partir da parcela que vence em um mês. */
export const mesDaUltimaParcela = (mes: Mes, { numero, total }: Parcela): Mes =>
  somarMeses(mes, total - numero)
