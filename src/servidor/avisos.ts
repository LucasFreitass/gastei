import type { Estado } from '../dados/sincronizar.ts'
import { avisoDeLimite, avisoDeVencimento, type Mensagem } from '../dominio/avisos.ts'
import { aprender } from '../dominio/categorias.ts'
import { gastoDoRecebido } from '../dominio/compra.ts'
import { type Data, SEM_AJUSTES } from '../dominio/tipos.ts'
import { type Aparelho, autorizar, cifrar, criarIdentidade, type Identidade } from './cifra.ts'

export interface Ambiente {
  /** Endereço do projeto no Supabase. */
  url: string
  chavePublica: string
  chaveSecreta: string
  buscar?: typeof fetch
  agora?: () => Date
}

interface Pessoa {
  dono: string
  aparelhos: Aparelho[]
  estado: Estado
}

/** O servidor roda em UTC, e "hoje" é o dia de quem recebe o aviso. */
const formato = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' })
const diaNoBrasil = (momento: Date | string): Data => formato.format(new Date(momento))

/** Um aviso não entregue em doze horas já perdeu a utilidade. */
const VALIDADE = String(12 * 3600)

const TESTE: Mensagem = {
  titulo: 'Os avisos estão ligados',
  texto: 'Você vai saber antes de uma conta vencer ou de o limite acabar.',
  abrir: '/#/',
}

const responder = (status: number, dados?: unknown) =>
  new Response(dados === undefined ? null : JSON.stringify(dados), {
    status,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      'Content-Type': 'application/json',
    },
  })

/**
 * Decide o que avisar, com as mesmas regras das telas, e entrega.
 *
 * O banco chama todo dia de manhã e a cada compra da automação, e prova que é
 * ele com o gatilho. O app chama com o login da pessoa, para pegar a chave
 * pública e para enviar um teste.
 */
export function criarServico({
  url,
  chavePublica,
  chaveSecreta,
  buscar = fetch,
  agora = () => new Date(),
}: Ambiente): (pedido: Request) => Promise<Response> {
  async function chamar<T>(funcao: string, dados: object = {}): Promise<T> {
    const resposta = await buscar(`${url}/rest/v1/rpc/${funcao}`, {
      method: 'POST',
      headers: { apikey: chaveSecreta, 'Content-Type': 'application/json' },
      body: JSON.stringify(dados),
    })
    const texto = await resposta.text()
    if (!resposta.ok) throw new Error(`${funcao} respondeu ${resposta.status}: ${texto}`)
    return JSON.parse(texto || 'null')
  }

  async function identificar(login: string | null): Promise<string | null> {
    if (!login) return null
    const resposta = await buscar(`${url}/auth/v1/user`, {
      headers: { apikey: chavePublica, Authorization: login },
    })
    return resposta.ok ? (await resposta.json()).id : null
  }

  /** As chaves nascem no primeiro uso. Ninguém precisa criar nem copiar. */
  async function lerIdentidade(): Promise<Identidade> {
    const guardada = await chamar<Identidade | null>('servico_dos_avisos')
    if (guardada) return guardada
    const nova = { ...(await criarIdentidade()), endereco: `${url}/functions/v1/avisos` }
    return chamar('servico_dos_avisos', { p_novo: nova })
  }

  async function entregar(mensagem: Mensagem, aparelho: Aparelho, identidade: Identidade) {
    try {
      const resposta = await buscar(aparelho.endereco, {
        method: 'POST',
        headers: {
          Authorization: await autorizar(aparelho.endereco, identidade, url, agora()),
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          TTL: VALIDADE,
          Urgency: 'high',
        },
        body: await cifrar(JSON.stringify(mensagem), aparelho),
      })
      if (resposta.ok) return true
      console.error(`A entrega respondeu ${resposta.status}: ${await resposta.text()}`)
      // O app saiu do aparelho ou os avisos foram bloqueados.
      if (resposta.status === 404 || resposta.status === 410) {
        await chamar('esquecer_aparelho', { p_endereco: aparelho.endereco })
      }
    } catch (erro) {
      console.error('A entrega falhou', erro)
    }
    return false
  }

  async function avisar(
    { dono, aparelhos, estado }: Pessoa,
    chegouCompra: boolean,
    eu: Identidade,
  ) {
    const hoje = diaNoBrasil(agora())
    const aprendidas = aprender(estado.gastos)
    // A compra que acabou de chegar ainda não virou gasto, porque o app não abriu.
    const recebidos = estado.recebidos.flatMap((recebido) => {
      const gasto = gastoDoRecebido(recebido, aprendidas, estado.contas)
      return gasto ? [{ ...gasto, data: diaNoBrasil(recebido.recebidoEm) }] : []
    })
    const dados = {
      ...estado,
      gastos: [...estado.gastos, ...recebidos],
      ajustes: estado.ajustes ?? SEM_AJUSTES,
    }

    // Uma compra de madrugada não pode adiantar o lembrete da manhã.
    const vencimento = chegouCompra ? null : avisoDeVencimento(dados, hoje)
    for (const aviso of [vencimento, avisoDeLimite(dados, hoje)]) {
      if (!aviso) continue
      const { chaves, ...mensagem } = aviso
      const novas = await chamar<string[]>('reservar_avisos', { p_dono: dono, p_chaves: chaves })
      if (novas.length === 0) continue
      const entregues = await Promise.all(
        aparelhos.map((aparelho) => entregar(mensagem, aparelho, eu)),
      )
      if (!entregues.includes(true)) {
        await chamar('liberar_avisos', { p_dono: dono, p_chaves: novas })
      }
    }
  }

  async function atenderBanco(pedido: Request, gatilho: string): Promise<Response> {
    const servico = await chamar<(Identidade & { gatilho: string }) | null>('servico_dos_avisos')
    if (servico?.gatilho !== gatilho) return responder(403)
    const { dono = null } = await pedido.json()
    const pessoas = await chamar<Pessoa[]>('quem_avisar', { p_dono: dono })
    const resultados = await Promise.allSettled(
      pessoas.map((pessoa) => avisar(pessoa, dono !== null, servico)),
    )
    const falhas = resultados.filter(({ status }) => status === 'rejected')
    for (const falha of falhas) console.error('O aviso falhou', falha)
    return responder(falhas.length > 0 ? 500 : 200)
  }

  async function atenderApp(pedido: Request): Promise<Response> {
    const dono = await identificar(pedido.headers.get('Authorization'))
    if (!dono) return responder(401)
    const { acao, endereco } = await pedido.json()
    const identidade = await lerIdentidade()
    if (acao === 'chave') return responder(200, identidade.publica)
    if (acao !== 'testar') return responder(400)

    const [pessoa] = await chamar<Pessoa[]>('quem_avisar', { p_dono: dono })
    const aparelho = pessoa?.aparelhos.find((a) => a.endereco === endereco)
    return responder(200, Boolean(aparelho && (await entregar(TESTE, aparelho, identidade))))
  }

  return async (pedido) => {
    if (pedido.method === 'OPTIONS') return responder(204)
    if (pedido.method !== 'POST') return responder(405)
    try {
      const gatilho = pedido.headers.get('x-gatilho')
      return await (gatilho ? atenderBanco(pedido, gatilho) : atenderApp(pedido))
    } catch (erro) {
      console.error(erro)
      return responder(500)
    }
  }
}
