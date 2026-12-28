import 'fake-indexeddb/auto'
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { Banco, mudar } from '../src/dados/banco.ts'
import { type Nuvem, sincronizar } from '../src/dados/sincronizar.ts'
import type { Conta } from '../src/dominio/tipos.ts'
import { conta, gasto } from './fabrica.ts'
import { como, criarPessoa, criarPostgres, nuvemDe } from './postgres.ts'

const COMPRA = 'R$ 23,45 em Padaria Aurora'

let pg: PGlite
let pessoa: string
let nuvem: Nuvem
let celular: Banco

beforeAll(async () => {
  pg = await criarPostgres()
})
afterAll(() => pg.close())
beforeEach(async () => {
  pessoa = await criarPessoa(pg)
  nuvem = nuvemDe(pg, pessoa)
  celular = new Banco(`celular-${pessoa}`)
})

async function criarChave(dono = pessoa): Promise<string> {
  const [linha] = await como<{ r: string }>(pg, dono, 'select public.criar_chave() r')
  return linha?.r ?? ''
}

/** Como o atalho chama: sem entrar na conta. */
const enviar = (chave: string, texto: string | null) =>
  como(pg, null, 'select public.anotar($1, $2)', [chave, texto])

/** Faz de conta que o último envio foi há mais tempo. */
const passar = (minutos: number) =>
  pg.query(
    'update public.chaves set usada_em = usada_em - make_interval(mins => $1) where dono = $2',
    [minutos, pessoa],
  )

const recebidos = async () => (await nuvem.sincronizar([])).recebidos

describe('o que o iPhone envia', () => {
  test('vira um gasto, com a categoria que a pessoa ensinou', async () => {
    await mudar(celular, {
      tabela: 'gastos',
      acao: 'gravar',
      dados: gasto({ loja: 'Padaria Aurora', categoria: 'Lazer' }),
    })
    await enviar(await criarChave(), COMPRA)
    await sincronizar(nuvem, celular)
    await sincronizar(nuvem, celular)

    const estado = await nuvem.sincronizar([])
    expect(estado.recebidos).toEqual([])
    expect(estado.gastos).toHaveLength(2)
    expect(estado.gastos).toContainEqual(
      expect.objectContaining({ valor: 2345, categoria: 'Lazer', origem: 'automacao' }),
    )
    expect(await celular.recebidos.count()).toBe(0)
    expect((await celular.chave.get(1))?.usadaEm).toBeTruthy()
  })

  test('já sai ligado à fatura do cartão que pagou', async () => {
    const [agua, sol] = ['Fatura do Água', 'Fatura do Sol'].map((nome) =>
      conta({ nome, tipo: 'fatura', dia: 7, desde: '2020-01' }),
    )
    for (const dados of [agua, sol]) {
      await mudar(celular, { tabela: 'contas', acao: 'gravar', dados: dados as Conta })
    }
    const chave = await criarChave()
    await enviar(chave, `${COMPRA} no cartão Agua Visa Gold`)
    await enviar(chave, 'R$ 5,00 em Estacionamento')
    await sincronizar(nuvem, celular)
    await sincronizar(nuvem, celular)

    const { gastos } = await nuvem.sincronizar([])
    expect(gastos).toHaveLength(2)
    expect(gastos).toContainEqual(
      expect.objectContaining({ loja: 'Padaria Aurora', fatura: { conta: agua?.id, mes: null } }),
    )
    expect(gastos).toContainEqual(expect.objectContaining({ loja: 'Estacionamento', fatura: null }))
  })

  test('dois aparelhos ao mesmo tempo anotam um gasto só', async () => {
    const computador = new Banco(`computador-${pessoa}`)
    await enviar(await criarChave(), COMPRA)
    await sincronizar(nuvem, celular)
    await sincronizar(nuvem, computador)
    await sincronizar(nuvem, celular)
    await sincronizar(nuvem, computador)
    expect((await nuvem.sincronizar([])).gastos).toHaveLength(1)
  })

  test('o que não dá para ler espera a conferência', async () => {
    await enviar(await criarChave(), '  Compra em análise \n')
    await sincronizar(nuvem, celular)
    expect(await celular.recebidos.toArray()).toEqual([
      expect.objectContaining({ texto: 'Compra em análise' }),
    ])
    expect(await celular.gastos.count()).toBe(0)
    expect(await celular.pendencias.count()).toBe(0)
  })
})

test.each([null, ' \n '])('um aviso sem texto (%j) também espera a conferência', async (vazio) => {
  await enviar(await criarChave(), vazio)
  await sincronizar(nuvem, celular)
  expect((await celular.recebidos.toArray())[0]?.texto).toBe('Aviso sem texto')
})

describe('envio repetido', () => {
  test('o mesmo texto em seguida entra uma vez', async () => {
    const chave = await criarChave()
    await enviar(chave, COMPRA)
    await enviar(chave, COMPRA)
    expect(await recebidos()).toHaveLength(1)
  })

  test('duas compras iguais, com minutos entre elas, são duas', async () => {
    const chave = await criarChave()
    await enviar(chave, COMPRA)
    await passar(2)
    await enviar(chave, COMPRA)
    expect(await recebidos()).toHaveLength(2)
  })

  test('compras diferentes no mesmo minuto entram todas', async () => {
    const chave = await criarChave()
    await enviar(chave, COMPRA)
    await enviar(chave, 'R$ 5,00 em Estacionamento')
    expect(await recebidos()).toHaveLength(2)
  })
})

describe('segurança da chave', () => {
  test('só vale a chave certa, e a trocada para de valer', async () => {
    const antiga = await criarChave()
    const nova = await criarChave()
    expect(nova).toMatch(/^[0-9a-f]{64}$/)
    for (const errada of [antiga, '', 'x']) {
      await expect(enviar(errada, COMPRA)).rejects.toThrow('Chave inválida')
    }
    await enviar(nova, COMPRA)
    expect(await recebidos()).toHaveLength(1)
  })

  test('a compra vai só para quem é dono da chave', async () => {
    const outra = await criarPessoa(pg)
    await enviar(await criarChave(outra), COMPRA)
    expect(await recebidos()).toEqual([])
    expect((await nuvemDe(pg, outra).sincronizar([])).recebidos).toHaveLength(1)
  })

  test('sem entrar na conta, não cria chave nem lê nada', async () => {
    await enviar(await criarChave(), COMPRA)
    for (const sql of [
      'select public.criar_chave()',
      'select * from public.chaves',
      'select * from public.recebidos',
      `insert into public.recebidos (dono, texto) values ('${pessoa}', 'x')`,
    ]) {
      await expect(como(pg, null, sql)).rejects.toThrow('permission denied')
    }
  })

  test('uma pessoa não vê nem apaga o que é de outra', async () => {
    await enviar(await criarChave(), COMPRA)
    const intrusa = await criarPessoa(pg)
    await como(pg, intrusa, 'delete from public.recebidos')
    expect(await como(pg, intrusa, 'select * from public.recebidos')).toEqual([])
    expect(await como(pg, intrusa, 'select dono from public.chaves')).toEqual([])
    expect(await recebidos()).toHaveLength(1)
    // Nem a própria pessoa lê o resumo da chave, ou altera a chave por fora.
    for (const sql of ['select resumo from public.chaves', 'delete from public.chaves']) {
      await expect(como(pg, pessoa, sql)).rejects.toThrow('permission denied')
    }
  })

  test('texto enorme ou em excesso não passa do limite', async () => {
    const chave = await criarChave()
    await enviar(chave, 'x'.repeat(5000))
    expect((await recebidos())[0]?.texto).toHaveLength(500)

    await pg.query(
      `insert into public.recebidos (dono, texto) select $1, 'x' from generate_series(1, 199)`,
      [pessoa],
    )
    await expect(enviar(chave, COMPRA)).rejects.toThrow('demais')
  })
})
