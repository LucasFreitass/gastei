import { describe, expect, test } from 'vitest'
import type { Fatura } from '../src/dominio/tipos.ts'
import { ArquivoInvalido } from '../src/fatura/arquivo.ts'
import { lerCsv } from '../src/fatura/csv.ts'
import { lerFatura } from '../src/fatura/ler.ts'
import { limparLoja } from '../src/fatura/lojas.ts'
import { lerPaginas } from '../src/fatura/paginas.ts'
import { lerPlanilha } from '../src/fatura/planilha.ts'
import { csv, duasColunas, emLista, emPlanilha, planilha } from './faturas.ts'

const resumo = ({ linhas }: Fatura) =>
  linhas.map(({ data, loja, valor, parcela }) =>
    [data, loja, valor, ...(parcela ? [`${parcela.numero}/${parcela.total}`] : [])].join(' '),
  )

test('Excel da fatura aberta', () => {
  const fatura = lerPlanilha(planilha)
  expect(fatura).toMatchObject({
    vencimento: '2027-02-07',
    total: 50580,
    fechada: false,
    diferenca: 0,
  })
  expect(resumo(fatura)).toEqual([
    '2027-01-13 Padaria Aurora 1850',
    '2027-01-10 Posto Horizonte 15000',
    '2027-01-09 Praca 2 790',
    '2027-01-09 Praca 2 790',
    '2027-01-08 Cancelamento de Compra - Livraria -3500',
    '2027-01-02 Bazar & Cia 6660',
    '2026-10-16 Informatica Sol 28990 4/10',
  ])
})

test('PDF em duas colunas, sem as parcelas das próximas faturas', () => {
  const fatura = lerPaginas(duasColunas)
  expect(fatura).toMatchObject({
    vencimento: '2027-01-07',
    total: 28040,
    fechada: true,
    diferenca: 0,
  })
  expect(resumo(fatura)).toEqual([
    '2026-09-29 Moveis Lua 20000 3/5',
    '2026-12-02 Farmacia Vida 10000',
    '2026-12-20 Cantina do Porto 4400',
    '2026-12-28 Cancelamento Parcial -1360',
  ])
})

test('PDF em lista, com estorno e sem os pagamentos', () => {
  const fatura = lerPaginas(emLista)
  expect(fatura).toMatchObject({
    vencimento: '2027-01-08',
    total: 111000,
    fechada: true,
    diferenca: 0,
  })
  expect(resumo(fatura)).toEqual([
    '2026-11-30 Curso Rio 100000 2/6',
    '2026-12-05 Feira 7 12500',
    '2026-12-06 Estorno de Feira 7 -1500',
  ])
})

test('CSV, com o vencimento no nome do arquivo', () => {
  const fatura = lerCsv(csv, 'cartao_2027-02-08.csv')
  expect(fatura).toMatchObject({ vencimento: '2027-02-08', total: 114520, diferenca: null })
  expect(resumo(fatura)).toEqual([
    '2027-01-03 Feira "Boa", centro 104520',
    '2027-01-01 Curso Rio 10000 3/6',
  ])
  expect(lerCsv(csv, 'fatura.csv').vencimento).toBeNull()
})

test('avisa quando falta uma linha para fechar o total', () => {
  const incompleta = duasColunas.map((pagina) =>
    pagina.filter(({ texto }) => !texto.startsWith('CANTINA')),
  )
  expect(lerPaginas(incompleta).diferenca).toBe(-4400)
})

describe('recusa com uma explicação', () => {
  const arquivo = (conteudo: string | Uint8Array<ArrayBuffer>) => new File([conteudo], 'arquivo')

  test.each([
    ['um texto qualquer', arquivo('oi'), 'Não reconheci'],
    ['um zip que não é planilha', arquivo('PK\x03\x04 nada'), 'Não reconheci'],
    [
      'outra planilha',
      arquivo(emPlanilha([['Nome', 'Idade']]) as Uint8Array<ArrayBuffer>),
      'Não reconheci',
    ],
    ['um Excel antigo', arquivo(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0])), 'Salve como .xlsx'],
    ['uma fatura vazia', arquivo('date,title,amount\n'), 'nenhuma compra'],
  ])('%s', async (_, dado, mensagem) => {
    const leitura = lerFatura(dado)
    await expect(leitura).rejects.toThrow(ArquivoInvalido)
    await expect(leitura).rejects.toThrow(mensagem)
  })
})

test.each([
  ['DROGARIA BOASAO PAULOBR', undefined, 'Drogaria Boa'],
  ['LOJA   *Curso OnlineSao PauloBR', undefined, 'LOJA *Curso Online'],
  // A cidade é cortada em 13 letras.
  ['CAFE COM LEITESAO JOSE DO RBR', undefined, 'Cafe Com Leite'],
  ['BAR DO ZERIO DE JANEIRBR', 'RIO DE JANEIRO', 'Bar do Ze'],
  ['BAR DO ZE SANTOSRIO DE J', 'RIO DE JANEIRO', 'Bar do Ze Santos'],
  ['CLOUD* PLANO PROCLOUD.COMUS', undefined, 'Cloud* Plano'],
  ['LOJA SEM CIDADE', undefined, 'Loja Sem Cidade'],
  ['SANTOSBR', undefined, 'Santosbr'],
])('limpa o nome %s', (nome, cidade, esperado) => {
  expect(limparLoja(nome, cidade)).toBe(esperado)
})
