import 'fake-indexeddb/auto'
import { describe, expect, test } from 'vitest'
import { apagarCategoria, criarCategoria, lerAjustes } from '../src/dados/ajustes.ts'
import { Banco, mudar } from '../src/dados/banco.ts'
import {
  aprender,
  categorizar,
  incluirCategoria,
  listarCategorias,
} from '../src/dominio/categorias.ts'
import { SEM_AJUSTES } from '../src/dominio/tipos.ts'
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

describe('categorias criadas pela pessoa', () => {
  test('aparecem depois das do app, com "Outros" no fim', () => {
    const lista = listarCategorias({ Roupas: 'Roupas', Escola: 'Escola', Casa: 'Lar' })
    expect(lista.slice(-3)).toEqual(['Escola', 'Roupas', 'Outros'])
    expect(lista).toHaveLength(12)
  })

  test('um nome que já existe não vira outra categoria', () => {
    const nomes = { Roupas: 'Roupas', Lazer: 'Diversão' }
    expect(incluirCategoria(nomes, ' roupas ')).toEqual({ nomes, categoria: 'Roupas' })
    expect(incluirCategoria(nomes, 'saude').categoria).toBe('Saúde')
    expect(incluirCategoria(nomes, 'diversao').categoria).toBe('Lazer')
  })

  test('o nome original de uma categoria renomeada pode ser usado de novo', () => {
    const { nomes, categoria } = incluirCategoria({ Lazer: 'Diversão' }, 'Lazer')
    expect(categoria).not.toBe('Lazer')
    expect(nomes).toEqual({ Lazer: 'Diversão', [categoria]: 'Lazer' })
  })

  test('a loja corrigida passa a cair nela', () => {
    const aprendidas = aprender([gasto({ loja: 'Loja Sol 01', categoria: 'Roupas' })])
    expect(categorizar('LOJA SOL 02', aprendidas)).toBe('Roupas')
  })

  test('criar mantém os outros ajustes, e apagar passa os gastos para "Outros"', async () => {
    const banco = new Banco(crypto.randomUUID())
    const dados = { ...SEM_AJUSTES, limiteDiaADia: 5000, nomes: { Casa: 'Lar' } }
    await mudar(banco, { tabela: 'ajustes', acao: 'gravar', dados })
    const roupas = await criarCategoria(banco, 'Roupas')
    expect(await lerAjustes(banco)).toEqual({
      ...dados,
      nomes: { Casa: 'Lar', Roupas: 'Roupas' },
    })
    const camisa = gasto({ categoria: roupas })
    await mudar(banco, { tabela: 'gastos', acao: 'gravar', dados: camisa })

    await apagarCategoria(banco, roupas)
    expect(await lerAjustes(banco)).toEqual(dados)
    expect(await banco.gastos.toArray()).toEqual([{ ...camisa, categoria: 'Outros' }])
  })
})
