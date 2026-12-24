import { dataNoMes, mesDe, somarMeses } from '../dominio/datas.ts'
import type { Categoria, Conta, Data, Gasto, Meio, Mes, Registro } from '../dominio/tipos.ts'
import { type Banco, esvaziar, UNICA } from './banco.ts'

/** Dados inventados da demonstração, sempre em torno do dia de hoje. */

const CONTAS: [nome: string, valor: number, dia: number][] = [
  ['Aluguel', 135000, 8],
  ['Internet', 8990, 10],
  ['Energia', 11240, 15],
  ['Celular', 4500, 18],
  ['Condomínio', 32000, 20],
]

const GASTOS: [dia: number, loja: string, valor: number, categoria: Categoria, meio: Meio][] = [
  [1, 'Supermercado Central', 21430, 'Mercado', 'cartao'],
  [2, 'Padaria Aurora', 1690, 'Comida fora', 'cartao'],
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

export async function comecarExemplo(banco: Banco, hoje: Data): Promise<void> {
  const mes = mesDe(hoje)
  const anterior = somarMeses(mes, -1)

  const contas = CONTAS.map(
    ([nome, valor, dia]): Conta => ({
      id: crypto.randomUUID(),
      nome,
      tipo: 'fixa',
      valor,
      dia,
      desde: anterior,
      ate: null,
      parcelas: null,
    }),
  )
  contas.push({
    id: crypto.randomUUID(),
    nome: 'Fatura do cartão',
    tipo: 'fatura',
    valor: 118640,
    dia: 22,
    desde: anterior,
    ate: null,
    parcelas: null,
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
        }),
      ),
  )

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
      }),
    ),
    {
      id: crypto.randomUUID(),
      data: dataNoMes(m, 1),
      loja: 'Notebook',
      valor: 28990,
      categoria: 'Compras',
      meio: 'cartao',
      origem: 'importacao',
      parcela: { numero: numeroDaParcela, total: 10 },
    },
  ]
  const gastos = [...gastosDe(anterior, 3), ...gastosDe(mes, 4)].filter(({ data }) => data <= hoje)

  await esvaziar(banco)
  await banco.transaction('rw', banco.tables, async () => {
    await banco.contas.bulkAdd(contas)
    await banco.registros.bulkAdd(registros)
    await banco.gastos.bulkAdd(gastos)
    await banco.ajustes.add({ limiteDiaADia: 160000, nomes: {} }, UNICA)
  })
}
