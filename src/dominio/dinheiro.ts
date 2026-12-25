import type { Centavos } from './tipos.ts'

const formato = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatar(valor: Centavos): string {
  return formato.format(valor / 100)
}

export const somar = <T extends { valor: Centavos }>(
  itens: T[],
  quanto: (item: T) => Centavos = ({ valor }) => valor,
): Centavos => itens.reduce((soma, item) => soma + quanto(item), 0)

/** Cabe com folga no inteiro do banco de dados. */
export const MAXIMO: Centavos = 999_999_999

/**
 * O valor de um campo em que os números entram pela direita, como no app do
 * banco: 1, 12, 1250 viram 0,01, 0,12, 12,50. Nulo é o campo vazio.
 */
export function lerDigitado(texto: string, antes: Centavos | null): Centavos | null {
  const digitos = texto.replace(/\D/g, '')
  if (!digitos) return null
  // Apagar quando já está em zero esvazia o campo.
  if (antes === 0 && texto.length < formatar(0).length) return null
  const valor = Number(digitos)
  return valor > MAXIMO ? antes : valor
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
