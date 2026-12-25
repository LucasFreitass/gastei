import { describe, expect, test } from 'vitest'
import { resumirMes } from '../src/dominio/mes.ts'
import { contaDoMes, gasto } from './fabrica.ts'

const aluguel = contaDoMes()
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

  test('a fatura falta pagar, mas não soma de novo no total', () => {
    const fatura = contaDoMes({ tipo: 'fatura', valor: 70000 })
    const resumo = resumirMes({ ...base, contas: [aluguel, fatura] })
    expect(resumo.total).toBe(100000)
    expect(resumo.faltaPagar).toBe(170000)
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

  test('assinatura não gasta o limite do dia a dia', () => {
    const gastos = [gasto({ valor: 4000, categoria: 'Assinaturas' })]
    expect(resumirMes({ ...base, gastos })).toMatchObject({ fixo: 104000, diaADia: 0 })
  })

  test('só entram os gastos do mês', () => {
    const gastos = [gasto({ data: '2026-12-31' }), gasto({ data: '2027-02-01' })]
    expect(resumirMes({ ...base, gastos }).diaADia).toBe(0)
  })

  test('um estorno diminui o total', () => {
    const gastos = [gasto({ valor: 5000 }), gasto({ valor: -2000 })]
    expect(resumirMes({ ...base, gastos }).diaADia).toBe(3000)
  })

  test('de um gasto dividido entra só a minha parte, devolvida ou não', () => {
    const divisao = { minhaParte: 6000, com: null, devolvida: false }
    const gastos = [
      gasto({ valor: 10000, divisao }),
      gasto({ valor: 10000, divisao: { ...divisao, devolvida: true } }),
      gasto({ valor: 8000, parcela: { numero: 1, total: 2 }, divisao }),
    ]
    expect(resumirMes({ ...base, gastos })).toMatchObject({ diaADia: 12000, fixo: 106000 })
  })

  test.each([
    [39999, 'tranquilo'],
    [40000, 'atencao'],
    [50000, 'estourou'],
  ])('com %i centavos de um limite de 50000, o aviso é %s', (valor, aviso) => {
    expect(resumirMes({ ...base, gastos: [gasto({ valor })] }).aviso).toBe(aviso)
  })

  test('sem limite escolhido, não avisa nada', () => {
    const resumo = resumirMes({ ...base, limiteDiaADia: null })
    expect(resumo).toMatchObject({ limite: null, aviso: null, total: 100000 })
  })
})
