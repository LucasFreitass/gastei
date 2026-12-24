/** Dinheiro sempre em centavos inteiros, para a soma nunca perder um centavo. */
export type Centavos = number

/** Data no formato aaaa-mm-dd. */
export type Data = string

/** Mês no formato aaaa-mm. */
export type Mes = string

export type Categoria =
  | 'Mercado'
  | 'Comida fora'
  | 'Carro e combustível'
  | 'Casa'
  | 'Saúde'
  | 'Lazer'
  | 'Compras'
  | 'Assinaturas'
  | 'Doações'
  | 'Outros'

export type Origem = 'manual' | 'automacao' | 'importacao'

export type Meio = 'cartao' | 'pix' | 'dinheiro'

export interface Gasto {
  id: string
  data: Data
  loja: string
  /** Em compra parcelada, é o valor da parcela do mês. */
  valor: Centavos
  categoria: Categoria
  origem: Origem
  meio: Meio
  parcela?: { numero: number; total: number }
}

export interface ContaDoMes {
  id: string
  nome: string
  valor: Centavos
  vencimento: Data
  pagaEm?: Data
}

/** Uma compra lida da fatura do cartão. */
export interface LinhaDaFatura {
  data: Data
  loja: string
  valor: Centavos
}
