import { expect, test } from 'vitest'
import { aprender, categorizar } from '../src/dominio/categorias.ts'
import { gasto } from './fabrica.ts'

test.each([
  ['Posto São João 0042', 'Carro e combustível'],
  ['SUPERMERCADO CENTRAL', 'Mercado'],
  ['MERCADO LIVRE*VENDEDOR', 'Compras'],
  ['Padaria da Esquina', 'Comida fora'],
  ['Loja Desconhecida', 'Outros'],
])('%s é %s', (loja, categoria) => {
  expect(categorizar(loja)).toBe(categoria)
})

test('aprende com a última categoria usada na loja, mesmo em outra filial', () => {
  const aprendidas = aprender([
    gasto({ data: '2027-01-09', loja: 'Padaria da Esquina 01', categoria: 'Mercado' }),
    gasto({ data: '2027-01-02', loja: 'Padaria da Esquina 01', categoria: 'Lazer' }),
  ])
  expect(categorizar('PADARIA DA ESQUINA 77', aprendidas)).toBe('Mercado')
})
