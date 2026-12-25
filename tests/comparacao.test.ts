import { expect, test } from 'vitest'
import { dozeMesesAte, mediaDosFechados, totaisPorMes } from '../src/dominio/comparacao.ts'
import { conta, gasto } from './fabrica.ts'

const vazio = { contas: [], registros: [], gastos: [], historico: [] }

test('doze meses, atravessando o ano', () => {
  const meses = dozeMesesAte('2027-02')
  expect(meses).toHaveLength(12)
  expect([meses[0], meses.at(-1)]).toEqual(['2026-03', '2027-02'])
})

test('o mês antigo usa o total guardado, mesmo com compras soltas nele', () => {
  const entrada = {
    ...vazio,
    historico: [{ mes: '2026-12', total: 400000 }],
    gastos: [gasto({ data: '2026-12-29' }), gasto({ data: '2027-01-02', valor: 2500 })],
  }
  expect(totaisPorMes(entrada, dozeMesesAte('2027-01'))).toEqual([
    { mes: '2026-12', total: 400000, antigo: true },
    { mes: '2027-01', total: 2500, antigo: false },
  ])
})

test('o total é o mesmo da tela do mês: contas fixas, e só a minha parte', () => {
  const divisao = { minhaParte: 1000, com: null, devolvida: false }
  const entrada = {
    ...vazio,
    contas: [conta({ dia: 20 }), conta({ tipo: 'fatura', dia: 20, valor: 9999 })],
    gastos: [gasto({ valor: 5000, divisao })],
  }
  expect(totaisPorMes(entrada, ['2027-01'])[0]?.total).toBe(101000)
})

test('a média só usa meses terminados', () => {
  const total = (mes: string, valor: number) => ({ mes, total: valor, antigo: false })
  const totais = [total('2026-11', 1000), total('2026-12', 2001), total('2027-01', 9)]
  expect(mediaDosFechados(totais, '2027-01')).toBe(1501)
  expect(mediaDosFechados(totais, '2026-11')).toBeNull()
})
