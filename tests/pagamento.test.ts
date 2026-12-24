import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { Banco, mudar } from '../src/dados/banco.ts'
import { desfazerPagamento, pagar } from '../src/dados/contas.ts'
import { contasDoMes } from '../src/dominio/contas.ts'
import type { ContaDoMes } from '../src/dominio/tipos.ts'
import { conta } from './fabrica.ts'

/** A conta vence em janeiro e fecha dezembro. */
const VENCIMENTO = '2027-01'
const MES = '2026-12'
const luz = conta({ nome: 'Energia', valor: 13000 })
let banco: Banco

beforeEach(async () => {
  banco = new Banco(crypto.randomUUID())
  await mudar(banco, { tabela: 'contas', acao: 'gravar', dados: luz })
})

async function ler(): Promise<ContaDoMes> {
  const registros = await banco.registros.toArray()
  return contasDoMes(await banco.contas.toArray(), registros, MES)[0] as ContaDoMes
}
const reajustar = (valor: number) =>
  mudar(banco, { tabela: 'contas', acao: 'gravar', dados: { ...luz, valor } })

test('um reajuste não muda o que já foi pago', async () => {
  await pagar(banco, await ler(), '2027-01-09')
  await reajustar(15000)
  expect(await ler()).toMatchObject({ valor: 13000, pagaEm: '2027-01-09' })
})

test('depois de desfazer, o reajuste volta a valer', async () => {
  await pagar(banco, await ler(), '2027-01-09')
  await desfazerPagamento(banco, await ler())
  await reajustar(15000)
  expect(await ler()).toMatchObject({ valor: 15000, pagaEm: null })
})

test('desfazer mantém o valor digitado só para aquele mês', async () => {
  const dados = { conta: luz.id, mes: VENCIMENTO, valor: 14550, pagaEm: null }
  await mudar(banco, { tabela: 'registros', acao: 'gravar', dados })
  await pagar(banco, await ler(), '2027-01-09')
  await desfazerPagamento(banco, await ler())
  expect(await ler()).toMatchObject({ valor: 14550, pagaEm: null })
})
