/**
 * Responde como o Supabase nas poucas chamadas que o app faz, com um Postgres
 * de verdade por trás. Assim, os testes usam o mesmo SQL da publicação.
 */
import { createHash } from 'node:crypto'
import { createServer, type IncomingMessage } from 'node:http'
import { como, criarPessoa, criarPostgres } from '../tests/postgres.ts'

const PORTA = 4191
const SENHA = 'senha-de-teste'
const TRINTA_DIAS = 30 * 24 * 3600

const pg = await criarPostgres()
const pessoas = new Map<string, Promise<string>>()

function idDe(email: string): Promise<string> {
  const hex = createHash('sha256').update(email).digest('hex')
  const id = hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5')
  const existente = pessoas.get(id) ?? criarPessoa(pg, id)
  pessoas.set(id, existente)
  return existente
}

const base64 = (dados: object) => Buffer.from(JSON.stringify(dados)).toString('base64url')

function sessao(id: string, email: string) {
  const expira = Math.floor(Date.now() / 1000) + TRINTA_DIAS
  return {
    access_token: `${base64({ alg: 'HS256', typ: 'JWT' })}.${base64({ sub: id, exp: expira })}.x`,
    refresh_token: `${id}|${email}`,
    token_type: 'bearer',
    expires_in: TRINTA_DIAS,
    expires_at: expira,
    user: { id, email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
  }
}

async function lerCorpo(pedido: IncomingMessage) {
  let texto = ''
  for await (const parte of pedido) texto += parte
  return texto ? JSON.parse(texto) : {}
}

function pessoaDe(pedido: IncomingMessage): string | null {
  const [, dados] = (pedido.headers.authorization ?? '').split('.')
  return dados ? (JSON.parse(Buffer.from(dados, 'base64url').toString()).sub ?? null) : null
}

createServer(async (pedido, resposta) => {
  const responder = (status: number, dados?: unknown) => {
    resposta.writeHead(status, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*, authorization',
      'Content-Type': 'application/json',
    })
    resposta.end(dados === undefined ? undefined : JSON.stringify(dados))
  }
  try {
    const { pathname, searchParams } = new URL(pedido.url ?? '/', 'http://localhost')
    if (pedido.method === 'OPTIONS') return responder(200)
    const corpo = await lerCorpo(pedido)

    if (pathname === '/auth/v1/token') {
      if (searchParams.get('grant_type') === 'refresh_token') {
        const [id = '', email = ''] = corpo.refresh_token.split('|')
        return responder(200, sessao(id, email))
      }
      if (corpo.password !== SENHA) {
        return responder(400, { error_code: 'invalid_credentials', msg: 'Invalid credentials' })
      }
      return responder(200, sessao(await idDe(corpo.email), corpo.email))
    }
    if (pathname === '/auth/v1/logout') return responder(204)
    if (pathname === '/rest/v1/rpc/sincronizar') {
      const sql = 'select public.sincronizar($1) r'
      const valores = [JSON.stringify(corpo.p_mudancas)]
      const [linha] = await como<{ r: unknown }>(pg, pessoaDe(pedido), sql, valores)
      return responder(200, linha?.r)
    }
    responder(404, {})
  } catch (erro) {
    responder(500, { message: String(erro) })
  }
}).listen(PORTA)
