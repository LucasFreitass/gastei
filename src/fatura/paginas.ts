import { somar } from '../dominio/dinheiro.ts'
import type { Data, Fatura, LinhaDaFatura } from '../dominio/tipos.ts'
import { comAno, ehPagamento, lerReais, naoReconhecido } from './arquivo.ts'
import { limparLoja } from './lojas.ts'
import { separarParcela } from './parcela.ts'

/** Um pedaço de texto do PDF e onde ele está. O y cresce para cima. */
export interface Texto {
  texto: string
  x: number
  y: number
  largura: number
}

/** Textos com quase a mesma altura estão na mesma linha. */
const MESMA_LINHA = 3

/** Remonta as linhas, de cima para baixo e da esquerda para a direita. */
function emLinhas(textos: Texto[]): string[] {
  const linhas: { y: number; textos: Texto[] }[] = []
  for (const texto of textos.toSorted((a, b) => b.y - a.y)) {
    const atual = linhas.at(-1)
    if (atual && atual.y - texto.y <= MESMA_LINHA) atual.textos.push(texto)
    else linhas.push({ y: texto.y, textos: [texto] })
  }
  return linhas.map(({ textos }) =>
    textos
      .sort((a, b) => a.x - b.x)
      .map(({ texto }) => texto.trim())
      .join(' '),
  )
}

/**
 * As linhas de cada coluna de compras. A coluna vai da palavra "DATA" até o fim
 * de "VALOR EM R$", e o que está fora dela é outro assunto na mesma altura.
 */
function emColunas(pagina: Texto[]): string[] {
  const colunas = new Map<number, number>()
  for (const { x, y, largura, texto } of pagina) {
    if (texto.trim() !== 'VALOR EM R$') continue
    const esquerda = pagina
      .filter((t) => t.texto.trim() === 'DATA' && Math.abs(t.y - y) <= MESMA_LINHA && t.x < x)
      .map((t) => t.x)
      .sort((a, b) => b - a)[0]
    if (esquerda !== undefined) colunas.set(Math.round(esquerda), x + largura)
  }
  return [...colunas]
    .sort(([a], [b]) => a - b)
    .flatMap(([esquerda, direita]) =>
      emLinhas(pagina.filter(({ x }) => x >= esquerda - 2 && x <= direita)),
    )
}

const REAIS = String.raw`[-−]?\s?(?:R\$ ?)?[\d.]*\d,\d{2}`

const achar = (texto: string, padrao: string) => new RegExp(padrao).exec(texto)?.[1]

const diferencaDe = (linhas: LinhaDaFatura[], compras: string | undefined) =>
  compras === undefined ? null : somar(linhas) - lerReais(compras)

/** Duas colunas de compras por página, cada uma com a loja e, embaixo, a cidade. */
function lerEmDuasColunas(paginas: Texto[][], texto: string): Fatura {
  const [dia, mes, ano] =
    achar(texto, String.raw`Vencimento: (\d{2}/\d{2}/\d{4})`)?.split('/') ?? []
  const total = achar(texto, `Total desta fatura (${REAIS})`)
  if (!dia || !total) throw naoReconhecido()
  const vencimento: Data = `${ano}-${mes}-${dia}`

  const linhas: LinhaDaFatura[] = []
  let lendo = false
  const todas = paginas.flatMap(emColunas)
  for (const [i, linha] of todas.entries()) {
    // As parcelas das próximas faturas vêm na mesma tabela, mas não são desta.
    if (/^Lançamentos:/.test(linha)) lendo = true
    else if (/^(Compras parceladas|Pagamentos efetuados)/.test(linha)) lendo = false
    const compra = new RegExp(String.raw`^(\d{2})/(\d{2}) (.+) (${REAIS})$`).exec(linha)
    if (!lendo || !compra) continue

    const [, diaDaCompra = '', mesDaCompra = '', titulo = '', valor = ''] = compra
    const { loja, parcela } = separarParcela(titulo)
    const cidade = /^[a-zà-ú]+ (.+)$/.exec(todas[i + 1] ?? '')?.[1]
    linhas.push({
      data: comAno(diaDaCompra, mesDaCompra, vencimento),
      loja: limparLoja(loja, cidade),
      valor: lerReais(valor),
      parcela,
    })
  }
  return {
    vencimento,
    total: lerReais(total),
    linhas,
    fechada: true,
    diferenca: diferencaDe(linhas, achar(texto, `Total dos lançamentos atuais (${REAIS})`)),
  }
}

const MESES = 'JAN FEV MAR ABR MAI JUN JUL AGO SET OUT NOV DEZ'.split(' ')
const numeroDoMes = (nome: string) => String(MESES.indexOf(nome) + 1).padStart(2, '0')

/** Uma lista só, com o dia por extenso: "05 NOV •••• 1234 Loja R$ 12,34". */
function lerEmLista(linhasDoPdf: string[], texto: string): Fatura {
  const vence = /Data de vencimento: (\d{2}) ([A-Z]{3}) (\d{4})/.exec(texto)
  const total = achar(texto, String.raw`no valor de\s+(${REAIS})`)
  if (!vence || !total) throw naoReconhecido()
  const vencimento: Data = `${vence[3]}-${numeroDoMes(vence[2] ?? '')}-${vence[1]}`

  const padrao = new RegExp(
    String.raw`^(\d{2}) (${MESES.join('|')}) (?:•+ ?\d{4} )?(.+?) (${REAIS})$`,
  )
  const linhas = linhasDoPdf.flatMap((linha): LinhaDaFatura[] => {
    const [, dia = '', mes = '', titulo = '', quantia = ''] = padrao.exec(linha) ?? []
    const valor = lerReais(quantia)
    if (!valor || ehPagamento(titulo, valor)) return []
    return [{ data: comAno(dia, numeroDoMes(mes), vencimento), valor, ...separarParcela(titulo) }]
  })
  return {
    vencimento,
    total: lerReais(total),
    linhas,
    fechada: true,
    diferenca: diferencaDe(linhas, achar(texto, `Total de compras[^\\n]* (${REAIS})`)),
  }
}

/** A fatura fechada em PDF, em um dos dois formatos conhecidos. */
export function lerPaginas(paginas: Texto[][]): Fatura {
  const linhas = paginas.flatMap(emLinhas)
  const texto = linhas.join('\n')
  if (texto.includes('ESTABELECIMENTO')) return lerEmDuasColunas(paginas, texto)
  if (texto.includes('TRANSAÇÕES')) return lerEmLista(linhas, texto)
  throw naoReconhecido()
}
