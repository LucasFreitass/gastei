import { expect, test } from 'vitest'
import { categorizar, normalizar } from '../src/dominio/categorias.ts'

test.each([
  ['Posto São João 0042', 'Carro e combustível'],
  ['SUPERMERCADO CENTRAL', 'Mercado'],
  ['MERCADO LIVRE*VENDEDOR', 'Compras'],
  ['Padaria da Esquina', 'Comida fora'],
  ['Loja Desconhecida', 'Outros'],
])('%s é %s', (loja, categoria) => {
  expect(categorizar(loja)).toBe(categoria)
})

test('a correção da pessoa vale mais, mesmo com outro número no fim', () => {
  const aprendidas = new Map([[normalizar('Padaria da Esquina 01'), 'Mercado' as const]])
  expect(categorizar('PADARIA DA ESQUINA 77', aprendidas)).toBe('Mercado')
})
