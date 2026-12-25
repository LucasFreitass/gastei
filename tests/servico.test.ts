import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Mudanca } from '../src/dados/banco.ts'
import type { Mensagem } from '../src/dominio/avisos.ts'
import { SEM_AJUSTES } from '../src/dominio/tipos.ts'
import { criarServico } from '../src/servidor/avisos.ts'
import { criarAparelho } from './aparelho.ts'
import { conta, gasto } from './fabrica.ts'
import { como, comoServico, criarPessoa, criarPostgres, nuvemDe } from './postgres.ts'

const URL_DO_PROJETO = 'https://projeto.supabase.co'
const AS_NOVE = '2027-02-10T12:00:00Z'

let pg: PGlite
let pessoa: string
let celular: ReturnType<typeof criarAparelho>
let agora: Date
/** O que o serviço de entrega responde. */
let entrega: number | 'sem rede'
let entregues: { endereco: string; corpo: Uint8Array }[]

/** A internet da função: o banco, o login e o serviço de entrega. */
const buscar = (async (endereco: string, pedido: RequestInit) => {
  const cabecalhos = new Headers(pedido.headers)
  if (endereco === `${URL_DO_PROJETO}/auth/v1/user`) {
    const [, id] = /^Bearer login de (.+)$/.exec(cabecalhos.get('Authorization') ?? '') ?? []
    return id ? Response.json({ id }) : new Response(null, { status: 401 })
  }
  if (endereco.startsWith(URL_DO_PROJETO)) {
    expect(cabecalhos.get('apikey')).toBe('secreta')
    const dados = Object.entries(JSON.parse(String(pedido.body)))
    const nomes = dados.map(([nome], i) => `${nome} => $${i + 1}`)
    const funcao = endereco.split('/').at(-1)
    const sql = `select to_jsonb(public.${funcao}(${nomes})) r`
    const [linha] = await comoServico<{ r: unknown }>(
      pg,
      sql,
      dados.map(([, valor]) => valor),
    )
    // Como o Supabase: uma função sem retorno responde com o corpo vazio.
    return linha?.r ? Response.json(linha.r) : new Response(null, { status: 204 })
  }
  if (entrega === 'sem rede') throw new TypeError('fetch failed')
  if (entrega === 201) entregues.push({ endereco, corpo: pedido.body as Uint8Array })
  return new Response(null, { status: entrega })
}) as typeof fetch

const servico = criarServico({
  url: URL_DO_PROJETO,
  chavePublica: 'publica',
  chaveSecreta: 'secreta',
  buscar,
  agora: () => agora,
})

const pedir = (corpo: object, cabecalhos: Record<string, string> = {}) =>
  servico(
    new Request(`${URL_DO_PROJETO}/functions/v1/avisos`, {
      method: 'POST',
      headers: cabecalhos,
      body: JSON.stringify(corpo),
    }),
  )

const pedirComo = async (dono: string, corpo: object) =>
  (await pedir(corpo, { Authorization: `Bearer login de ${dono}` })).json()

const ligar = (dono: string, { endereco, p256dh, auth }: ReturnType<typeof criarAparelho>) =>
  como(pg, dono, 'select public.guardar_aparelho($1, $2, $3)', [endereco, p256dh, auth])

/** Entrega à função o que o banco pediu, como a extensão pg_net faz. */
async function atenderBanco(): Promise<number[]> {
  const { rows } = await pg.query<{ url: string; body: object; headers: Record<string, string> }>(
    'delete from net.pedidos returning *',
  )
  return Promise.all(
    rows.map(async ({ url, body, headers }) => {
      expect(url).toBe(`${URL_DO_PROJETO}/functions/v1/avisos`)
      return (await pedir(body, headers)).status
    }),
  )
}

async function chegarAs(hora: string) {
  agora = new Date(hora)
  await pg.query('select public.chamar_avisos()')
  await atenderBanco()
}

async function comprar(texto: string, quando = agora) {
  const [linha] = await como<{ r: string }>(pg, pessoa, 'select public.criar_chave() r')
  await como(pg, null, 'select public.anotar($1, $2)', [linha?.r, texto])
  await pg.query('update public.recebidos set recebido_em = $1 where dono = $2', [quando, pessoa])
  await atenderBanco()
}

const gravar = (...mudancas: Mudanca[]) => nuvemDe(pg, pessoa).sincronizar(mudancas)
const mudarAjustes = (dados = {}) =>
  gravar({ tabela: 'ajustes', acao: 'gravar', dados: { ...SEM_AJUSTES, ...dados } })
const aluguel = () => conta({ nome: 'Aluguel', dia: 10, valor: 135000 })

const lidos = (aparelho = celular): Mensagem[] =>
  entregues
    .filter(({ endereco }) => endereco === aparelho.endereco)
    .map(({ corpo }) => JSON.parse(aparelho.ler(corpo)))
const titulos = (aparelho = celular) => lidos(aparelho).map(({ titulo }) => titulo)

beforeAll(async () => {
  pg = await criarPostgres()
})
afterAll(() => pg.close())
beforeEach(async () => {
  await pg.exec('delete from public.aparelhos')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  entregues = []
  entrega = 201
  agora = new Date(AS_NOVE)
  pessoa = await criarPessoa(pg)
  celular = criarAparelho()
  await pedirComo(pessoa, { acao: 'chave' })
  await ligar(pessoa, celular)
})

describe('avisos do dia', () => {
  test('o banco agenda para as 9h de Brasília, com uma repetição', async () => {
    const { rows } = await pg.query('select quando, comando from cron.tarefas')
    expect(rows).toEqual([{ quando: '0,30 12 * * *', comando: 'select public.chamar_avisos()' }])
  })

  test('a repetição e o segundo aparelho não duplicam o aviso', async () => {
    const tablet = criarAparelho()
    await ligar(pessoa, tablet)
    await gravar({ tabela: 'contas', acao: 'gravar', dados: aluguel() })
    await chegarAs(AS_NOVE)
    await chegarAs('2027-02-10T12:30:00Z')
    expect(titulos()).toEqual(['Aluguel vence hoje'])
    expect(titulos(tablet)).toEqual(['Aluguel vence hoje'])
    expect(lidos()[0]?.texto).toMatch(/1\.350,00$/)
  })

  test('se nada foi entregue, a repetição tenta de novo', async () => {
    await gravar({ tabela: 'contas', acao: 'gravar', dados: aluguel() })
    for (const falha of ['sem rede', 503] as const) {
      entrega = falha
      await chegarAs(AS_NOVE)
    }
    expect(entregues).toEqual([])
    entrega = 201
    await chegarAs('2027-02-10T12:30:00Z')
    expect(titulos()).toEqual(['Aluguel vence hoje'])
  })

  test('cada pessoa recebe só o que é dela', async () => {
    const outra = await criarPessoa(pg)
    const daOutra = criarAparelho()
    await ligar(outra, daOutra)
    await gravar({ tabela: 'contas', acao: 'gravar', dados: aluguel() })
    await nuvemDe(pg, outra).sincronizar([
      { tabela: 'contas', acao: 'gravar', dados: conta({ nome: 'Escola', dia: 11 }) },
    ])
    await chegarAs(AS_NOVE)
    expect(titulos()).toEqual(['Aluguel vence hoje'])
    expect(titulos(daOutra)).toEqual(['Escola vence amanhã'])
  })

  test('"hoje" é o dia no Brasil, e não no servidor', async () => {
    await gravar({ tabela: 'contas', acao: 'gravar', dados: aluguel() })
    await chegarAs('2027-02-10T02:00:00Z')
    expect(titulos()).toEqual(['Aluguel vence amanhã'])
  })

  test('um aparelho que não existe mais é esquecido', async () => {
    await gravar({ tabela: 'contas', acao: 'gravar', dados: aluguel() })
    entrega = 410
    await chegarAs(AS_NOVE)
    expect((await pg.query('select * from public.aparelhos')).rows).toEqual([])
    // Sem nenhum aparelho, o banco nem chama a função.
    await pg.query('select public.chamar_avisos()')
    expect((await pg.query('select * from net.pedidos')).rows).toEqual([])
  })
})

describe('compra da automação', () => {
  test('avisa na hora em 80% e em 100%, uma vez cada', async () => {
    await mudarAjustes({ limiteDiaADia: 10000 })
    await comprar('R$ 79,00 em Padaria Aurora')
    expect(titulos()).toEqual([])
    await comprar('R$ 5,00 em Banca')
    await comprar('R$ 1,00 em Banca')
    expect(titulos()).toEqual(['Você já usou 84% do limite'])
    await comprar('R$ 20,00 em Mercado Sol')
    await comprar('R$ 30,00 em Mercado Sol')
    await chegarAs(AS_NOVE)
    expect(titulos()).toEqual(['Você já usou 84% do limite', 'Você passou do limite do mês'])
  })

  test('quem passa direto do limite recebe só um aviso', async () => {
    await mudarAjustes({ limiteDiaADia: 10000 })
    await gravar({ tabela: 'gastos', acao: 'gravar', dados: gasto({ data: '2027-02-01' }) })
    await comprar('R$ 150,00 em Loja Sol')
    // Um estorno volta para a faixa de 80%, mas o aviso maior já saiu.
    await gravar({
      tabela: 'gastos',
      acao: 'gravar',
      dados: gasto({ data: '2027-02-10', valor: -7000 }),
    })
    await chegarAs(AS_NOVE)
    expect(titulos()).toEqual(['Você passou do limite do mês'])
  })

  test('uma compra de madrugada não adianta o lembrete das contas', async () => {
    await gravar({ tabela: 'contas', acao: 'gravar', dados: aluguel() })
    agora = new Date('2027-02-10T05:00:00Z')
    await comprar('R$ 10,00 em Banca')
    expect(titulos()).toEqual([])
  })

  test('a compra das 23h do último dia conta no mês certo', async () => {
    await mudarAjustes({ limiteDiaADia: 10000 })
    agora = new Date('2027-03-01T02:00:00Z')
    await comprar('R$ 90,00 em Loja Sol')
    expect(titulos()).toEqual(['Você já usou 90% do limite'])
  })

  test('com o tipo desligado, não avisa', async () => {
    await mudarAjustes({ limiteDiaADia: 10000, avisos: { vencimento: true, limite: false } })
    await comprar('R$ 150,00 em Loja Sol')
    expect(entregues).toEqual([])
  })

  test('um problema nos avisos nunca perde a compra', async () => {
    await pg.exec('alter table net.pedidos rename to quebrada')
    try {
      const [linha] = await como<{ r: string }>(pg, pessoa, 'select public.criar_chave() r')
      await como(pg, null, 'select public.anotar($1, $2)', [linha?.r, 'R$ 10,00 em Banca'])
    } finally {
      await pg.exec('alter table net.quebrada rename to pedidos')
    }
    expect((await gravar()).recebidos).toHaveLength(1)
  })
})

describe('pedidos do app', () => {
  test('a chave pública é sempre a mesma, e o teste chega só no aparelho pedido', async () => {
    const tablet = criarAparelho()
    await ligar(pessoa, tablet)
    const chave = await pedirComo(pessoa, { acao: 'chave' })
    expect(chave).toMatch(/^[\w-]{87}$/)
    expect(await pedirComo(await criarPessoa(pg), { acao: 'chave' })).toBe(chave)

    expect(await pedirComo(pessoa, { acao: 'testar', endereco: celular.endereco })).toBe(true)
    expect(titulos()).toEqual(['Os avisos estão ligados'])
    expect(lidos(tablet)).toEqual([])
    entrega = 410
    expect(await pedirComo(pessoa, { acao: 'testar', endereco: celular.endereco })).toBe(false)
  })

  test('dois primeiros pedidos ao mesmo tempo ficam com a mesma chave', async () => {
    await pg.exec('delete from public.servico_de_avisos')
    const chaves = await Promise.all([1, 2].map(() => pedirComo(pessoa, { acao: 'chave' })))
    expect(new Set(chaves).size).toBe(1)
  })
})

describe('segurança', () => {
  test('sem login ou com o gatilho errado, nada acontece', async () => {
    await gravar({ tabela: 'contas', acao: 'gravar', dados: aluguel() })
    expect((await pedir({ acao: 'chave' })).status).toBe(401)
    expect((await pedir({ acao: 'chave' }, { Authorization: 'Bearer x' })).status).toBe(401)
    expect((await pedir({ dono: null }, { 'x-gatilho': 'errado' })).status).toBe(403)
    expect((await servico(new Request(URL_DO_PROJETO))).status).toBe(405)
    expect(entregues).toEqual([])
  })

  test('uma pessoa não testa, não toma e não apaga o aparelho de outra', async () => {
    const intrusa = await criarPessoa(pg)
    expect(await pedirComo(intrusa, { acao: 'testar', endereco: celular.endereco })).toBe(false)
    await como(pg, intrusa, 'select public.esquecer_aparelho($1)', [celular.endereco])
    expect((await pg.query('select dono from public.aparelhos')).rows).toEqual([{ dono: pessoa }])
    await como(pg, pessoa, 'select public.esquecer_aparelho($1)', [celular.endereco])
    expect((await pg.query('select dono from public.aparelhos')).rows).toEqual([])
  })

  test('as chaves e as funções internas não abrem para ninguém de fora', async () => {
    for (const quem of [null, pessoa]) {
      for (const sql of [
        'select * from public.servico_de_avisos',
        'select * from public.aparelhos',
        'select * from public.avisos_enviados',
        'select public.servico_dos_avisos()',
        'select public.quem_avisar()',
        `select public.reservar_avisos('${pessoa}', '{x}')`,
        `select public.liberar_avisos('${pessoa}', '{x}')`,
        'select public.chamar_avisos()',
      ]) {
        await expect(como(pg, quem, sql)).rejects.toThrow('permission denied')
      }
    }
    await expect(como(pg, null, `select public.estado_de('${pessoa}')`)).rejects.toThrow('denied')
    await expect(como(pg, null, `select public.esquecer_aparelho('x')`)).rejects.toThrow('denied')
    // Quem entrou na conta pode pedir o estado de outra, mas recebe tudo vazio.
    await gravar({ tabela: 'contas', acao: 'gravar', dados: aluguel() })
    const intrusa = await criarPessoa(pg)
    const [linha] = await como<{ r: { contas: [] } }>(
      pg,
      intrusa,
      'select public.estado_de($1) r',
      [pessoa],
    )
    expect(linha?.r.contas).toEqual([])
  })

  test.each([
    'https://exemplo.com/web.push.apple.com/',
    'http://web.push.apple.com/x',
    'https://web.push.apple.com.exemplo.com/x',
    'https://web.push.apple.com@exemplo.com/x',
    'https://fcm.googleapis.com:8080/x',
  ])('o endereço %s é recusado', async (endereco) => {
    await expect(ligar(pessoa, { ...celular, endereco })).rejects.toThrow('check constraint')
  })
})
