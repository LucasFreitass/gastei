import { describe, expect, test } from 'vitest'
import { conciliar as conciliarCom, datarParcelas } from '../src/dominio/conciliacao.ts'
import type { Gasto, LinhaDaFatura } from '../src/dominio/tipos.ts'
import { gasto } from './fabrica.ts'

const linha = (dados: Partial<LinhaDaFatura> = {}): LinhaDaFatura => ({
  data: '2027-01-10',
  loja: 'LOJA 0042',
  valor: 1000,
  parcela: null,
  ...dados,
})

const conciliar = (fatura: LinhaDaFatura[], gastos: Gasto[]) => conciliarCom(fatura, gastos, null)

test('não repete a compra que a automação já anotou', () => {
  const anotado = gasto()
  const { casados, novas, semPar } = conciliar([linha({ data: '2027-01-12' })], [anotado])
  expect(casados.map((par) => par.gasto)).toEqual([anotado])
  expect(novas).toEqual([])
  expect(semPar).toEqual([])
})

test('dois pedágios iguais no mesmo dia continuam sendo dois', () => {
  const { casados, novas } = conciliar([linha(), linha()], [gasto()])
  expect(casados).toHaveLength(1)
  expect(novas).toHaveLength(1)
})

test('importar a mesma fatura de novo não cria nada', () => {
  const fatura = [linha(), linha(), linha({ valor: 2500 })]
  const importados = fatura.map(({ data, loja, valor }) =>
    gasto({ data, loja, valor, origem: 'importacao' }),
  )
  expect(conciliar(fatura, importados).novas).toEqual([])
})

test('com valor igual, escolhe a data mais próxima', () => {
  const longe = gasto({ data: '2027-01-07' })
  const perto = gasto({ data: '2027-01-10' })
  expect(conciliar([linha()], [longe, perto]).casados[0]?.gasto).toBe(perto)
})

test('além de três dias, não junta', () => {
  const anotado = gasto({ data: '2027-01-06' })
  expect(conciliar([linha()], [anotado]).novas).toHaveLength(1)
})

test('Pix não é procurado na fatura do cartão', () => {
  const { novas, semPar } = conciliar([linha()], [gasto({ meio: 'pix' })])
  expect(novas).toHaveLength(1)
  expect(semPar).toEqual([])
})

describe('para conferir', () => {
  const fatura = [
    linha({ data: '2027-01-05', valor: 100 }),
    linha({ data: '2027-01-20', valor: 200 }),
  ]
  const conferir = (dados: Partial<Gasto>) => conciliar(fatura, [gasto(dados)]).semPar.length

  test('o que foi anotado no cartão e não veio na fatura', () => {
    expect(conferir({ data: '2027-01-10' })).toBe(1)
  })

  test('fora do período, a compra pode estar em outra fatura', () => {
    expect(conferir({ data: '2027-01-04' })).toBe(0)
    expect(conferir({ data: '2027-01-25' })).toBe(0)
  })

  test('uma compra de ontem ainda pode aparecer', () => {
    expect(conferir({ data: '2027-01-19' })).toBe(0)
  })

  test('o que veio da fatura de outro cartão não entra', () => {
    expect(conferir({ data: '2027-01-10', origem: 'importacao' })).toBe(0)
  })
})

describe('parcelas', () => {
  const parcela = (numero: number) => ({ numero, total: 3 })

  test('contam no mês da fatura, não no da compra', () => {
    const linhas = [
      linha({ data: '2026-10-31', parcela: parcela(3) }),
      linha({ data: '2027-01-20', parcela: parcela(1) }),
      linha({ data: '2026-12-29' }),
    ]
    expect(datarParcelas(linhas, '2027-01').map(({ data }) => data)).toEqual([
      '2027-01-01',
      '2027-01-20',
      '2026-12-29',
    ])
  })

  test('antecipadas na mesma fatura, cada uma casa só com ela mesma', () => {
    const anotada = gasto({ parcela: parcela(2) })
    const { casados, novas } = conciliar(
      [linha({ parcela: parcela(3) }), linha({ parcela: parcela(2) })],
      [anotada],
    )
    expect(casados.map((par) => par.linha.parcela?.numero)).toEqual([2])
    expect(novas.map((nova) => nova.parcela?.numero)).toEqual([3])
  })

  test('uma anotação sem parcela ainda casa com ela', () => {
    expect(conciliar([linha({ parcela: parcela(1) })], [gasto()]).novas).toEqual([])
  })
})

describe('com a fatura escolhida', () => {
  const desta = { conta: 'a', mes: '2027-02' }
  const outra = { conta: 'b', mes: '2027-02' }

  test('uma compra parecida em outro cartão é outra compra', () => {
    const doOutro = gasto({ loja: 'LOJA 0077', fatura: outra })
    const { casados, novas, semPar } = conciliarCom([linha()], [doOutro], desta)
    expect(casados).toEqual([])
    expect(novas).toHaveLength(1)
    expect(semPar).toEqual([])
  })

  test('importar na conta certa depois da errada não duplica', () => {
    const naErrada = gasto({ loja: 'LOJA 0042', origem: 'importacao', fatura: outra })
    const { casados, novas } = conciliarCom([linha()], [naErrada], desta)
    expect(casados.map((par) => par.gasto)).toEqual([naErrada])
    expect(novas).toEqual([])
  })

  test('entre um gasto solto e um de outra fatura, casa com o solto', () => {
    const solto = gasto({ data: '2027-01-12' })
    const deOutra = gasto({ loja: 'LOJA 0042', fatura: outra })
    expect(conciliarCom([linha()], [deOutra, solto], desta).casados[0]?.gasto).toBe(solto)
  })

  test('a compra que ainda não veio casa em qualquer mês do mesmo cartão', () => {
    const doCartao = gasto({ loja: 'Loja Boa', fatura: { conta: desta.conta, mes: null } })
    expect(conciliarCom([linha()], [doCartao], desta).casados[0]?.gasto).toBe(doCartao)
  })

  test('a que é de outro cartão não casa nem vai para conferir', () => {
    const periodo = [linha({ data: '2027-01-05' }), linha({ data: '2027-01-20', valor: 100 })]
    const doOutro = gasto({ loja: 'Loja Boa', valor: 7700, fatura: { conta: 'b', mes: null } })
    expect(conciliarCom(periodo, [doOutro], desta).semPar).toEqual([])
    const igual = { ...doOutro, data: '2027-01-05', valor: linha().valor }
    expect(conciliarCom(periodo, [igual], desta).casados).toEqual([])
  })

  test('a que ainda não veio e é do período vai para conferir', () => {
    const periodo = [linha({ data: '2027-01-05' }), linha({ data: '2027-01-20', valor: 100 })]
    const falta = gasto({ valor: 7700, fatura: { conta: desta.conta, mes: null } })
    expect(conciliarCom(periodo, [falta], desta).semPar).toEqual([falta])
    const recente = { ...falta, data: '2027-01-19' }
    expect(conciliarCom(periodo, [recente], desta).semPar).toEqual([])
  })

  test('o que estava nela e sumiu do arquivo vai para conferir', () => {
    const cancelada = gasto({ valor: 7700, origem: 'importacao', fatura: desta })
    expect(conciliarCom([linha()], [cancelada], desta).semPar).toEqual([cancelada])
  })
})
