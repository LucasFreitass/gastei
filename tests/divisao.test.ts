import { describe, expect, test } from 'vitest'
import { comecarRascunho, lerRascunho } from '../src/componentes/CamposDaDivisao.tsx'
import { herdarDivisao, metade, parteDosOutros } from '../src/dominio/divisao.ts'
import { gasto } from './fabrica.ts'

const dividir = { dividido: true, parte: undefined, com: '', devolvida: false }

test('na metade de um valor ímpar, nenhum centavo se perde', () => {
  const divisao = { minhaParte: metade(1001), com: null, devolvida: false }
  expect(divisao.minhaParte).toBe(501)
  expect(parteDosOutros(gasto({ valor: 1001, divisao }))).toBe(500)
})

describe('o que o formulário guarda', () => {
  test('sem mudar nada, é meio a meio', () => {
    expect(lerRascunho(20000, { ...dividir, com: ' Bia ' })).toEqual({
      minhaParte: 10000,
      com: 'Bia',
      devolvida: false,
    })
  })

  test('a minha parte pode ser zero, mas não pode faltar nem passar do valor', () => {
    expect(lerRascunho(1000, { ...dividir, parte: 0 })).toMatchObject({ minhaParte: 0 })
    expect(lerRascunho(1000, { ...dividir, parte: null })).toEqual(expect.any(String))
    expect(lerRascunho(1000, { ...dividir, parte: 1001 })).toEqual(expect.any(String))
  })

  test('sem dividir, ou com tudo meu, não há divisão', () => {
    expect(lerRascunho(1000, { ...dividir, dividido: false })).toBeNull()
    expect(lerRascunho(1000, { ...dividir, parte: 1000 })).toBeNull()
  })

  test('corrigir o valor de um meio a meio corrige as duas partes', () => {
    const salva = { minhaParte: 500, com: null, devolvida: false }
    expect(lerRascunho(3000, comecarRascunho(1000, salva))).toMatchObject({ minhaParte: 1500 })
    const desigual = { ...salva, minhaParte: 300 }
    expect(lerRascunho(3000, comecarRascunho(1000, desigual))).toMatchObject({ minhaParte: 300 })
  })
})

describe('parcelas de uma compra dividida', () => {
  const divisao = { minhaParte: 500, com: 'Bia', devolvida: true }
  const parcela = (numero: number) => ({ numero, total: 6 })
  const linha = { data: '2027-02-01', loja: 'LOJA 0042', valor: 1000, parcela: parcela(3) }
  const antes = gasto({ loja: 'Loja', parcela: parcela(2), divisao })

  test('a próxima já chega dividida, e ainda não devolvida', () => {
    expect(herdarDivisao(linha, [antes])).toEqual({ ...divisao, devolvida: false })
  })

  test('segue a parcela mais recente', () => {
    const inteira = gasto({ loja: 'Loja', parcela: parcela(2) })
    const primeira = gasto({ loja: 'Loja', parcela: parcela(1), divisao })
    expect(herdarDivisao(linha, [primeira, inteira])).toBeNull()
  })

  test('outra compra não é dividida junto', () => {
    expect(herdarDivisao({ ...linha, valor: 1100 }, [antes])).toBeNull()
    expect(herdarDivisao({ ...linha, loja: 'Outra' }, [antes])).toBeNull()
    expect(herdarDivisao({ ...linha, parcela: null }, [antes])).toBeNull()
  })
})
