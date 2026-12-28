import { acharFatura, faturasEm } from './cartoes.ts'
import { type Aprendidas, categorizar } from './categorias.ts'
import { diaDeHoje } from './datas.ts'
import { lerValor, MAXIMO } from './dinheiro.ts'
import { emTitulo } from './nomes.ts'
import type { Centavos, Conta, Data, Gasto, Recebido } from './tipos.ts'

const VALOR = String.raw`R\$ ?([\d.]*\d,\d{2})`

/** Só entra sozinho o que tem um destes formatos. O resto a pessoa confere. */
const FORMATOS = [
  // Carteira do iPhone, como o atalho monta: "R$ 23,45 em Padaria no cartão Azul Visa".
  new RegExp(`^${VALOR} em (?!no cartão)(.+?)(?: no cartão(?: (.+))?)?$`),
  // Aviso do banco: "Compra aprovada de R$ 23,45 em PADARIA no dia 10/01 às 12:30 no seu
  // cartão Azul."
  new RegExp(
    String.raw`\bcompra (?:foi )?aprovada de ${VALOR} em (.+?) no dia \d(?:.*?\bno seu cartão ([^.]+))?`,
    'i',
  ),
]

/** "em 3x" no lugar da loja: o valor é o total, e não a parcela do mês. */
const PARCELADA = /^\d+ ?(x|vezes|parcelas)\b/i

export interface Compra {
  data: Data
  loja: string
  valor: Centavos
  /** O nome do cartão. Um atalho antigo não manda. */
  cartao: string | null
}

/** O texto vem de fora do app, e um valor absurdo travaria o envio. */
const lerQuantia = (texto = ''): Centavos | null => {
  const valor = lerValor(texto)
  return valor && valor <= MAXIMO ? valor : null
}

const juntar = (texto: string) => texto.replace(/\s+/g, ' ').trim()

/** A compra que o texto descreve, ou null quando não dá para ter certeza. */
export function lerCompra({ texto, recebidoEm }: Recebido): Compra | null {
  const limpo = juntar(texto)
  for (const formato of FORMATOS) {
    const [, quantia, loja = '', cartao = null] = formato.exec(limpo) ?? []
    const valor = lerQuantia(quantia)
    if (valor && !PARCELADA.test(loja)) {
      return { data: diaDe(recebidoEm), loja: arrumar(loja), valor, cartao }
    }
  }
  return null
}

/** O gasto que o texto vira, com o mesmo id: anotar duas vezes dá um gasto só. */
export function gastoDoRecebido(
  recebido: Recebido,
  aprendidas: Aprendidas,
  contas: Conta[],
): Gasto | null {
  const compra = lerCompra(recebido)
  if (!compra) return null
  const { cartao, ...resto } = compra
  const fatura = acharFatura(cartao, faturasEm(contas, compra.data))
  return {
    ...resto,
    id: recebido.id,
    categoria: categorizar(compra.loja, aprendidas),
    origem: 'automacao',
    meio: 'cartao',
    parcela: null,
    fatura: fatura && { conta: fatura.id, mes: null },
    divisao: null,
  }
}

const arrumar = (loja: string) =>
  (loja === loja.toUpperCase() ? emTitulo(loja) : loja).slice(0, 80).trim()

/** O dia em que o texto chegou, no fuso do aparelho. */
export const diaDe = (recebidoEm: string): Data => diaDeHoje(new Date(recebidoEm))

/** O texto sem as palavras do atalho que ficaram soltas. Vazio se ele não trouxe mais nada. */
export const resumirTexto = (texto: string): string =>
  juntar(texto)
    .replace(/(^| )no cartão$/, '')
    .replace(/^em(?= |$)/, '')
    .replace(/ em$/, '')
    .trim()

/** O primeiro valor em reais do texto, para a pessoa não ter que digitar. */
export function acharValor(texto: string): Centavos | null {
  return lerQuantia(new RegExp(VALOR).exec(juntar(texto))?.[1])
}
