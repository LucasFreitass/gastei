import { describe, expect, test } from 'vitest'
import { contasDoMes, mesDaUltimaParcela, mesQueFecha } from '../src/dominio/contas.ts'
import { inicial } from '../src/dominio/nomes.ts'
import type { Conta, Gasto, Registro } from '../src/dominio/tipos.ts'
import { conta, gasto, registro } from './fabrica.ts'

test.each([
  [7, '2027-01-07'],
  [15, '2027-01-15'],
  [16, '2026-12-16'],
  [31, '2026-12-31'],
])('a conta de dezembro que vence no dia %i é a de %s', (dia, vencimento) => {
  const contas = [conta({ dia, desde: '2026-12' })]
  expect(contasDoMes(contas, [], '2026-12')[0]?.vencimento).toBe(vencimento)
  expect(mesQueFecha(vencimento)).toBe('2026-12')
})

test('cada vencimento aparece em um mês só', () => {
  const contas = [conta({ dia: 10, desde: '2026-01' }), conta({ dia: 20, desde: '2026-01' })]
  const meses = ['2026-10', '2026-11', '2026-12', '2027-01']
  const vencimentos = meses.flatMap((mes) => contasDoMes(contas, [], mes)).map((c) => c.vencimento)
  expect(new Set(vencimentos).size).toBe(8)
})

test('repete a conta todo mês, do primeiro ao último vencimento', () => {
  const contas = [conta({ desde: '2027-02', ate: '2027-03' })]
  const aparece = (mes: string) => contasDoMes(contas, [], mes).length === 1
  expect(['2026-12', '2027-01', '2027-02', '2027-03'].map(aparece)).toEqual([
    false,
    true,
    true,
    false,
  ])
})

test('o valor e o pagamento de um mês não mudam os outros', () => {
  const luz = conta({ nome: 'Energia', valor: 13000 })
  const registros = [
    { conta: luz.id, mes: '2027-01', valor: 14550, pagaEm: '2027-01-09', fechada: false },
  ]
  expect(contasDoMes([luz], registros, '2026-12')[0]).toMatchObject({
    valor: 14550,
    pagaEm: '2027-01-09',
  })
  expect(contasDoMes([luz], registros, '2027-01')[0]).toMatchObject({ valor: 13000, pagaEm: null })
})

describe('a fatura com compras que ainda não vieram em um arquivo', () => {
  const cartao = conta({ nome: 'Cartão', tipo: 'fatura', valor: 0, dia: 7 })
  const compra = (data: string, valor = 1000) =>
    gasto({ data, valor, fatura: { conta: cartao.id, mes: null } })
  const fatura = (mes: string, dados: { gastos: Gasto[]; registros?: Registro[]; de?: Conta }) =>
    contasDoMes([dados.de ?? cartao], dados.registros ?? [], mes, dados.gastos)[0]

  test.each([
    // Vence no dia 7 e fecha uma semana antes.
    ['2026-12-30', 7, '2026-12'],
    ['2026-12-31', 7, '2027-01'],
    // Vence no dia 25: a compra do dia 20 já é da fatura do mês seguinte.
    ['2027-01-17', 25, '2027-01'],
    ['2027-01-20', 25, '2027-02'],
  ])('a compra de %s, com vencimento no dia %i, fica em %s', (data, dia, mes) => {
    const de = { ...cartao, dia }
    const meses = ['2026-12', '2027-01', '2027-02']
    const achados = meses.filter((m) => fatura(m, { de, gastos: [compra(data)] })?.aConfirmar)
    expect(achados).toEqual([mes])
  })

  test('soma só as deste cartão que faltam no arquivo', () => {
    const gastos = [
      compra('2026-12-26'),
      gasto({ data: '2026-12-26', fatura: { conta: cartao.id, mes: '2027-01' } }),
      gasto({ data: '2026-12-26', fatura: { conta: 'outro', mes: null } }),
      gasto({ data: '2026-12-26' }),
    ]
    const registros = [registro({ conta: cartao.id, valor: 90000 })]
    expect(fatura('2026-12', { gastos, registros })).toMatchObject({
      valor: 91000,
      aConfirmar: 1000,
    })
  })

  test('uma previsão digitada vale até as compras passarem dela', () => {
    const de = { ...cartao, valor: 1500 }
    const uma = [compra('2026-12-20')]
    expect(fatura('2026-12', { de, gastos: uma })?.valor).toBe(1500)
    expect(fatura('2026-12', { de, gastos: [...uma, compra('2026-12-21')] })?.valor).toBe(2000)
  })

  test('o que foi pago não muda com uma compra nova', () => {
    const registros = [registro({ conta: cartao.id, valor: 90000, pagaEm: '2026-12-28' })]
    expect(fatura('2026-12', { gastos: [compra('2026-12-29')], registros })?.valor).toBe(90000)
  })

  test('sem aparecer em duas faturas fechadas, deixa de contar', () => {
    const registros = ['2027-01', '2027-02'].map((mes) =>
      registro({ conta: cartao.id, mes, valor: 90000, fechada: true }),
    )
    const gastos = [compra('2026-12-26')]
    const valores = ['2026-12', '2027-01', '2027-02'].map(
      (mes) => fatura(mes, { gastos, registros })?.valor,
    )
    expect(valores).toEqual([90000, 90000, 0])
  })
})

test('ordena por vencimento', () => {
  const contas = [
    conta({ nome: 'B', dia: 10 }),
    conta({ nome: 'C', dia: 7 }),
    conta({ nome: 'D', dia: 20 }),
    conta({ nome: 'A' }),
  ]
  expect(contasDoMes(contas, [], '2027-01').map(({ nome }) => nome)).toEqual(['D', 'C', 'A', 'B'])
})

test('conta as parcelas até a última', () => {
  const ate = mesDaUltimaParcela('2027-01', { numero: 10, total: 36 })
  expect(ate).toBe('2029-03')
  const moto = conta({ nome: 'Moto', ate, parcelas: 36 })
  const parcela = (mes: string) => contasDoMes([moto], [], mes)[0]?.parcela
  expect(parcela('2026-12')).toEqual({ numero: 10, total: 36 })
  expect(parcela('2029-02')).toEqual({ numero: 36, total: 36 })
  expect(parcela('2029-03')).toBeUndefined()
})

test.each([
  ['Fatura do Azul', 'A'],
  ['Cartão Sol', 'S'],
  ['internet', 'I'],
  ['Fatura do cartão', 'F'],
  ['água', 'Á'],
  ['  ', ''],
])('a inicial de "%s" é "%s"', (nome, letra) => {
  expect(inicial(nome)).toBe(letra)
})
