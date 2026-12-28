/** Dinheiro sempre em centavos inteiros, para a soma nunca perder um centavo. */
export type Centavos = number

/** Data no formato aaaa-mm-dd. */
export type Data = string

/** Mês no formato aaaa-mm. */
export type Mes = string

/** As categorias que já vêm no app. */
export const CATEGORIAS = [
  'Mercado',
  'Comida fora',
  'Carro e combustível',
  'Casa',
  'Saúde',
  'Lazer',
  'Compras',
  'Assinaturas',
  'Doações',
  'Outros',
] as const

export type CategoriaDoApp = (typeof CATEGORIAS)[number]

/** Uma das que vêm no app ou uma criada pela pessoa. */
export type Categoria = string

export type Origem = 'manual' | 'automacao' | 'importacao'

export type Meio = 'cartao' | 'pix' | 'dinheiro'

export interface Parcela {
  numero: number
  total: number
}

/** A fatura de uma compra no cartão. */
export interface FaturaDoGasto {
  conta: string
  /** Mês em que ela vence. Nulo enquanto a compra não vem em um arquivo importado. */
  mes: Mes | null
}

/** Um gasto dividido com alguém, que vai devolver o resto. */
export interface Divisao {
  minhaParte: Centavos
  com: string | null
  devolvida: boolean
}

export interface Gasto {
  id: string
  /** Dia em que o gasto conta. Em uma parcela, é o dia em que ela foi cobrada. */
  data: Data
  loja: string
  /** Em compra parcelada, é o valor da parcela. Negativo é estorno. */
  valor: Centavos
  categoria: Categoria
  origem: Origem
  meio: Meio
  parcela: Parcela | null
  /** Nulo quando não é do cartão ou não se sabe de qual. */
  fatura: FaturaDoGasto | null
  /** Nulo quando o gasto é todo meu. O valor continua sendo o da compra inteira. */
  divisao: Divisao | null
}

/** As cores que uma conta pode ter. Os tons ficam no estilo. */
export const CORES = ['laranja', 'amarelo', 'verde', 'azul', 'roxo', 'rosa', 'vermelho'] as const

export type Cor = (typeof CORES)[number]

/** Conta que se repete todo mês, ou uma entrada: o que muda é o lado do dinheiro. */
export interface Conta {
  id: string
  nome: string
  /**
   * A fatura é uma conta a pagar, mas as compras dela já contaram como gastos. A
   * entrada é dinheiro que chega, e "paga" quer dizer recebida.
   */
  tipo: 'fixa' | 'fatura' | 'entrada'
  valor: Centavos
  /** Dia do vencimento, ou em que a entrada cai. */
  dia: number
  /** Mês do primeiro vencimento. */
  desde: Mes
  /** Mês do último vencimento. Nulo quando a conta não tem fim. */
  ate: Mes | null
  /** Total de parcelas, quando a conta é um parcelamento como o do carro. */
  parcelas: number | null
  cor: Cor | null
}

/** O que uma conta teve de próprio em um mês: o valor e o pagamento. */
export interface Registro {
  conta: string
  /** Mês do vencimento. */
  mes: Mes
  /**
   * Em uma fatura, é sem as compras que ainda não vieram em um arquivo. Fica
   * negativo se a pessoa digitar um valor menor que a soma delas.
   */
  valor: Centavos
  pagaEm: Data | null
  /** A fatura fechada foi importada: o que não veio nela é da próxima. */
  fechada: boolean
}

/** Uma conta já calculada para um mês, pronta para mostrar. */
export interface ContaDoMes {
  id: string
  nome: string
  tipo: Conta['tipo']
  valor: Centavos
  /** Em uma fatura, a soma das compras que ainda não vieram em um arquivo. */
  aConfirmar: Centavos
  vencimento: Data
  pagaEm: Data | null
  fechada: boolean
  parcela: Parcela | null
  cor: Cor | null
}

/** O total de um mês anterior ao app, sem detalhe. */
export interface MesAntigo {
  mes: Mes
  total: Centavos
}

/** Uma parte de tudo o que entra, como uma reserva ou uma doação. */
export interface Parte {
  nome: string
  porcento: number
}

export interface Ajustes {
  limiteDiaADia: Centavos | null
  /**
   * O nome que a pessoa deu a cada categoria. Uma categoria que não vem no app
   * existe por estar aqui.
   */
  nomes: Record<Categoria, string>
  /** Os tipos de aviso que a pessoa quer receber. */
  avisos: { vencimento: boolean; limite: boolean }
  /** O que sai de cada entrada para um destino certo. Nulo quando não há. */
  separar: Parte | null
}

/** O que vale até a pessoa escolher. */
export const SEM_AJUSTES: Ajustes = {
  limiteDiaADia: null,
  nomes: {},
  avisos: { vencimento: true, limite: true },
  separar: null,
}

/** O texto de uma compra que a automação do iPhone entregou. */
export interface Recebido {
  id: string
  texto: string
  /** Data e hora, como o banco de dados escreve. */
  recebidoEm: string
}

/** A chave da automação. O texto dela só aparece quando é criada. */
export interface Chave {
  criadaEm: string
  usadaEm: string | null
}

/** Uma compra lida da fatura do cartão. */
export interface LinhaDaFatura {
  data: Data
  loja: string
  /** Em compra parcelada, é o valor da parcela. Negativo é estorno. */
  valor: Centavos
  parcela: Parcela | null
}

/** Uma fatura lida de um arquivo, já sem os pagamentos. */
export interface Fatura {
  /** Nulo quando o arquivo não informa. */
  vencimento: Data | null
  /** O que falta pagar dela. */
  total: Centavos
  linhas: LinhaDaFatura[]
  /** O arquivo é o da fatura fechada, que não muda mais. */
  fechada: boolean
  /** Quanto a soma das linhas difere do que o arquivo diz. Nulo se ele não diz. */
  diferenca: Centavos | null
}
