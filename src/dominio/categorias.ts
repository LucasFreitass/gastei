import { simplificar } from './nomes.ts'
import {
  type Ajustes,
  CATEGORIAS,
  type Categoria,
  type CategoriaDoApp,
  type Gasto,
} from './tipos.ts'

/** Correções feitas pela pessoa: nome normalizado da loja e a categoria certa. */
export type Aprendidas = ReadonlyMap<string, Categoria>

const PISTAS: [CategoriaDoApp, string[]][] = [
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

export const TAMANHO_DO_NOME = 30

export const veioNoApp = (categoria: Categoria): boolean =>
  (CATEGORIAS as readonly string[]).includes(categoria)

/** As que vêm no app, as criadas pela pessoa e, no fim, "Outros". */
export function listarCategorias(nomes: Ajustes['nomes']): Categoria[] {
  const criadas = Object.entries(nomes)
    .filter(([categoria]) => !veioNoApp(categoria))
    .sort(([, a], [, b]) => a.localeCompare(b, 'pt-BR'))
    .map(([categoria]) => categoria)
  return [...CATEGORIAS.filter((categoria) => categoria !== 'Outros'), ...criadas, 'Outros']
}

/**
 * Acrescenta uma categoria. Se já houver uma com esse nome, é ela que vale,
 * para "roupas" e "Roupas" não virarem duas.
 */
export function incluirCategoria(
  nomes: Ajustes['nomes'],
  nome: string,
): { nomes: Ajustes['nomes']; categoria: Categoria } {
  const novo = nome.trim().replace(/\s+/g, ' ').slice(0, TAMANHO_DO_NOME)
  const igual = listarCategorias(nomes).find(
    (categoria) => simplificar(nomes[categoria] ?? categoria) === simplificar(novo),
  )
  if (igual) return { nomes, categoria: igual }

  // O nome original de uma categoria renomeada continua sendo dela.
  let categoria = novo
  for (let n = 2; veioNoApp(categoria) || Object.hasOwn(nomes, categoria); n++) {
    categoria = `${novo} ${n}`
  }
  return { nomes: { ...nomes, [categoria]: novo }, categoria }
}
