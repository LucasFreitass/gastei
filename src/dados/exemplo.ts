import type { ContaDoMes, Gasto } from '../dominio/tipos.ts'

/** Dados inventados, usados enquanto o app não tem banco. */
export const HOJE = '2027-01-14'
export const LIMITE_DIA_A_DIA = 160000

export const contas: ContaDoMes[] = [
  { id: 'aluguel', nome: 'Aluguel', valor: 135000, vencimento: '2027-01-08', pagaEm: '2027-01-07' },
  { id: 'internet', nome: 'Internet', valor: 8990, vencimento: '2027-01-10', pagaEm: '2027-01-10' },
  { id: 'energia', nome: 'Energia', valor: 11240, vencimento: '2027-01-15' },
  { id: 'celular', nome: 'Celular', valor: 4500, vencimento: '2027-01-18' },
  { id: 'condominio', nome: 'Condomínio', valor: 32000, vencimento: '2027-01-20' },
]

const cartao = { meio: 'cartao', origem: 'automacao' } as const

export const gastos: Gasto[] = [
  {
    ...cartao,
    id: '1',
    data: '2027-01-14',
    loja: 'Padaria Aurora',
    valor: 1850,
    categoria: 'Comida fora',
  },
  {
    ...cartao,
    id: '2',
    data: '2027-01-13',
    loja: 'Posto Horizonte',
    valor: 15000,
    categoria: 'Carro e combustível',
  },
  {
    id: '3',
    data: '2027-01-12',
    loja: 'Barbearia',
    valor: 6000,
    categoria: 'Outros',
    meio: 'pix',
    origem: 'manual',
  },
  {
    ...cartao,
    id: '4',
    data: '2027-01-09',
    loja: 'Supermercado Central',
    valor: 28740,
    categoria: 'Mercado',
  },
  {
    ...cartao,
    id: '5',
    data: '2027-01-05',
    loja: 'Farmácia Vida',
    valor: 4390,
    categoria: 'Saúde',
  },
  {
    ...cartao,
    id: '6',
    data: '2027-01-03',
    loja: 'Notebook',
    valor: 28990,
    categoria: 'Compras',
    origem: 'importacao',
    parcela: { numero: 4, total: 10 },
  },
]
