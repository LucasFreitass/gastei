import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { Banco, mudar } from '../src/dados/banco.ts'
import { desfazerPagamento, pagar } from '../src/dados/contas.ts'
import { contasDoMes } from '../src/dominio/contas.ts'
import type { ContaDoMes } from '../src/dominio/tipos.ts'
import { conta, gasto, registro } from './fabrica.ts'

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
  expect(await ler()).toMatchObject({ valor: 13000, pagaEm: '2027-01-09', fechada: false })
})

test('depois de desfazer, o reajuste volta a valer', async () => {
  await pagar(banco, await ler(), '2027-01-09')
  await desfazerPagamento(banco, await ler())
  await reajustar(15000)
  expect(await ler()).toMatchObject({ valor: 15000, pagaEm: null, fechada: false })
})

test('desfazer mantém o valor digitado só para aquele mês', async () => {
  const dados = { conta: luz.id, mes: VENCIMENTO, valor: 14550, pagaEm: null, fechada: false }
  await mudar(banco, { tabela: 'registros', acao: 'gravar', dados })
  await pagar(banco, await ler(), '2027-01-09')
  await desfazerPagamento(banco, await ler())
  expect(await ler()).toMatchObject({ valor: 14550, pagaEm: null, fechada: false })
})

test.each([
  ['só com compras anotadas', null, 1000],
  ['com um arquivo importado', { valor: 90000 }, 91000],
  ['com menos a pagar do que as compras', { valor: -300 }, 700],
  // A compra não veio na fatura fechada, então é da próxima.
  ['com a fatura fechada', { valor: 90000, fechada: true }, 90000],
])('pagar a fatura e desfazer volta ao mesmo valor, %s', async (_, guardado, valor) => {
  const cartao = conta({ id: luz.id, nome: 'Cartão', tipo: 'fatura', valor: 0, dia: 7 })
  const compra = gasto({ data: '2026-12-20', fatura: { conta: cartao.id, mes: null } })
  await mudar(
    banco,
    { tabela: 'contas', acao: 'gravar', dados: cartao },
    { tabela: 'gastos', acao: 'gravar', dados: compra },
  )
  if (guardado) {
    const dados = registro({ conta: cartao.id, mes: VENCIMENTO, ...guardado })
    await mudar(banco, { tabela: 'registros', acao: 'gravar', dados })
  }
  const lerFatura = async () =>
    contasDoMes([cartao], await banco.registros.toArray(), MES, [compra])[0] as ContaDoMes

  const antes = await lerFatura()
  expect(antes.valor).toBe(valor)
  await pagar(banco, antes, '2027-01-07')
  expect(await lerFatura()).toMatchObject({ valor: antes.valor, pagaEm: '2027-01-07' })
  await desfazerPagamento(banco, await lerFatura())
  expect(await lerFatura()).toEqual(antes)
})
