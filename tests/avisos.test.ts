import { describe, expect, test } from 'vitest'
import { avisoDeLimite, avisoDeVencimento } from '../src/dominio/avisos.ts'
import { type Conta, type Gasto, type Registro, SEM_AJUSTES } from '../src/dominio/tipos.ts'
import { conta, gasto, registro } from './fabrica.ts'

/** O espaço depois de "R$" é um que não quebra linha. */
const limpo = <T>(aviso: T): T => JSON.parse(JSON.stringify(aviso).replaceAll('\u00a0', ' '))

describe('contas a vencer', () => {
  const aluguel = conta({ nome: 'Aluguel', dia: 10, valor: 135000 })
  const internet = conta({ nome: 'Internet', dia: 11, valor: 8990 })
  const fatura = conta({ nome: 'Fatura', tipo: 'fatura', dia: 10, valor: 0 })
  const avisar = (hoje: string, contas: Conta[], registros: Registro[] = []) =>
    limpo(avisoDeVencimento({ contas, registros, gastos: [], ajustes: SEM_AJUSTES }, hoje))

  test('avisa na véspera e no dia, e só nesses dois', () => {
    expect(avisar('2027-02-08', [aluguel])).toBeNull()
    expect(avisar('2027-02-09', [aluguel])).toEqual({
      chaves: ['vencimento 2027-02-09'],
      titulo: 'Aluguel vence amanhã',
      texto: 'R$ 1.350,00',
      abrir: '/#/2027-01',
    })
    expect(avisar('2027-02-10', [aluguel])?.titulo).toBe('Aluguel vence hoje')
    expect(avisar('2027-02-11', [aluguel])).toBeNull()
  })

  test('uma conta paga não aparece', () => {
    const paga = {
      conta: aluguel.id,
      mes: '2027-02',
      valor: 135000,
      pagaEm: '2027-02-05',
      fechada: false,
    }
    expect(avisar('2027-02-10', [aluguel], [paga])).toBeNull()
    expect(avisar('2027-02-10', [aluguel, internet], [paga])?.titulo).toBe('Internet vence amanhã')
  })

  test('várias contas saem em um aviso só, com o valor daquele mês', () => {
    const ajustada = {
      conta: aluguel.id,
      mes: '2027-02',
      valor: 140000,
      pagaEm: null,
      fechada: false,
    }
    expect(avisar('2027-02-09', [aluguel, fatura], [ajustada])).toMatchObject({
      titulo: '2 contas vencem amanhã',
      texto: 'Aluguel, R$ 1.400,00\nFatura',
    })
    expect(avisar('2027-02-10', [aluguel, internet])).toMatchObject({
      titulo: '2 contas vencem até amanhã',
      texto: 'Hoje: Aluguel, R$ 1.350,00\nAmanhã: Internet, R$ 89,90',
    })
  })

  test('a fatura já conta as compras feitas depois do arquivo', () => {
    const compra = gasto({
      data: '2027-01-20',
      valor: 1050,
      fatura: { conta: fatura.id, mes: null },
    })
    const importada = registro({ conta: fatura.id, mes: '2027-02', valor: 90000 })
    const dados = { contas: [fatura], registros: [importada], ajustes: SEM_AJUSTES }
    expect(limpo(avisoDeVencimento({ ...dados, gastos: [compra] }, '2027-02-09'))).toMatchObject({
      titulo: 'Fatura vence amanhã',
      texto: 'R$ 910,50',
    })
  })

  test('funciona na virada da quinzena, do mês e do ano', () => {
    const [dia1, dia15, dia16, dia31] = [1, 15, 16, 31].map((dia) =>
      conta({ nome: `Dia ${dia}`, dia, desde: '2026-01' }),
    ) as [Conta, Conta, Conta, Conta]
    expect(avisar('2027-01-15', [dia15, dia16])?.titulo).toBe('2 contas vencem até amanhã')
    expect(avisar('2026-12-31', [dia1, dia31])).toMatchObject({
      texto: 'Hoje: Dia 31, R$ 1.000,00\nAmanhã: Dia 1, R$ 1.000,00',
      abrir: '/#/2026-12',
    })
    // Em fevereiro, a conta do dia 31 vence no dia 28.
    expect(avisar('2027-02-27', [dia31])?.titulo).toBe('Dia 31 vence amanhã')
  })

  test('respeita quem desligou, e só este tipo', () => {
    const dados = { contas: [aluguel], registros: [], gastos: [] }
    const ajustes = { ...SEM_AJUSTES, avisos: { vencimento: false, limite: true } }
    expect(avisoDeVencimento({ ...dados, ajustes }, '2027-02-10')).toBeNull()
  })
})

describe('limite do dia a dia', () => {
  const avisar = (gastos: Gasto[], ajustes = {}) =>
    limpo(
      avisoDeLimite(
        {
          contas: [],
          registros: [],
          gastos,
          ajustes: { ...SEM_AJUSTES, limiteDiaADia: 100000, ...ajustes },
        },
        '2027-01-20',
      ),
    )

  test('avisa em 80% e em 100%, cada um com a sua chave', () => {
    expect(avisar([gasto({ valor: 79999 })])).toBeNull()
    expect(avisar([gasto({ valor: 80000 })])).toEqual({
      chaves: ['limite 2027-01 100000 80'],
      titulo: 'Você já usou 80% do limite',
      texto: 'R$ 800,00 de R$ 1.000,00 no dia a dia. Restam R$ 200,00 até o fim do mês.',
      abrir: '/#/',
    })
    // Um centavo antes do limite ainda é 99%.
    expect(avisar([gasto({ valor: 99999 })])?.titulo).toBe('Você já usou 99% do limite')
    expect(avisar([gasto({ valor: 100000 })])?.titulo).toBe('O limite do mês acabou')
    expect(avisar([gasto({ valor: 120000 })])).toMatchObject({
      chaves: ['limite 2027-01 100000 100', 'limite 2027-01 100000 80'],
      titulo: 'Você passou do limite do mês',
      texto: 'R$ 1.200,00 de R$ 1.000,00 no dia a dia.',
    })
  })

  test('parcela, assinatura, outro mês e a parte dos outros não contam', () => {
    expect(
      avisar([
        gasto({ valor: 90000, parcela: { numero: 1, total: 3 } }),
        gasto({ valor: 90000, categoria: 'Assinaturas' }),
        gasto({ valor: 90000, data: '2026-12-31' }),
        gasto({ valor: 90000, divisao: { minhaParte: 45000, com: 'Bia', devolvida: false } }),
      ]),
    ).toBeNull()
  })

  test('sem limite, ou com o tipo desligado, fica quieto', () => {
    const muito = [gasto({ valor: 500000 })]
    expect(avisar(muito, { limiteDiaADia: null })).toBeNull()
    expect(avisar(muito, { avisos: { vencimento: true, limite: false } })).toBeNull()
  })
})
