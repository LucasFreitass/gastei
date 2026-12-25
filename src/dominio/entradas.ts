import { mesDe } from './datas.ts'
import type { Conta, ContaDoMes, Mes, Parte } from './tipos.ts'

/**
 * O id da conta que uma entrada cria em um mês. É sempre o mesmo, então repetir
 * o toque ou usar dois aparelhos nunca cria duas. O "8" no lugar da versão
 * garante que ele não coincide com um id sorteado, que tem "4".
 */
export const idDaParte = (entrada: string, mes: Mes): string =>
  `${entrada.slice(0, 14)}8${entrada.slice(15, -6)}${mes.replace('-', '')}`

/** A conta a pagar com a parte separada de uma entrada. Vence no fim do mês. */
export function contaDaParte(entrada: ContaDoMes, { nome, porcento }: Parte): Conta | null {
  const valor = Math.round((entrada.valor * porcento) / 100)
  if (valor <= 0) return null
  const mes = mesDe(entrada.vencimento)
  return {
    id: idDaParte(entrada.id, mes),
    nome: `${nome}: ${entrada.nome}`.slice(0, 60),
    tipo: 'fixa',
    valor,
    dia: 31,
    desde: mes,
    ate: mes,
    parcelas: null,
    cor: null,
  }
}
