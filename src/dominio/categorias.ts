import type { Categoria, Gasto } from './tipos.ts'

/** Correções feitas pela pessoa: nome normalizado da loja e a categoria certa. */
export type Aprendidas = ReadonlyMap<string, Categoria>

const PISTAS: [Categoria, string[]][] = [
  [
    'Carro e combustível',
    ['POSTO', 'COMBUSTIVE', 'SHELL', 'IPIRANGA', 'ESTACIONAMENTO', 'PEDAGIO'],
  ],
  ['Mercado', ['MERCADO', 'ATACAD', 'HORTIFRUTI']],
  ['Comida fora', ['RESTAURANTE', 'LANCH', 'PIZZ', 'PADARIA', 'CAFE', 'BURGER', 'IFOOD']],
  ['Saúde', ['FARMACIA', 'DROGARIA', 'CLINICA', 'LABORATORIO']],
  ['Lazer', ['CINEMA', 'BOLICHE', 'INGRESSO', 'HOTEL', 'AIRBNB']],
  ['Assinaturas', ['NETFLIX', 'SPOTIFY', 'APPLE.COM', 'GOOGLE ONE']],
  ['Compras', ['AMAZON', 'SHOPEE', 'MAGAZINE']],
]

/** Tira acentos, números e sobras: "Posto São João 0042" vira "POSTO SAO JOAO". */
export function normalizar(loja: string): string {
  return loja
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z.]+/g, ' ')
    .trim()
}

/** A correção da pessoa vale mais que as pistas. Sem nenhuma das duas, "Outros". */
export function categorizar(loja: string, aprendidas: Aprendidas = new Map()): Categoria {
  const nome = normalizar(loja)
  const corrigida = aprendidas.get(nome)
  if (corrigida) return corrigida

  // O Mercado Livre é loja, não supermercado.
  if (nome.includes('MERCADO LIVRE') || nome.includes('MERCADOLIVRE')) return 'Compras'
  return PISTAS.find(([, pistas]) => pistas.some((pista) => nome.includes(pista)))?.[0] ?? 'Outros'
}

/** A última categoria usada em cada loja é a que vale para as próximas compras. */
export function aprender(gastos: Gasto[]): Aprendidas {
  const doMaisAntigo = gastos.toSorted((a, b) => a.data.localeCompare(b.data))
  return new Map(doMaisAntigo.map((gasto) => [normalizar(gasto.loja), gasto.categoria]))
}
