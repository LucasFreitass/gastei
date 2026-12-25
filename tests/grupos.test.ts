import { expect, test } from 'vitest'
import { minhaParte, valorInteiro } from '../src/dominio/divisao.ts'
import { agrupar, buscar } from '../src/dominio/grupos.ts'
import { gasto } from './fabrica.ts'

const gastos = [
  gasto({ data: '2027-01-05', loja: 'POSTO AZUL 01', valor: 10000, categoria: 'Saúde' }),
  gasto({ data: '2027-01-09', loja: 'Posto Azul 02', valor: 5000, categoria: 'Mercado' }),
  gasto({ data: '2027-01-09', loja: 'Padaria', valor: 2000, categoria: 'Mercado' }),
]
const resumo = (por: Parameters<typeof agrupar>[1]) =>
  agrupar(gastos, por, minhaParte).map(({ chave, total }) => [chave, total])

test('por dia, do mais recente ao mais antigo', () => {
  expect(resumo('dia')).toEqual([
    ['2027-01-09', 7000],
    ['2027-01-05', 10000],
  ])
})

test('por loja, juntando filiais, da maior soma à menor', () => {
  expect(resumo('loja')).toEqual([
    ['POSTO AZUL', 15000],
    ['PADARIA', 2000],
  ])
})

test('por categoria', () => {
  expect(resumo('categoria')).toEqual([
    ['Saúde', 10000],
    ['Mercado', 7000],
  ])
})

test('um gasto dividido soma a minha parte ou o valor inteiro', () => {
  const dividido = gasto({ divisao: { minhaParte: 400, com: null, devolvida: true } })
  expect(agrupar([dividido], 'loja', minhaParte)[0]?.total).toBe(400)
  expect(agrupar([dividido], 'loja', valorInteiro)[0]?.total).toBe(1000)
})

test('busca por loja ou categoria, sem acento', () => {
  const achar = (texto: string) => buscar(gastos, texto, (g) => `${g.loja} ${g.categoria}`)
  expect(achar('saude')).toHaveLength(1)
  expect(achar('azul')).toHaveLength(2)
  expect(achar(' ')).toHaveLength(3)
})
