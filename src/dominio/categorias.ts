import type { Categoria, Gasto } from './tipos.ts'

/** Correções feitas pela pessoa: nome normalizado da loja e a categoria certa. */
export type Aprendidas = ReadonlyMap<string, Categoria>

const PISTAS: [Categoria, string[]][] = [
  [
    'Carro e combustível',
    [
      'POSTO',
      'COMBUSTIVE',
      'COMERCIO DE COMB',
      'SHELL',
      'IPIRANGA',
      'ESTACIONAMENTO',
      'PEDAGIO',
      'LAVACAO',
    ],
  ],
  ['Mercado', ['MERCADO', 'ATACAD', 'HORTIFRUTI']],
  [
    'Comida fora',
    [
      'RESTAURANTE',
      'LANCH',
      'PIZZ',
      'PADARIA',
      'CAFE',
      'BURGER',
      'IFOOD',
      'IFD',
      'MC DONALDS',
      'HOT DOG',
      'BEBIDAS',
      'CHOPERIA',
      'CONFEITARIA',
      'CONVENIENCIA',
    ],
  ],
  ['Saúde', ['FARMACIA', 'DROGARIA', 'CLINICA', 'LABORATORIO']],
  ['Lazer', ['CINEMA', 'BOLICHE', 'BOWLING', 'INGRESSO', 'HOTEL', 'AIRBNB']],
  [
    'Assinaturas',
    [
      'NETFLIX',
      'SPOTIFY',
      'APPLE.COM',
      'GOOGLE ONE',
      'CLAUDE',
      'CHATGPT',
      'TOTALPASS',
      'WELLHUB',
      'ANUIDADE',
    ],
  ],
  ['Compras', ['AMAZON', 'SHOPEE', 'MAGAZINE', 'ALIEXPRESS', 'SNEAKERS', 'HAVAN']],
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

  // Estes têm "mercado" no nome, mas não são supermercado.
  if (/MERCADO ?(LIVRE|PAGO)/.test(nome)) return 'Compras'
  return PISTAS.find(([, pistas]) => pistas.some((pista) => nome.includes(pista)))?.[0] ?? 'Outros'
}

/** A última categoria usada em cada loja é a que vale para as próximas compras. */
export function aprender(gastos: Gasto[]): Aprendidas {
  const doMaisAntigo = gastos.toSorted((a, b) => a.data.localeCompare(b.data))
  return new Map(doMaisAntigo.map((gasto) => [normalizar(gasto.loja), gasto.categoria]))
}
