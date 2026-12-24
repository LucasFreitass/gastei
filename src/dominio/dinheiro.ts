import type { Centavos } from './tipos.ts'

const formato = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatar(valor: Centavos): string {
  return formato.format(valor / 100)
}

/**
 * Lê um valor escrito à mão, por um banco ou pelo iPhone: "1.234,56", "R$ 12",
 * "227.96". Devolve null quando não dá para ter certeza do valor.
 */
export function lerValor(texto: string): Centavos | null {
  const limpo = texto.replace(/R\$|\s/g, '')
  const partes = /^(-?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(limpo)
  // Sem vírgula, um ponto seguido de um ou dois dígitos separa os centavos.
  const comPonto = /^(-?)(\d+)\.(\d{1,2})$/.exec(limpo)
  const achado = partes ?? comPonto
  if (!achado) return null

  const [, sinal, inteiro = '', centavos = ''] = achado
  const valor = Number(inteiro.replaceAll('.', '')) * 100 + Number(centavos.padEnd(2, '0'))
  return sinal ? -valor : valor
}
