import { createClient } from '@supabase/supabase-js'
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

export const nuvem: Nuvem = {
  async sincronizar(mudancas) {
    const { data: conta } = await exigirCliente().auth.getSession()
    if (!conta.session) throw navigator.onLine ? semConta() : semRede()

    const pedido = exigirCliente().rpc('sincronizar', { p_mudancas: mudancas })
    const { data, error, status } = await pedido
    if (!error) return data as Estado
    if (status === 0) throw semRede()
    throw status === 401 ? semConta() : semResposta()
  },
}
