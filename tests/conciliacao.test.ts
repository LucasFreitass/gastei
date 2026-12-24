import { expect, test } from 'vitest'
import { conciliar } from '../src/dominio/conciliacao.ts'
import type { LinhaDaFatura } from '../src/dominio/tipos.ts'
import { gasto } from './fabrica.ts'

const linha = (dados: Partial<LinhaDaFatura> = {}): LinhaDaFatura => ({
  data: '2027-01-10',
  loja: 'LOJA 0042',
  valor: 1000,
  ...dados,
})

test('não repete a compra que a automação já anotou', () => {
  const anotado = gasto()
  const { casados, novas, semPar } = conciliar([linha({ data: '2027-01-12' })], [anotado])
  expect(casados.map((par) => par.gasto)).toEqual([anotado])
  expect(novas).toEqual([])
  expect(semPar).toEqual([])
})

test('dois pedágios iguais no mesmo dia continuam sendo dois', () => {
  const { casados, novas } = conciliar([linha(), linha()], [gasto()])
  expect(casados).toHaveLength(1)
  expect(novas).toHaveLength(1)
})

test('importar a mesma fatura de novo não cria nada', () => {
  const fatura = [linha(), linha(), linha({ valor: 2500 })]
  const importados = fatura.map(({ data, loja, valor }) =>
    gasto({ data, loja, valor, origem: 'importacao' }),
  )
  expect(conciliar(fatura, importados).novas).toEqual([])
})

test('com valor igual, escolhe a data mais próxima', () => {
  const longe = gasto({ data: '2027-01-07' })
  const perto = gasto({ data: '2027-01-10' })
  const { casados, semPar } = conciliar([linha()], [longe, perto])
  expect(casados[0]?.gasto).toBe(perto)
  expect(semPar).toEqual([longe])
})

test('além de três dias, não junta', () => {
  const anotado = gasto({ data: '2027-01-06' })
  const { novas, semPar } = conciliar([linha()], [anotado])
  expect(novas).toHaveLength(1)
  expect(semPar).toEqual([anotado])
})

test('Pix não é procurado na fatura do cartão', () => {
  const { novas, semPar } = conciliar([linha()], [gasto({ meio: 'pix' })])
  expect(novas).toHaveLength(1)
  expect(semPar).toEqual([])
})
