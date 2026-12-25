import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, test } from 'vitest'
import { Banco, mudar } from '../src/dados/banco.ts'
import { pagar } from '../src/dados/contas.ts'
import { desfazerRecebimento, receber } from '../src/dados/entradas.ts'
import { avisoDeVencimento } from '../src/dominio/avisos.ts'
import { contasDoMes, entradasDoMes } from '../src/dominio/contas.ts'
import { idDaParte } from '../src/dominio/entradas.ts'
import { resumirMes } from '../src/dominio/mes.ts'
import { type ContaDoMes, SEM_AJUSTES } from '../src/dominio/tipos.ts'
import { conta } from './fabrica.ts'

const salario = conta({ nome: 'Salário', tipo: 'entrada', valor: 333333, dia: 5 })
const separar = { nome: 'Reserva', porcento: 10 }
let banco: Banco

const doMes = async (mes = '2027-01') => {
  const [contas, registros] = await Promise.all([banco.contas.toArray(), banco.registros.toArray()])
  return {
    contas: contasDoMes(contas, registros, mes),
    entrada: entradasDoMes(contas, registros, mes)[0] as ContaDoMes,
  }
}

beforeEach(async () => {
  banco = new Banco(crypto.randomUUID())
  await mudar(
    banco,
    { tabela: 'contas', acao: 'gravar', dados: salario },
    { tabela: 'ajustes', acao: 'gravar', dados: { ...SEM_AJUSTES, separar } },
  )
})

describe('o que entra não se mistura com o que sai', () => {
  test('conta no mês em que cai, mesmo no começo dele', () => {
    const entradas = entradasDoMes([salario, conta()], [], '2027-01')
    expect(entradas.map(({ nome, vencimento }) => [nome, vencimento])).toEqual([
      ['Salário', '2027-01-05'],
    ])
  })

  test('não vira conta a pagar, nem gasto, nem aviso de vencimento', () => {
    const contas = contasDoMes([salario], [], '2026-12')
    expect(contas).toEqual([])
    expect(resumirMes({ mes: '2026-12', contas, gastos: [], limiteDiaADia: null }).faltaPagar).toBe(
      0,
    )
    const dados = { contas: [salario], registros: [], gastos: [], ajustes: SEM_AJUSTES }
    expect(avisoDeVencimento(dados, '2027-01-05')).toBeNull()
  })

  test('um seguro em parcelas para de entrar depois da última', () => {
    const seguro = conta({ tipo: 'entrada', dia: 18, ate: '2027-05', parcelas: 5 })
    const parcelas = ['2027-01', '2027-05', '2027-06'].map(
      (mes) => entradasDoMes([seguro], [], mes)[0]?.parcela?.numero,
    )
    expect(parcelas).toEqual([1, 5, undefined])
  })
})

describe('parte separada', () => {
  test('nasce com o recebimento, soma no mês e vence no fim dele', async () => {
    await receber(banco, (await doMes()).entrada, '2027-01-06')
    const { contas, entrada } = await doMes()
    expect(entrada.pagaEm).toBe('2027-01-06')
    expect(contas).toEqual([
      expect.objectContaining({
        nome: 'Reserva: Salário',
        tipo: 'fixa',
        valor: 33333,
        vencimento: '2027-01-31',
        pagaEm: null,
      }),
    ])
    expect((await doMes('2027-02')).contas).toEqual([])
  })

  test('acompanha o valor corrigido, sem criar outra', async () => {
    const { entrada } = await doMes()
    await receber(banco, entrada, '2027-01-06')
    await receber(banco, { ...entrada, valor: 500000 }, '2027-01-06')
    expect((await doMes()).contas.map(({ valor }) => valor)).toEqual([50000])
  })

  test('some quando a pessoa desfaz, mas fica se já foi paga', async () => {
    const { entrada } = await doMes()
    await receber(banco, entrada, '2027-01-06')
    await desfazerRecebimento(banco, entrada)
    expect((await doMes()).contas).toEqual([])
    expect((await doMes()).entrada.pagaEm).toBeNull()

    await receber(banco, entrada, '2027-01-06')
    await pagar(banco, (await doMes()).contas[0] as ContaDoMes, '2027-01-10')
    await desfazerRecebimento(banco, entrada)
    expect((await doMes()).contas[0]?.pagaEm).toBe('2027-01-10')
  })

  test('sem nada para separar, só marca o recebimento', async () => {
    await mudar(banco, { tabela: 'ajustes', acao: 'gravar', dados: SEM_AJUSTES })
    await receber(banco, (await doMes()).entrada, '2027-01-06')
    expect(await banco.contas.count()).toBe(1)
  })

  test('o id é um uuid válido, sempre o mesmo, e muda com a entrada e o mês', () => {
    const [a, b] = [crypto.randomUUID(), crypto.randomUUID()]
    expect(idDaParte(a, '2027-01')).toBe(idDaParte(a, '2027-01'))
    expect(idDaParte(a, '2027-01')).toMatch(
      /^[\da-f]{8}-[\da-f]{4}-8[\da-f]{3}-[\da-f]{4}-[\da-f]{12}$/,
    )
    const todos = [idDaParte(a, '2027-01'), idDaParte(a, '2027-02'), idDaParte(b, '2027-01'), a]
    expect(new Set(todos).size).toBe(4)
  })
})
