import { describe, expect, test } from 'vitest'
import { textoDoAtalho } from '../src/dominio/atalho.ts'
import { acharValor, lerCompra, resumirTexto } from '../src/dominio/compra.ts'

const ler = (texto: string) => {
  const compra = lerCompra({ id: 'x', texto, recebidoEm: '2027-01-14T15:00:00+00:00' })
  return compra && `${compra.data} ${compra.loja} ${compra.valor}`
}

test.each([
  ['R$ 23,45 em Padaria Aurora', '2027-01-14 Padaria Aurora 2345'],
  // A Carteira separa o símbolo com um espaço que não quebra a linha.
  ['R$\u00a01.234,56 em LIVRARIA DO CENTRO', '2027-01-14 Livraria do Centro 123456'],
  ['R$ 9,90 em LOJA.COM/CONTA', '2027-01-14 Loja.com/conta 990'],
  [
    'Olá! Compra aprovada de R$ 32,50 em CAFE LUA no dia 14/01 às 12:00 no seu cartão. Boas compras.',
    '2027-01-14 Cafe Lua 3250',
  ],
  ['Sua compra foi aprovada.\nCompra aprovada de R$ 5,00 em X no dia 14/01', '2027-01-14 X 500'],
])('anota sozinho: %s', (texto, esperado) => {
  expect(ler(texto)).toBe(esperado)
})

test.each([
  'Compra não aprovada de R$ 32,50 em CAFE LUA no dia 14/01 às 12:00',
  'Compra aprovada de US$ 10,00 em CLOUD no dia 14/01 às 12:00',
  'Compra aprovada de R$ 300,00 em 3x no dia 14/01 às 12:00',
  'Pix de R$ 50,00 recebido no dia 14/01',
  'R$ 0,00 em Padaria Aurora',
  'R$ 23,45 em ',
  'R$ 23,45 em  no cartão Azul Visa',
  'R$ 99.999.999.999,00 em Padaria Aurora',
  'Sua fatura fechou',
])('deixa para conferir: %s', (texto) => {
  expect(ler(texto)).toBeNull()
})

test.each([
  ['R$ 23,45 em Padaria Aurora no cartão Azul Visa', 'Padaria Aurora', 'Azul Visa'],
  ['R$ 23,45 em Padaria Aurora no cartão ', 'Padaria Aurora', null],
  // Um atalho antigo não manda o cartão.
  ['R$ 23,45 em Padaria Aurora', 'Padaria Aurora', null],
  ['Compra aprovada de R$ 5,00 em X no dia 14/01 às 12:00 no seu cartão Azul. Até!', 'X', 'Azul'],
])('separa a loja do cartão: %s', (texto, loja, cartao) => {
  const recebido = { id: 'x', texto, recebidoEm: '2027-01-14T15:00:00+00:00' }
  expect(lerCompra(recebido)).toMatchObject({ loja, cartao })
})

test('na conferência, o valor já vem preenchido quando existe', () => {
  expect(acharValor('Compra de R$ 1.050,00 em análise')).toBe(105000)
  expect(acharValor('Compra de US$ 10,00')).toBeNull()
  expect(acharValor('R$ 99.999.999.999,00')).toBeNull()
})

test.each([
  // O teste do atalho não tem compra: sobra só o "em".
  [' em  no cartão ', ''],
  [' em ', ''],
  ['', ''],
  [' em Padaria Aurora', 'Padaria Aurora'],
  ['R$ 23,45 em ', 'R$ 23,45'],
  ['R$ 23,45 em  no cartão ', 'R$ 23,45'],
  ['Compra em análise na LOJA SOL', 'Compra em análise na LOJA SOL'],
  ['Empório Central', 'Empório Central'],
])('na conferência, "%s" aparece como "%s"', (texto, resumo) => {
  expect(resumirTexto(texto)).toBe(resumo)
})

describe('texto do atalho', () => {
  const servidor = { endereco: 'https://exemplo.com/anotar', apikey: 'publica' }

  test.each(['carteira', 'notificacao'] as const)('%s leva o endereço e o lugar da chave', (o) => {
    const texto = textoDoAtalho(o, servidor)
    for (const parte of [servidor.endereco, servidor.apikey, 'p_chave: COLE_A_CHAVE_AQUI']) {
      expect(texto).toContain(parte)
    }
  })
})
