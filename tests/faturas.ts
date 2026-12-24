/** Faturas inventadas, nos mesmos formatos das de verdade. */
import { strToU8, zipSync } from 'fflate'
import type { Texto } from '../src/fatura/paginas.ts'

type Celula = string | number | null

const letra = (coluna: number) => String.fromCharCode(65 + coluna)
const escapar = (texto: string) => texto.replaceAll('&', '&amp;').replaceAll('<', '&lt;')

/** Um .xlsx mínimo, com os textos em uma tabela à parte, como o Excel faz. */
export function emPlanilha(linhas: Celula[][]): Uint8Array {
  const textos: string[] = []
  const xml = linhas.map((celulas, i) => {
    const dentro = celulas.map((celula, coluna) => {
      const lugar = `r="${letra(coluna)}${i + 1}"`
      if (celula === null) return `<c ${lugar} s="7"></c>`
      if (typeof celula === 'number') return `<c ${lugar}><v>${celula}</v></c>`
      return `<c ${lugar} t="s"><v>${textos.push(celula) - 1}</v></c>`
    })
    return `<row r="${i + 1}">${dentro.join('')}</row>`
  })
  const itens = textos.map((texto) => `<si><t xml:space="preserve">${escapar(texto)}</t></si>`)
  return zipSync({
    'xl/workbook.xml': strToU8('<workbook/>'),
    'xl/sharedStrings.xml': strToU8(`<sst>${itens.join('')}</sst>`),
    'xl/worksheets/sheet1.xml': strToU8(
      `<worksheet><sheetData>${xml.join('')}</sheetData></worksheet>`,
    ),
  })
}

/** 14/01/2027 no Excel. */
const HOJE = 46401
const SEM_PARCELA = ''

/** Fatura aberta: fecha janeiro e vence em 07/02/2027. */
export const planilha = emPlanilha([
  ['Fatura Aberta - Fevereiro/2027', null, null, null],
  ['Valor (parcial)', null, null, 'Vencimento'],
  [505.8, null, null, HOJE + 24],
  [null],
  ['Data', 'Lançamento', 'Parcelamento', 'Valor'],
  [null, 'Valor da fatura anterior', null, 400],
  [HOJE - 1, 'PADARIA AURORASAO PAULOBR', SEM_PARCELA, 18.5],
  [HOJE - 4, 'POSTO HORIZONTECAMPINASBR', SEM_PARCELA, 150],
  [HOJE - 5, 'PRACA 2CAMPINASBR', SEM_PARCELA, 7.9],
  [HOJE - 5, 'PRACA 2CAMPINASBR', SEM_PARCELA, 7.9],
  [HOJE - 6, 'CANCELAMENTO DE COMPRA - LIVRARIA', SEM_PARCELA, -35],
  [HOJE - 7, 'PAGAMENTO COM SALDO', SEM_PARCELA, -400],
  [HOJE - 12, 'BAZAR & CIACAMPINASBR', SEM_PARCELA, 66.6],
  [HOJE - 90, 'INFORMATICA SOLSAO PAULOBR', 'Parcela 4 de 10', 289.9],
  [null],
  [null, 'Subtotal  ', null, 505.8],
])

const escrever = (y: number, ...partes: [x: number, texto: string][]): Texto[] =>
  partes.map(([x, texto]) => ({ x, y, texto, largura: texto.length * 4 }))

const cabecalho = (x: number, y: number) =>
  escrever(y, [x, 'DATA'], [x + 28, 'ESTABELECIMENTO'], [x + 150, 'VALOR EM R$'])

const compra = (x: number, y: number, dia: string, loja: string, valor: string, cidade: string) => [
  ...escrever(y, [x, dia], [x + 28, loja], [x + 170, valor]),
  ...escrever(y - 9, [x + 28, cidade]),
]

/** Fatura fechada em duas colunas: fecha dezembro e vence em 07/01/2027. */
export const duasColunas: Texto[][] = [
  [
    ...escrever(700, [50, 'Vencimento: 07/01/2027'], [350, 'Total desta fatura'], [520, '280,40']),
    ...escrever(680, [350, 'Lançamentos atuais'], [520, '330,40']),
  ],
  [
    ...escrever(720, [130, 'Pagamentos efetuados'], [350, 'Lançamentos: compras e saques']),
    ...escrever(710, [130, 'DATA'], [280, 'VALOR EM R$']),
    ...cabecalho(350, 710),
    ...escrever(700, [130, '05/12'], [158, 'Pagamento via conta'], [300, '-50,00']),
    ...compra(350, 698, '20/12', 'CANTINA DO PORTOSANT', '44,00', 'restaurante SANTOS'),
    ...compra(350, 680, '28/12', 'CANCELAMENTO PARCIAL', '-13,60', 'outros SANTOS'),
    ...escrever(640, [130, 'Lançamentos: compras e saques']),
    ...cabecalho(130, 630),
    ...compra(130, 620, '29/09', 'MOVEIS LUA 03/05', '200,00', 'outros CURITIBA'),
    ...compra(130, 602, '02/12', 'FARMACIA VIDACURITIB', '100,00', 'saúde CURITIBA'),
  ],
  [
    ...escrever(720, [140, 'Total dos lançamentos atuais'], [300, '330,40']),
    ...escrever(700, [140, 'Compras parceladas - próximas faturas']),
    ...cabecalho(140, 690),
    ...escrever(690, [360, 'Juros do período'], [520, '0,00']),
    ...compra(140, 680, '29/09', 'MOVEIS LUA 04/05', '200,00', 'outros CURITIBA'),
  ],
]

/** Fatura fechada em lista: fecha dezembro e vence em 08/01/2027. */
export const emLista: Texto[][] = [
  [
    ...escrever(600, [138, 'Esta é a sua fatura de']),
    ...escrever(560, [138, 'janeiro, no valor de']),
    ...escrever(520, [138, 'R$ 1.110,00']),
    ...escrever(440, [138, 'Data de vencimento: 08 JAN 2027']),
  ],
  [
    ...escrever(700, [140, 'Total de compras de todos os cartões'], [490, 'R$ 1.110,00']),
    ...escrever(660, [50, 'TRANSAÇÕES'], [130, 'DE 01 DEZ A 01 JAN']),
    ...escrever(
      640,
      [120, '30 NOV'],
      [172, '•••• 1234'],
      [214, 'Curso Rio - Parcela 2/6'],
      [490, 'R$ 1.000,00'],
    ),
    ...escrever(618, [120, '05 DEZ'], [172, '•••• 1234'], [214, 'Feira 7'], [490, 'R$ 125,00']),
    ...escrever(596, [120, '06 DEZ'], [214, 'Estorno de Feira 7'], [490, '−R$ 15,00']),
    ...escrever(560, [120, 'Pagamentos'], [490, '-R$ 90,00']),
    ...escrever(538, [120, '03 DEZ'], [185, 'Pagamento em 03 DEZ'], [490, '−R$ 90,00']),
  ],
]

export const csv = [
  'date,title,amount',
  '2027-01-03,"Feira ""Boa"", centro","1.045,20"',
  '2027-01-01,Curso Rio - Parcela 3/6,"100,00"',
  '2027-01-02,Pagamento recebido,"-90,00"',
  '',
].join('\n')

/** Um PDF de verdade com os textos nos mesmos lugares. */
export function emPdf(paginas: Texto[][]): Uint8Array {
  const especiais = new Map([
    ['•', '\x95'],
    ['−', '-'],
  ])
  const desenhar = ({ x, y, texto }: Texto) => {
    const seguro = texto.replace(/[•−]/g, (s) => especiais.get(s) ?? s).replace(/[()\\]/g, '\\$&')
    return `BT /F1 7 Tf ${x} ${y} Td (${seguro}) Tj ET`
  }
  const filhos = paginas.map((_, i) => `${4 + i * 2} 0 R`)
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${paginas.length} /Kids [${filhos.join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    ...paginas.flatMap((textos, i) => {
      const conteudo = textos.map(desenhar).join('\n')
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 850] /Contents ${5 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
        `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`,
      ]
    }),
  ]
  let pdf = '%PDF-1.4\n'
  const lugares = objetos.map((objeto, i) => {
    const lugar = pdf.length
    pdf += `${i + 1} 0 obj\n${objeto}\nendobj\n`
    return lugar
  })
  const indice = lugares.map((lugar) => `${String(lugar).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${indice}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF`
  return Uint8Array.from(pdf, (letra) => letra.charCodeAt(0))
}
