import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, test } from 'vitest'
import { Banco, mudar } from '../src/dados/banco.ts'
import { importar } from '../src/dados/importar.ts'
import { contasDoMes } from '../src/dominio/contas.ts'
import type { ContaDoMes, Gasto } from '../src/dominio/tipos.ts'
import { conta, gasto } from './fabrica.ts'

const cartao = conta({ nome: 'Cartão', tipo: 'fatura', valor: 0, dia: 7 })
let banco: Banco

beforeEach(async () => {
  banco = new Banco(crypto.randomUUID())
  await mudar(banco, { tabela: 'contas', acao: 'gravar', dados: cartao })
})

const ler = async () =>
  contasDoMes([cartao], await banco.registros.toArray(), '2026-12')[0] as ContaDoMes

test('grava as compras, apaga os enganos e atualiza a conta', async () => {
  const engano = gasto()
  await mudar(banco, { tabela: 'gastos', acao: 'gravar', dados: engano })
  const novos = [gasto({ valor: 500 }), gasto({ valor: 700 })]
  await importar(banco, {
    novos,
    casados: [],
    apagar: [engano],
    conta: await ler(),
    total: 90000,
    fechada: false,
  })
  expect((await banco.gastos.toArray()).map(({ valor }) => valor).sort()).toEqual([500, 700])
  expect(await ler()).toMatchObject({ valor: 90000, vencimento: '2027-01-07', pagaEm: null })
})

test('não muda o valor de uma fatura já paga', async () => {
  const paga = { ...(await ler()), valor: 80000, pagaEm: '2027-01-05' }
  await importar(banco, {
    novos: [],
    casados: [],
    apagar: [],
    conta: paga,
    total: 90000,
    fechada: false,
  })
  expect(await banco.registros.count()).toBe(0)
})

test('sem nada novo, não envia nada', async () => {
  const antes = await banco.pendencias.count()
  await importar(banco, {
    novos: [],
    casados: [],
    apagar: [],
    conta: null,
    total: 90000,
    fechada: false,
  })
  expect(await banco.pendencias.count()).toBe(antes)
})

test('liga à fatura as compras novas e as que já estavam anotadas', async () => {
  const anotado = gasto({ divisao: { minhaParte: 300, com: 'Bia', devolvida: false } })
  await mudar(banco, { tabela: 'gastos', acao: 'gravar', dados: anotado })
  const nova = gasto({ valor: 500 })
  const fatura = { conta: cartao.id, mes: '2027-01' }
  const importacao = { novos: [nova], casados: [anotado], apagar: [], total: 0, fechada: false }
  await importar(banco, { ...importacao, conta: await ler() })
  const daFatura = banco.gastos.where('[fatura.conta+fatura.mes]').equals([cartao.id, '2027-01'])
  expect(await daFatura.count()).toBe(2)
  expect(await banco.gastos.get(anotado.id)).toEqual({ ...anotado, fatura })

  const pendencias = await banco.pendencias.count()
  const ligados = await daFatura.toArray()
  await importar(banco, { ...importacao, novos: [], casados: ligados, conta: await ler() })
  expect(await banco.pendencias.count()).toBe(pendencias)
})

describe('compra no cartão antes de vir no arquivo', () => {
  const doDia = (data: string, valor = 1000) =>
    gasto({ data, valor, fatura: { conta: cartao.id, mes: null } })
  const anotar = (...gastos: Gasto[]) =>
    mudar(banco, ...gastos.map((dados) => ({ tabela: 'gastos', acao: 'gravar', dados }) as const))
  const importarArquivo = async (casados: Gasto[], total: number, fechada: boolean) =>
    importar(banco, { novos: [], casados, apagar: [], conta: await ler(), total, fechada })
  const valores = async () => {
    const [gastos, registros] = [await banco.gastos.toArray(), await banco.registros.toArray()]
    return ['2026-12', '2027-01'].map((m) => contasDoMes([cartao], registros, m, gastos)[0]?.valor)
  }

  test('soma ao último arquivo e não conta duas vezes no próximo', async () => {
    const [antes, depois] = [doDia('2026-12-20'), doDia('2026-12-26', 500)]
    await anotar(antes, depois)
    expect(await valores()).toEqual([1500, 0])

    await importarArquivo([antes], 90000, false)
    expect(await valores()).toEqual([90500, 0])

    await importarArquivo([depois], 90500, true)
    expect(await valores()).toEqual([90500, 0])
  })

  test('se a fatura fechou sem ela, passa para a seguinte', async () => {
    await anotar(doDia('2026-12-30', 500))
    await importarArquivo([], 90000, true)
    expect(await valores()).toEqual([90000, 500])
  })
})
