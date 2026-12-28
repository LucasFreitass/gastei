import { expect, test } from 'vitest'
import { acharFatura, faturasEm } from '../src/dominio/cartoes.ts'
import { nomeDoCartao } from '../src/dominio/nomes.ts'
import { conta } from './fabrica.ts'

const fatura = (nome: string) => conta({ nome, tipo: 'fatura' })
const achar = (cartao: string | null, ...nomes: string[]) =>
  acharFatura(cartao, nomes.map(fatura))?.nome ?? null

test.each([
  ['Água Visa Gold', ['Fatura do Água', 'Fatura do Sol'], 'Fatura do Água'],
  ['AGUA VISA', ['Cartão Água', 'Cartão Sol'], 'Cartão Água'],
  // O nome mais parecido ganha.
  ['Sol Visa', ['Fatura Sol Master', 'Fatura Sol Visa'], 'Fatura Sol Visa'],
  ['Sol Gold', ['Fatura Sol Master', 'Fatura Sol Visa'], null],
  ['Lua Visa', ['Fatura do Água', 'Fatura do Sol'], null],
  [null, ['Fatura do Água', 'Fatura do Sol'], null],
  // Com uma fatura só, não há o que escolher, a não ser que o nome seja de outro.
  [null, ['Fatura do Sol'], 'Fatura do Sol'],
  ['Lua Visa', ['Fatura do cartão'], 'Fatura do cartão'],
  ['Lua Visa', ['Fatura do Sol'], null],
  ['Lua Visa', [], null],
])('o cartão %s, entre %j, é de %s', (cartao, nomes, esperada) => {
  expect(achar(cartao, ...nomes)).toBe(esperada)
})

test('um cartão encerrado e as outras contas ficam de fora', () => {
  const [atual, antigo] = [fatura('Fatura do Sol'), { ...fatura('Antigo'), ate: '2027-01' }]
  const contas = [atual, antigo, conta()]
  expect(faturasEm(contas, '2027-01-31')).toEqual([antigo, atual])
  expect(faturasEm(contas, '2027-02-01')).toEqual([atual])
})

test.each([
  ['Fatura Azul', 'Azul'],
  ['Fatura do Azul', 'Azul'],
  ['Fatura do cartão Azul Visa', 'Azul Visa'],
  ['Cartão da Loja do Sol', 'Loja do Sol'],
  ['Azul', 'Azul'],
  ['Fatura do cartão', 'Fatura do cartão'],
  ['Cartão', 'Cartão'],
])('a conta "%s" é do cartão "%s"', (nome, cartao) => {
  expect(nomeDoCartao(nome)).toBe(cartao)
})
