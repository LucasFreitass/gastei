import 'fake-indexeddb/auto'
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { Banco, type Mudanca, mudar } from '../src/dados/banco.ts'
import { type Nuvem, sincronizar } from '../src/dados/sincronizar.ts'
import {
  type Ajustes,
  type Conta,
  type Gasto,
  type Registro,
  SEM_AJUSTES,
} from '../src/dominio/tipos.ts'
import { conta, gasto, registro } from './fabrica.ts'
import { como, criarPessoa, criarPostgres, nuvemDe } from './postgres.ts'

let pg: PGlite
let pessoa: string
let nuvem: Nuvem
let celular: Banco
let computador: Banco

beforeAll(async () => {
  pg = await criarPostgres()
})
afterAll(() => pg.close())
beforeEach(async () => {
  pessoa = await criarPessoa(pg)
  nuvem = nuvemDe(pg, pessoa)
  celular = new Banco(`celular-${pessoa}`)
  computador = new Banco(`computador-${pessoa}`)
})

const gravarGasto = (dados: Gasto): Mudanca => ({ tabela: 'gastos', acao: 'gravar', dados })
const gravarConta = (dados: Conta): Mudanca => ({ tabela: 'contas', acao: 'gravar', dados })

describe('cópia no aparelho e nuvem', () => {
  test('o que um aparelho anota aparece igual no outro', async () => {
    const moto = conta({ nome: 'Moto', ate: '2029-03', parcelas: 36, cor: 'roxo' })
    const compra = gasto({
      categoria: 'Roupas',
      parcela: { numero: 2, total: 3 },
      fatura: { conta: moto.id, mes: '2027-02' },
      divisao: { minhaParte: 0, com: 'Bia', devolvida: false },
    })
    const registro = {
      conta: moto.id,
      mes: '2027-01',
      valor: 71830,
      pagaEm: '2027-01-08',
      fechada: false,
    }
    const ajustes = {
      limiteDiaADia: 160000,
      nomes: { Outros: 'Diversos', Roupas: 'Roupas' },
      avisos: { vencimento: false, limite: true },
      separar: { nome: 'Reserva', porcento: 15 },
    }
    await mudar(
      celular,
      gravarConta(moto),
      { tabela: 'registros', acao: 'gravar', dados: registro },
      gravarGasto(compra),
      { tabela: 'ajustes', acao: 'gravar', dados: ajustes },
    )
    await sincronizar(nuvem, celular)
    await sincronizar(nuvem, computador)

    expect(await computador.contas.toArray()).toEqual([moto])
    expect(await computador.registros.toArray()).toEqual([registro])
    expect(await computador.gastos.toArray()).toEqual([compra])
    expect(await computador.ajustes.toArray()).toEqual([ajustes])
  })

  test('uma versão antiga do app não mexe nos ajustes que não conhece', async () => {
    const avisos = { vencimento: false, limite: false }
    const separar = { nome: 'Reserva', porcento: 15 }
    await nuvem.sincronizar([
      { tabela: 'ajustes', acao: 'gravar', dados: { ...SEM_AJUSTES, avisos, separar } },
    ])
    const antigos = { limiteDiaADia: 7000, nomes: {} }
    const estado = await nuvem.sincronizar([
      { tabela: 'ajustes', acao: 'gravar', dados: antigos as Ajustes },
    ])
    expect(estado.ajustes).toEqual({ ...antigos, avisos, separar })
  })

  test('uma versão antiga do app não apaga a cor da conta, mas a pessoa apaga', async () => {
    const azul = conta({ cor: 'azul' })
    const { cor: _, ...antiga } = { ...azul, valor: 5 }
    await nuvem.sincronizar([gravarConta(azul)])
    const depois = await nuvem.sincronizar([gravarConta(antiga as Conta)])
    expect(depois.contas).toEqual([{ ...azul, valor: 5 }])
    const semCor = await nuvem.sincronizar([gravarConta({ ...azul, cor: null })])
    expect(semCor.contas).toEqual([{ ...azul, cor: null }])
  })

  test('a compra guarda o cartão antes de ter a fatura', async () => {
    const compra = gasto({ fatura: { conta: crypto.randomUUID(), mes: null } })
    expect((await nuvem.sincronizar([gravarGasto(compra)])).gastos).toEqual([compra])
    // Um mês sem o cartão não diz nada.
    const semCartao = { ...compra, fatura: { conta: null, mes: '2027-02' } }
    await expect(nuvem.sincronizar([gravarGasto(semCartao as unknown as Gasto)])).rejects.toThrow(
      'gastos_fatura_check',
    )
  })

  test('uma versão antiga do app não reabre uma fatura fechada', async () => {
    const cartao = conta({ tipo: 'fatura' })
    const fechada = registro({ conta: cartao.id, valor: -300, fechada: true })
    const { fechada: _, ...antigo } = { ...fechada, valor: 500 }
    await nuvem.sincronizar([
      gravarConta(cartao),
      { tabela: 'registros', acao: 'gravar', dados: fechada },
    ])
    const { registros } = await nuvem.sincronizar([
      { tabela: 'registros', acao: 'gravar', dados: antigo as Registro },
    ])
    expect(registros).toEqual([{ ...fechada, valor: 500 }])
  })

  test('sem internet, o gasto fica na tela e na fila', async () => {
    const semRede: Nuvem = { sincronizar: () => Promise.reject(new TypeError('Failed to fetch')) }
    await mudar(celular, gravarGasto(gasto()))
    await expect(sincronizar(semRede, celular)).rejects.toThrow('Failed to fetch')
    expect(await celular.gastos.count()).toBe(1)
    expect(await celular.pendencias.count()).toBe(1)

    await sincronizar(nuvem, celular)
    expect(await celular.pendencias.count()).toBe(0)
    expect((await nuvem.sincronizar([])).gastos).toHaveLength(1)
  })

  test('se a resposta se perder, repetir o envio não duplica', async () => {
    const respostaPerdida: Nuvem = {
      async sincronizar(mudancas) {
        await nuvem.sincronizar(mudancas)
        throw new TypeError('Failed to fetch')
      },
    }
    await mudar(celular, gravarGasto(gasto()))
    await expect(sincronizar(respostaPerdida, celular)).rejects.toThrow()
    await sincronizar(nuvem, celular)
    expect((await nuvem.sincronizar([])).gastos).toHaveLength(1)
  })

  test('o que é anotado durante o envio não some', async () => {
    const tarde = gasto({ loja: 'Anotado no meio' })
    const lenta: Nuvem = {
      async sincronizar(mudancas) {
        const estado = await nuvem.sincronizar(mudancas)
        await mudar(celular, gravarGasto(tarde))
        return estado
      },
    }
    await mudar(celular, gravarGasto(gasto()))
    await sincronizar(lenta, celular)
    expect(await celular.gastos.count()).toBe(2)
    expect(await celular.pendencias.count()).toBe(1)
  })

  test('apagar em um aparelho apaga no outro, com os pagamentos da conta', async () => {
    const internet = conta()
    await mudar(celular, gravarConta(internet), {
      tabela: 'registros',
      acao: 'gravar',
      dados: { conta: internet.id, mes: '2027-01', valor: 1, pagaEm: null, fechada: false },
    })
    await sincronizar(nuvem, celular)
    await sincronizar(nuvem, computador)

    await mudar(computador, { tabela: 'contas', acao: 'apagar', dados: { id: internet.id } })
    expect(await computador.registros.count()).toBe(0)
    await sincronizar(nuvem, computador)
    await sincronizar(nuvem, celular)
    expect(await celular.contas.count()).toBe(0)
    expect(await celular.registros.count()).toBe(0)
  })

  test('pagar uma conta que o outro aparelho apagou não trava a fila', async () => {
    await mudar(
      celular,
      {
        tabela: 'registros',
        acao: 'gravar',
        dados: {
          conta: crypto.randomUUID(),
          mes: '2027-01',
          valor: 1,
          pagaEm: null,
          fechada: false,
        },
      },
      gravarGasto(gasto()),
    )
    await sincronizar(nuvem, celular)
    expect(await celular.pendencias.count()).toBe(0)
    expect(await celular.gastos.count()).toBe(1)
  })
})

describe('permissões no banco', () => {
  const TABELAS = ['contas', 'registros', 'gastos', 'ajustes']

  test('uma pessoa não lê nem altera os dados de outra', async () => {
    const minha = conta()
    const meu = gasto()
    await nuvem.sincronizar([
      gravarConta(minha),
      gravarGasto(meu),
      {
        tabela: 'registros',
        acao: 'gravar',
        dados: { conta: minha.id, mes: '2027-01', valor: 5, pagaEm: null, fechada: false },
      },
      { tabela: 'ajustes', acao: 'gravar', dados: { ...SEM_AJUSTES, limiteDiaADia: 100 } },
    ])
    const antes = await nuvem.sincronizar([])

    const intrusa = await criarPessoa(pg)
    const daIntrusa = nuvemDe(pg, intrusa)
    expect(await daIntrusa.sincronizar([])).toEqual({
      contas: [],
      registros: [],
      gastos: [],
      ajustes: null,
      recebidos: [],
      chave: null,
      historico: [],
    })
    // Usar os mesmos ids cria ou apaga só do lado de quem pediu.
    await daIntrusa.sincronizar([
      gravarGasto({ ...meu, valor: 1 }),
      { tabela: 'contas', acao: 'apagar', dados: { id: minha.id } },
    ])
    for (const tabela of TABELAS) {
      await como(pg, intrusa, `delete from public.${tabela}`)
      expect(await como(pg, intrusa, `select * from public.${tabela}`)).toEqual([])
    }
    await expect(
      como(pg, intrusa, 'insert into public.ajustes (dono) values ($1)', [await criarPessoa(pg)]),
    ).rejects.toThrow('row-level security')
    expect(await nuvem.sincronizar([])).toEqual(antes)
  })

  test('sem entrar na conta, nada responde', async () => {
    const pedidos = [...TABELAS, 'historico'].map((tabela) => `select * from public.${tabela}`)
    for (const sql of [...pedidos, `select public.sincronizar('[]')`]) {
      await expect(como(pg, null, sql)).rejects.toThrow('permission denied')
    }
  })

  test('o histórico só é lido, e só por quem é dono', async () => {
    await pg.query('insert into public.historico (dono, mes, total) values ($1, $2, $3)', [
      pessoa,
      '2025-03',
      123400,
    ])
    await sincronizar(nuvem, celular)
    expect(await celular.historico.toArray()).toEqual([{ mes: '2025-03', total: 123400 }])
    const outra = await criarPessoa(pg)
    expect(await como(pg, outra, 'select * from public.historico')).toEqual([])
    for (const sql of [
      'delete from public.historico',
      `insert into public.historico values ('${outra}', '2025-03', 1)`,
    ]) {
      await expect(como(pg, outra, sql)).rejects.toThrow('permission denied')
    }
  })

  test.each([
    ['maior que o valor', { valor: 1000, divisao: { minhaParte: 1001 } }],
    ['de um estorno', { valor: -1000, divisao: { minhaParte: 0 } }],
  ])('o banco recusa uma parte %s', async (_, { valor, divisao }) => {
    const dados = gasto({ valor, divisao: { ...divisao, com: null, devolvida: false } })
    await expect(nuvem.sincronizar([gravarGasto(dados)])).rejects.toThrow('check constraint')
  })

  test('uma mudança inválida desfaz o lote inteiro', async () => {
    await expect(
      nuvem.sincronizar([gravarGasto(gasto()), gravarGasto(gasto({ valor: 0 }))]),
    ).rejects.toThrow('check constraint')
    expect((await nuvem.sincronizar([])).gastos).toEqual([])
  })
})
