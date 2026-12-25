import { createClient, FunctionsFetchError } from '@supabase/supabase-js'
import { emDemonstracao } from './atual.ts'
import type { Estado, Nuvem } from './sincronizar.ts'

const endereco = import.meta.env.VITE_SUPABASE_URL as string | undefined
const chave = import.meta.env.VITE_SUPABASE_KEY as string | undefined

const cliente =
  endereco && chave && !emDemonstracao
    ? createClient(endereco, chave, {
        auth: { storageKey: 'gastei-conta', detectSessionInUrl: false },
      })
    : null

export const temNuvem = cliente !== null

/** Falha com um texto pronto para mostrar. */
export class FalhaNaNuvem extends Error {
  readonly tipo: 'rede' | 'conta' | 'servidor'
  constructor(tipo: 'rede' | 'conta' | 'servidor', mensagem: string) {
    super(mensagem)
    this.tipo = tipo
  }
}

const semRede = () => new FalhaNaNuvem('rede', 'Sem internet.')
const semConta = () => new FalhaNaNuvem('conta', 'Entre de novo para enviar o que falta.')
const semResposta = () =>
  new FalhaNaNuvem('servidor', 'O servidor não respondeu. Tente de novo em alguns minutos.')

function exigirCliente() {
  if (!cliente) throw new FalhaNaNuvem('servidor', 'O servidor não está configurado.')
  return cliente
}

export async function entrar(email: string, senha: string): Promise<string> {
  const { data, error } = await exigirCliente().auth.signInWithPassword({ email, password: senha })
  if (data.user) return data.user.id
  if (error?.code === 'invalid_credentials') {
    throw new FalhaNaNuvem('conta', 'E-mail ou senha não conferem.')
  }
  throw error?.status ? semResposta() : semRede()
}

export async function sair(): Promise<void> {
  await cliente?.auth.signOut({ scope: 'local' })
}

/** Para onde o atalho do iPhone envia, com a chave pública do servidor. */
export const envioDoAtalho = { endereco: `${endereco}/rest/v1/rpc/anotar`, apikey: chave ?? '' }

/** Cria a chave da automação. A anterior, se existir, para de valer. */
export const criarChave = () => pedir<string>('criar_chave')

/** A chave pública que o navegador pede para aceitar os avisos deste servidor. */
export const chaveDosAvisos = () => pedirAvisos<string>({ acao: 'chave' })

/** Envia um aviso de teste. Responde se ele foi entregue. */
export const testarAviso = (endereco: string) => pedirAvisos<boolean>({ acao: 'testar', endereco })

export const guardarAparelho = (aparelho: {
  p_endereco: string
  p_p256dh: string
  p_auth: string
}) => pedir<void>('guardar_aparelho', aparelho)

export const esquecerAparelho = (endereco: string) =>
  pedir<void>('esquecer_aparelho', { p_endereco: endereco })

async function exigirConta() {
  const { data } = await exigirCliente().auth.getSession()
  if (!data.session) throw navigator.onLine ? semConta() : semRede()
  return exigirCliente()
}

async function pedir<T>(funcao: string, dados?: object): Promise<T> {
  const { data, error, status } = await (await exigirConta()).rpc(funcao, dados)
  if (!error) return data as T
  if (status === 0) throw semRede()
  throw status === 401 ? semConta() : semResposta()
}

/** A função que envia os avisos. As outras chamadas vão direto para o banco. */
async function pedirAvisos<T>(dados: object): Promise<T> {
  const { data, error } = await (await exigirConta()).functions.invoke('avisos', { body: dados })
  if (!error) return data as T
  throw error instanceof FunctionsFetchError ? semRede() : semResposta()
}

export const nuvem: Nuvem = {
  sincronizar: (mudancas) => pedir<Estado>('sincronizar', { p_mudancas: mudancas }),
}
