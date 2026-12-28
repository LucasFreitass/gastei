import { strFromU8, unzipSync } from 'fflate'
import { lerValor, somar } from '../dominio/dinheiro.ts'
import type { Data, Fatura, LinhaDaFatura, Parcela } from '../dominio/tipos.ts'
import { ehPagamento, naoReconhecido } from './arquivo.ts'
import { limparLoja } from './lojas.ts'

type Celula = string | number | undefined

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

const decodificar = (xml: string) =>
  xml.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (tudo, hex, decimal, nome) => {
    if (hex) return String.fromCodePoint(Number.parseInt(hex, 16))
    if (decimal) return String.fromCodePoint(Number(decimal))
    return ENTIDADES[nome] ?? tudo
  })

const textoDe = (xml: string) =>
  decodificar([...xml.matchAll(/<t\b[^>]*>([^<]*)<\/t>/g)].map(([, texto]) => texto).join(''))

/** A coluna de uma célula, a partir de zero: "A1" é 0, "AB7" é 27. */
const colunaDe = (celula: string) =>
  [...celula.replace(/\d/g, '')].reduce((soma, letra) => soma * 26 + letra.charCodeAt(0) - 64, 0) -
  1

/** As células da primeira aba. Um .xlsx é um zip com arquivos XML. */
export function lerCelulas(bytes: Uint8Array): Celula[][] {
  const partes = unzipSync(bytes, {
    filter: ({ name }) => /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(name),
  })
  const aba = Object.keys(partes)
    .filter((nome) => nome.includes('sheet'))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))[0]
  if (!aba) throw naoReconhecido()

  const abrir = (nome: string) => (partes[nome] ? strFromU8(partes[nome]) : '')
  const textos = [...abrir('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(
    ([, xml = '']) => textoDe(xml),
  )

  return [...abrir(aba).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map(([, linha = '']) => {
    const celulas: Celula[] = []
    for (const [, atributos = '', dentro = ''] of linha.matchAll(
      /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
    )) {
      const coluna = colunaDe(/\br="([A-Z]+\d+)"/.exec(atributos)?.[1] ?? 'A1')
      const tipo = /\bt="(\w+)"/.exec(atributos)?.[1]
      const valor = /<v>([^<]*)<\/v>/.exec(dentro)?.[1]
      if (tipo === 'inlineStr') celulas[coluna] = textoDe(dentro)
      else if (valor === undefined) continue
      else if (tipo === 's') celulas[coluna] = textos[Number(valor)]
      else celulas[coluna] = tipo === 'str' ? decodificar(valor) : Number(valor)
    }
    return celulas
  })
}

/** O Excel guarda a data como dias desde 30/12/1899. */
function lerData(celula: Celula): Data | null {
  if (typeof celula === 'number') {
    return new Date(Date.UTC(1899, 11, 30 + Math.floor(celula))).toISOString().slice(0, 10)
  }
  const [, dia, mes, ano] = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(celula?.trim() ?? '') ?? []
  return dia ? `${ano}-${mes}-${dia}` : null
}

const lerDinheiro = (celula: Celula) =>
  typeof celula === 'number' ? Math.round(celula * 100) : lerValor(celula ?? '')

function lerParcela(celula: Celula): Parcela | null {
  const achado = /(\d+) de (\d+)/.exec(String(celula ?? ''))
  return achado ? { numero: Number(achado[1]), total: Number(achado[2]) } : null
}

/** A fatura aberta em Excel: um resumo no topo e uma tabela que fecha em "Subtotal". */
export function lerPlanilha(bytes: Uint8Array): Fatura {
  const celulas = lerCelulas(bytes)
  const inicio = celulas.findIndex((linha) => linha.includes('Lançamento'))
  const cabecalho = celulas[inicio]
  const [data, loja, parcela, valor] = ['Data', 'Lançamento', 'Parcelamento', 'Valor'].map(
    (titulo) => cabecalho?.indexOf(titulo) ?? -1,
  ) as [number, number, number, number]
  if (data < 0 || valor < 0) throw naoReconhecido()

  const linhas: LinhaDaFatura[] = []
  let soma = 0
  let subtotal: number | null = null
  for (const linha of celulas.slice(inicio + 1)) {
    const descricao = String(linha[loja] ?? '').trim()
    const centavos = lerDinheiro(linha[valor])
    if (!descricao || centavos === null) continue
    if (/^subtotal/i.test(descricao)) {
      subtotal = centavos
      break
    }
    soma += centavos
    const dia = lerData(linha[data])
    // Sem data é o saldo da fatura anterior, que os pagamentos cancelam.
    if (!dia || centavos === 0 || ehPagamento(descricao, centavos)) continue
    linhas.push({
      data: dia,
      loja: limparLoja(descricao),
      valor: centavos,
      parcela: lerParcela(linha[parcela]),
    })
  }

  const topo = celulas.slice(0, inicio)
  const resumo = topo.findIndex((linha) => linha.includes('Vencimento'))
  const vencimento = lerData(topo[resumo + 1]?.[topo[resumo]?.indexOf('Vencimento') ?? -1])
  return {
    vencimento,
    total: subtotal ?? somar(linhas),
    linhas,
    fechada: false,
    diferenca: subtotal === null ? null : soma - subtotal,
  }
}
