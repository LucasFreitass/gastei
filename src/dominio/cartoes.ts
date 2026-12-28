import { mesDe } from './datas.ts'
import { palavrasProprias } from './nomes.ts'
import type { Conta, Data } from './tipos.ts'

/** As faturas que ainda existiam em uma data, por nome. */
export const faturasEm = (contas: Conta[], data: Data): Conta[] =>
  contas
    .filter(({ tipo, ate }) => tipo === 'fatura' && (ate === null || mesDe(data) <= ate))
    .sort((a, b) => a.nome.localeCompare(b.nome))

/**
 * A fatura de um cartão, pelo nome que o iPhone ou o banco dá a ele: "Azul Visa"
 * é da "Fatura do Azul". Na dúvida, nenhuma: a pessoa escolhe.
 */
export function acharFatura(cartao: string | null, faturas: Conta[]): Conta | null {
  const doCartao = new Set(palavrasProprias(cartao ?? ''))
  const iguais = ({ nome }: Conta) =>
    palavrasProprias(nome).filter((palavra) => doCartao.has(palavra)).length
  const melhor = Math.max(0, ...faturas.map(iguais))
  if (melhor > 0) return unica(faturas.filter((fatura) => iguais(fatura) === melhor))

  // Com uma fatura só, falta apenas o nome do cartão não dizer que ele é outro.
  const fatura = unica(faturas)
  return fatura && (doCartao.size === 0 || palavrasProprias(fatura.nome).length === 0)
    ? fatura
    : null
}

const unica = (faturas: Conta[]): Conta | null => (faturas.length === 1 && faturas[0]) || null
