import { describe, expect, test } from 'vitest'
import { formatar, lerDigitado, lerValor } from '../src/dominio/dinheiro.ts'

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

describe('campo de dinheiro', () => {
  /** Digita tecla por tecla, com o campo sempre reescrito em reais. */
  const digitar = (teclas: string, inicio: number | null = null) =>
    [...teclas].reduce<number | null>((valor, tecla) => {
      const texto = valor === null ? '' : formatar(valor)
      return lerDigitado(tecla === '<' ? texto.slice(0, -1) : texto + tecla, valor)
    }, inicio)

  test.each([
    ['1250', 1250],
    ['0', 0],
    ['1250<', 125],
    ['1<', 0],
    ['1<<', null],
    ['9999999999', 999999999],
  ])('%s', (teclas, esperado) => {
    expect(digitar(teclas)).toBe(esperado)
  })

  test('corrige um valor que já existe', () => {
    expect(digitar('<<<55', 123456)).toBe(12355)
  })
})
