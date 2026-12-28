import { dataNoMes, mesDe, somarMeses } from '../dominio/datas.ts'
import { somar } from '../dominio/dinheiro.ts'
import {
  type CategoriaDoApp,
  type Conta,
  type Cor,
  type Data,
  type Gasto,
  type Meio,
  type Mes,
  type Registro,
  SEM_AJUSTES,
} from '../dominio/tipos.ts'
import { type Banco, esvaziar, UNICA } from './banco.ts'

/** Dados inventados da demonstração, sempre em torno do dia de hoje. */

const CONTAS: [nome: string, valor: number, dia: number, cor: Cor | null][] = [
  ['Aluguel', 135000, 8, 'verde'],
  ['Internet', 8990, 10, null],
  ['Celular', 4500, 12, null],
  ['Energia', 11240, 15, 'amarelo'],
  ['Condomínio', 32000, 20, 'verde'],
]

const GASTOS: [dia: number, loja: string, valor: number, categoria: CategoriaDoApp, meio: Meio][] =
  [
    [1, 'Supermercado Central', 21430, 'Mercado', 'cartao'],
    [2, 'Padaria Aurora', 1690, 'Comida fora', 'cartao'],
    [3, 'Loja de Presentes', 18000, 'Compras', 'cartao'],
    [4, 'Farmácia Vida', 4390, 'Saúde', 'cartao'],
    [6, 'Cinema Lumière', 5200, 'Lazer', 'cartao'],
    [9, 'Supermercado Central', 28740, 'Mercado', 'cartao'],
    [12, 'Barbearia', 6000, 'Outros', 'pix'],
    [13, 'Posto Horizonte', 15000, 'Carro e combustível', 'cartao'],
    [14, 'Padaria Aurora', 1850, 'Comida fora', 'cartao'],
    [17, 'Pizzaria Forno', 8900, 'Comida fora', 'cartao'],
    [21, 'Supermercado Central', 24180, 'Mercado', 'cartao'],
    [24, 'Posto Horizonte', 14000, 'Carro e combustível', 'cartao'],
    [27, 'Livraria Página', 7990, 'Compras', 'pix'],
  ]

/** Totais dos dez meses anteriores ao começo da demonstração. */
const ANTIGOS = [341250, 328790, 365520, 390140, 354000, 332275, 371830, 410560, 359820, 347610]

const PARCELA = 28990

export async function comecarExemplo(banco: Banco, hoje: Data): Promise<void> {
  const mes = mesDe(hoje)
  const anterior = somarMeses(mes, -1)

  const contas = CONTAS.map(
    ([nome, valor, dia, cor]): Conta => ({
      id: crypto.randomUUID(),
      nome,
      tipo: 'fixa',
      valor,
      dia,
      desde: anterior,
      ate: null,
      parcelas: null,
      cor,
    }),
  )
  const noCartao = GASTOS.filter(([, , , , meio]) => meio === 'cartao')
  const cartao = crypto.randomUUID()
  contas.push({
    id: cartao,
    nome: 'Fatura do cartão',
    tipo: 'fatura',
    valor: noCartao.reduce((soma, [, , valor]) => soma + valor, PARCELA),
    dia: 7,
    desde: anterior,
    ate: null,
    parcelas: null,
    cor: 'azul',
  })

  contas.push({
    id: crypto.randomUUID(),
    nome: 'Salário',
    tipo: 'entrada',
    valor: 480000,
    dia: 5,
    desde: anterior,
    ate: null,
    parcelas: null,
    cor: null,
  })

  const registros = contas.flatMap((conta) =>
    [anterior, mes]
      .map((m) => ({ mes: m, vencimento: dataNoMes(m, conta.dia) }))
      .filter(({ vencimento }) => vencimento < hoje)
      .map(
        ({ mes: m, vencimento }): Registro => ({
          conta: conta.id,
          mes: m,
          valor: conta.valor,
          pagaEm: vencimento,
          fechada: true,
        }),
      ),
  )

  // As compras de um mês vêm na fatura que vence no começo do mês seguinte.
  const faturaDe = (m: Mes) => ({ conta: cartao, mes: somarMeses(m, 1) })
  const gastosDe = (m: Mes, numeroDaParcela: number): Gasto[] => [
    ...GASTOS.map(
      ([dia, loja, valor, categoria, meio]): Gasto => ({
        id: crypto.randomUUID(),
        data: dataNoMes(m, dia),
        loja,
        valor,
        categoria,
        meio,
        origem: meio === 'cartao' ? 'automacao' : 'manual',
        parcela: null,
        fatura: meio === 'cartao' ? faturaDe(m) : null,
        divisao:
          loja === 'Loja de Presentes'
            ? { minhaParte: valor / 2, com: 'Bia', devolvida: m === anterior }
            : null,
      }),
    ),
    {
      id: crypto.randomUUID(),
      data: dataNoMes(m, 1),
      loja: 'Notebook',
      valor: PARCELA,
      categoria: 'Compras',
      meio: 'cartao',
      origem: 'importacao',
      parcela: { numero: numeroDaParcela, total: 10 },
      fatura: faturaDe(m),
      divisao: null,
    },
  ]
  const gastos = [...gastosDe(anterior, 3), ...gastosDe(mes, 4)].filter(({ data }) => data <= hoje)
  // A fatura deste mês ainda está aberta: vale o que já entrou nela.
  registros.push({
    ...faturaDe(mes),
    valor: somar(gastos.filter(({ fatura }) => fatura?.mes === faturaDe(mes).mes)),
    pagaEm: null,
    fechada: false,
  })

  await esvaziar(banco)
  await banco.transaction('rw', banco.tables, async () => {
    await banco.contas.bulkAdd(contas)
    await banco.registros.bulkAdd(registros)
    await banco.gastos.bulkAdd(gastos)
    await banco.historico.bulkAdd(
      ANTIGOS.map((total, i) => ({ mes: somarMeses(anterior, i - ANTIGOS.length), total })),
    )
    await banco.ajustes.add({ ...SEM_AJUSTES, limiteDiaADia: 160000 }, UNICA)
  })
}
