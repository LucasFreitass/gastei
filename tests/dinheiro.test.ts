import { expect, test } from 'vitest'
import { formatar, lerValor } from '../src/dominio/dinheiro.ts'

test.each([
  ['1.234,56', 123456],
  ['R$ 12', 1200],
  ['5,9', 590],
  ['227.96', 22796],
  ['1.048', 104800],
  ['-35,00', -3500],
])('lê %s', (texto, esperado) => {
  expect(lerValor(texto)).toBe(esperado)
})

test.each(['', 'abc', '12,345', '1,2,3'])('recusa %j em vez de chutar', (texto) => {
  expect(lerValor(texto)).toBeNull()
})

test('mostra em reais', () => {
  expect(formatar(123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56')
})
