import { expect, test } from 'vitest'
import { contasDoMes, mesDaUltimaParcela, mesQueFecha } from '../src/dominio/contas.ts'
import { inicial } from '../src/dominio/nomes.ts'
import { conta } from './fabrica.ts'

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
  const registros = [{ conta: luz.id, mes: '2027-01', valor: 14550, pagaEm: '2027-01-09' }]
  expect(contasDoMes([luz], registros, '2026-12')[0]).toMatchObject({
    valor: 14550,
    pagaEm: '2027-01-09',
  })
  expect(contasDoMes([luz], registros, '2027-01')[0]).toMatchObject({ valor: 13000, pagaEm: null })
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
