import { lerValor, somar } from '../dominio/dinheiro.ts'
import type { Fatura, LinhaDaFatura } from '../dominio/tipos.ts'
import { ehPagamento, naoReconhecido } from './arquivo.ts'
import { separarParcela } from './parcela.ts'

const CABECALHO = 'date,title,amount'

/** Separa por vírgula, menos dentro de aspas. Aspas dobradas são uma aspa. */
const separar = (linha: string) =>
  [...linha.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(
    ([, comAspas, semAspas]) => comAspas?.replaceAll('""', '"') ?? semAspas ?? '',
  )

/** A fatura em CSV só tem as compras. O vencimento vem no nome do arquivo. */
export function lerCsv(texto: string, nomeDoArquivo: string): Fatura {
  const [cabecalho, ...resto] = texto.replace(/^\uFEFF/, '').split(/\r?\n/)
  if (cabecalho?.trim() !== CABECALHO) throw naoReconhecido()

  const linhas = resto
    .filter((linha) => linha.trim())
    .map((linha): LinhaDaFatura => {
      const [data = '', titulo = '', quantia = ''] = separar(linha)
      const valor = lerValor(quantia)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || valor === null) throw naoReconhecido()
      return { data, valor, ...separarParcela(titulo) }
    })
    .filter(({ loja, valor }) => valor !== 0 && !ehPagamento(loja, valor))

  return {
    vencimento: /\d{4}-\d{2}-\d{2}/.exec(nomeDoArquivo)?.[0] ?? null,
    total: somar(linhas),
    linhas,
    fechada: false,
    diferenca: null,
  }
}
