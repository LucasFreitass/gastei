import { expect, test } from 'vitest'
import { contasDoMes, mesDaUltimaParcela } from '../src/dominio/contas.ts'
import { conta } from './fabrica.ts'

test('repete a conta todo mês e respeita o começo e o fim', () => {
  const contas = [conta({ desde: '2027-02', ate: '2027-03' })]
  const aparece = (mes: string) => contasDoMes(contas, [], mes).length === 1
  expect(['2027-01', '2027-02', '2027-03', '2027-04'].map(aparece)).toEqual([
    false,
    true,
    true,
    false,
  ])
})

test('o valor e o pagamento de um mês não mudam os outros', () => {
  const luz = conta({ nome: 'Energia', valor: 13000 })
  const registros = [{ conta: luz.id, mes: '2027-01', valor: 14550, pagaEm: '2027-01-09' }]
  expect(contasDoMes([luz], registros, '2027-01')[0]).toMatchObject({
    valor: 14550,
    pagaEm: '2027-01-09',
  })
  expect(contasDoMes([luz], registros, '2027-02')[0]).toMatchObject({ valor: 13000, pagaEm: null })
})

test('ordena por vencimento', () => {
  const contas = [conta({ nome: 'B', dia: 10 }), conta({ nome: 'C', dia: 7 }), conta({ nome: 'A' })]
  expect(contasDoMes(contas, [], '2027-01').map(({ nome }) => nome)).toEqual(['C', 'A', 'B'])
})

test('conta as parcelas até a última', () => {
  const ate = mesDaUltimaParcela('2027-01', { numero: 24, total: 48 })
  expect(ate).toBe('2029-01')
  const carro = conta({ nome: 'Carro', ate, parcelas: 48 })
  const parcela = (mes: string) => contasDoMes([carro], [], mes)[0]?.parcela
  expect(parcela('2027-01')).toEqual({ numero: 24, total: 48 })
  expect(parcela('2029-01')).toEqual({ numero: 48, total: 48 })
  expect(parcela('2029-02')).toBeUndefined()
})
