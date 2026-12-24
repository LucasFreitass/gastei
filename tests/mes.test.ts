import { describe, expect, test } from 'vitest'
import { parteDoMes, resumirMes } from '../src/dominio/mes.ts'
import type { ContaDoMes } from '../src/dominio/tipos.ts'
import { gasto } from './fabrica.ts'

const aluguel: ContaDoMes = {
  id: 'aluguel',
  nome: 'Aluguel',
  valor: 100000,
  vencimento: '2027-01-10',
}
const base = { mes: '2027-01', contas: [aluguel], gastos: [], limiteDiaADia: 50000 }

describe('quanto já gastei no mês', () => {
  test('a conta fixa conta antes de ser paga', () => {
    const resumo = resumirMes(base)
    expect(resumo.total).toBe(100000)
    expect(resumo.faltaPagar).toBe(100000)
  })

  test('pagar a conta não muda o total, só o que falta', () => {
    const resumo = resumirMes({ ...base, contas: [{ ...aluguel, pagaEm: '2027-01-09' }] })
    expect(resumo.total).toBe(100000)
    expect(resumo.faltaPagar).toBe(0)
  })

  test('a parcela entra no fixo, e a compra avulsa no dia a dia', () => {
    const gastos = [
      gasto({ valor: 20000, parcela: { numero: 2, total: 10 } }),
      gasto({ valor: 3000, meio: 'pix' }),
    ]
    expect(resumirMes({ ...base, gastos })).toMatchObject({
      fixo: 120000,
      diaADia: 3000,
      total: 123000,
      limite: 170000,
    })
  })

  test('só entra o que é do mês', () => {
    const gastos = [gasto({ data: '2026-12-31' }), gasto({ data: '2027-02-01' })]
    const contas = [{ ...aluguel, vencimento: '2027-02-10' }]
    expect(resumirMes({ ...base, contas, gastos }).total).toBe(0)
  })

  test.each([
    [39999, 'tranquilo'],
    [40000, 'atencao'],
    [50000, 'estourou'],
  ])('com %i centavos de um limite de 50000, o aviso é %s', (valor, aviso) => {
    expect(resumirMes({ ...base, gastos: [gasto({ valor })] }).aviso).toBe(aviso)
  })
})

test('mede a parte do mês que já passou', () => {
  expect(parteDoMes('2027-01-31')).toBe(1)
  expect(parteDoMes('2028-02-29')).toBe(1)
  expect(parteDoMes('2027-04-15')).toBe(0.5)
})
