import type { Centavos, Data } from '../dominio/tipos.ts'

/** O arquivo não pôde ser lido. A mensagem já explica o que fazer. */
export class ArquivoInvalido extends Error {}

export const naoReconhecido = () =>
  new ArquivoInvalido(
    'Não reconheci esta fatura. Use o Excel, o CSV ou o PDF baixado no app do cartão.',
  )

/** Um pagamento da fatura não é gasto. Já uma conta paga no crédito vem positiva. */
export const ehPagamento = (descricao: string, valor: Centavos) =>
  valor < 0 && /^pagamento/i.test(descricao)

/** "1.234,56" em centavos. O sinal pode ser o hífen ou o sinal de menos. */
export function lerReais(texto: string): Centavos {
  const centavos = Number(texto.replace(/\D/g, ''))
  return /[-−]/.test(texto) ? -centavos : centavos
}

/** Um dia sem ano: é o mais recente que não passa do vencimento. */
export function comAno(dia: string, mes: string, vencimento: Data): Data {
  const ano = Number(vencimento.slice(0, 4))
  const data = `${ano}-${mes}-${dia}`
  return data <= vencimento ? data : `${ano - 1}-${mes}-${dia}`
}
